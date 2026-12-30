// Packs the official US, UK, EU and UN sanctions lists into data/sanctions.json.
// Usage: node scripts/build-sanctions.ts <folder> <date of the US files, yyyy-mm-dd> <day downloaded, yyyy-mm-dd>
// The folder holds: sdn.csv, alt.csv, sdn_comments.csv, cons_prim.csv, cons_alt.csv, cons_comments.csv (sanctionslistservice.ofac.treas.gov), uk.csv (UK sanctions list), eu.csv (EU consolidated list) and un.xml (scsanctions.un.org).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { norm } from '../src/kit/text.ts';

const [folder, usDate, read] = process.argv.slice(2);
if (!folder || !usDate || !read) { console.error('Usage: node scripts/build-sanctions.ts <folder> <US date> <day downloaded>'); process.exit(2); }
const file = (n: string) => readFileSync(join(folder, n), 'utf8').replace(/^\uFEFF/, '');

/** Reads CSV with quoted fields that may hold separators, quotes and line breaks. */
function* csv(text: string, sep = ',', raw = false): Generator<string[]> {
  let row: string[] = [], i = 0;
  while (i < text.length) {
    let v = '';
    if (text[i] === '"') {
      for (i++; i < text.length; i++) { if (text[i] !== '"') v += text[i]; else if (text[i + 1] === '"') { v += '"'; i++; } else { i++; break; } }
      while (i < text.length && text[i] !== sep && text[i] !== '\n') i++;
    } else { const from = i; while (i < text.length && text[i] !== sep && text[i] !== '\n') i++; v = text.slice(from, i); }
    row.push(raw ? v : v.trim());
    if (text[i] !== sep) { yield row; row = []; }
    i++;
  }
}

type Entry = { list: string; ref: string; kind: string; what: string; names: string[]; about: Set<string>; wallets: Set<string> };
const entries = new Map<string, Entry>();
const same = new Set<string>();
function add(list: string, ref: string, kind: string, what: string, name: string) {
  const n = name.replace(/\s+/g, ' ').trim();
  if (norm(n).length < 3) return;
  const id = `${list} ${ref}`;
  const e = entries.get(id) ?? { list, ref, kind, what, names: [], about: new Set(), wallets: new Set() };
  entries.set(id, e);
  const key = `${id} ${norm(n).split(' ').sort().join(' ')}`; // the same words in another order add nothing
  if (!same.has(key)) { same.add(key); e.names.push(n); }
}
/** Adds what tells this party from others of the same name, and the crypto addresses the list gives for it. */
function tell(list: string, ref: string, about: (string | undefined)[], wallets: Iterable<string> = []) {
  const e = entries.get(`${list} ${ref}`);
  if (!e) return;
  for (const a of about) { const t = a?.replace(/\s+/g, ' ').trim(); if (t && e.about.size < 3) e.about.add(t.slice(0, 90)); }
  for (const w of wallets) e.wallets.add(/^0x/i.test(w) ? w.toLowerCase() : w);
}
/** 07/09/1960 as 1960-09-07, and dd/mm/1962 as 1962. */
const yearFirst = (d: string) => d.replace(/\b(\d\d|dd)\/(\d\d|mm)\/(\d{4})\b/gi, (_, day, month, year) => [year, month, day].filter((x) => /\d/.test(x)).join('-'));
const NUMBERS = /\b(?:Business Registration Number|Registration Number|Registration ID|Company Number|Tax ID No\.|Legal Entity Number|Unified Social Credit Code \(USCC\)|Vessel Registration Identification) [^;]+/g;
const ADDRESS = /\b(?:0x[0-9a-fA-F]{40}|bc1[a-z0-9]{20,87}|T[1-9A-HJ-NP-Za-km-z]{33}|[13][1-9A-HJ-NP-Za-km-z]{25,34})\b/g;
const none = (s: string) => (s.startsWith('-0-') ? '' : s);
const firstLast = (s: string) => s.replace(/^([^,]+), (.+)$/, '$2 $1'); // PUTIN, Vladimir -> Vladimir PUTIN

for (const [list, main, other, more] of [['US', 'sdn.csv', 'alt.csv', 'sdn_comments.csv'], ['US-NONSDN', 'cons_prim.csv', 'cons_alt.csv', 'cons_comments.csv']]) {
  const kinds = new Map<string, string>();
  // Remarks are cut after 1,000 characters, in the middle of a word if need be, and go on in a second file.
  const rest = new Map<string, string>();
  for (const r of csv(file(more), ',', true)) rest.set(r[0], (rest.get(r[0]) ?? '') + (r[1] ?? ''));
  for (const whole of csv(file(main), ',', true)) {
    const r = whole.map((v) => v.trim());
    if (!/^\d+$/.test(r[0]) || r.length < 4) continue;
    const kind = { individual: 'person', vessel: 'ship', aircraft: 'aircraft' }[none(r[2])] ?? 'organisation';
    kinds.set(r[0], kind);
    add(list, r[0], kind, none(r[3]), kind === 'person' ? firstLast(r[1]) : r[1]);
    const remarks = none(whole[11] ?? '') + (rest.get(r[0]) ?? '');
    const said = (what: RegExp, as: string) => { const m = what.exec(remarks); return m ? `${as} ${m[1].replace(/\.$/, '')}` : undefined; };
    tell(list, r[0], kind === 'person' ? [said(/\bDOB ([^;]+)/, 'born'), said(/\bnationality ([^;]+)/, 'nationality'), said(/\bPOB ([^;]+)/, 'born in')] : (remarks.match(NUMBERS) ?? []).map((n) => n.replace(/\.$/, '')),
      [...remarks.matchAll(/Digital Currency Address - \w+ (\w+)/g)].map((m) => m[1]));
  }
  for (const r of csv(file(other))) { const kind = kinds.get(r[0]); if (kind) add(list, r[0], kind, '', kind === 'person' ? firstLast(r[3]) : r[3]); }
}

const uk = file('uk.csv');
const ukDate = new Date(`${/Report Date: (\S+)/.exec(uk)![1]} UTC`).toISOString().slice(0, 10);
{
  const rows = csv(uk.slice(uk.indexOf('\n') + 1));
  const h = rows.next().value as string[];
  const at = (n: string) => { const i = h.indexOf(n); if (i < 0) throw new Error(`UK file has no column ${n}`); return i; };
  const [id, weak, regime, type, effect] = ['Unique ID', 'Alias strength', 'Regime Name', 'Designation Type', 'Sanctions Imposed'].map(at);
  const [born, nation, number, imo, info] = ['D.O.B', 'Nationality(/ies)', 'Business registration number (s)', 'IMO number', 'Other Information'].map(at);
  const parts = ['Name 1', 'Name 2', 'Name 3', 'Name 4', 'Name 5', 'Name 6'].map(at);
  for (const r of rows) if (r[id] && !/low/i.test(r[weak] ?? '')) {
    add('UK', r[id], { Individual: 'person', Ship: 'ship' }[r[type]] ?? 'organisation', `${r[regime]} | ${r[effect]}`, parts.map((p) => r[p]).filter(Boolean).join(' '));
    tell('UK', r[id], [r[born] && `born ${yearFirst(r[born])}`, r[nation] && `nationality ${r[nation]}`, r[number] && `registration number ${r[number]}`, r[imo] && `IMO ${r[imo]}`], [...(r[info] ?? '').matchAll(/Digital Currency Address: \w+ (\w+)/g)].map((m) => m[1]));
  }
}

let euDate = '';
{
  const rows = csv(file('eu.csv'), ';');
  const h = rows.next().value as string[];
  const [date, id, kind, name, prog, remark, born, number, issued] = ['fileGenerationDate', 'Entity_EU_ReferenceNumber', 'Entity_SubjectType', 'NameAlias_WholeName', 'Entity_Regulation_Programme', 'Entity_Remark', 'BirthDate_BirthDate', 'Identification_Number', 'Identification_TypeDescription'].map((n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`EU file has no column ${n}`); return i; });
  const seen: string[][] = [];
  for (const r of rows) { euDate ||= r[date]; if (r[id] && r[name]) add('EU', r[id], /person|^P$/i.test(r[kind]) ? 'person' : 'organisation', r[prog], r[name]); if (r[id]) seen.push(r); }
  for (const r of seen) tell('EU', r[id], [r[born] && `born ${r[born]}`, r[number] && !/^P/i.test(r[kind]) ? `${r[issued] || 'number'} ${r[number]}` : ''], /wallet|blockchain/i.test(r[remark]) ? r[remark].match(ADDRESS) ?? [] : []);
  euDate = /^\d{2}\/\d{2}\/\d{4}$/.test(euDate) ? euDate.split('/').reverse().join('-') : euDate.slice(0, 10);
}

const un = file('un.xml');
const unDate = /dateGenerated="(\d{4}-\d\d-\d\d)/.exec(un)![1];
const plain = (s: string) => s.replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const tag = (x: string, n: string) => plain(new RegExp(`<${n}>([^<]*)</${n}>`).exec(x)?.[1] ?? '').trim();
for (const m of un.matchAll(/<(INDIVIDUAL|ENTITY)>([\s\S]*?)<\/\1>/g)) {
  const kind = m[1] === 'INDIVIDUAL' ? 'person' : 'organisation';
  const ref = tag(m[2], 'REFERENCE_NUMBER');
  add('UN', ref, kind, tag(m[2], 'UN_LIST_TYPE'), ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME'].map((n) => tag(m[2], n)).filter(Boolean).join(' '));
  tell('UN', ref, kind === 'person' ? [...m[2].matchAll(/<INDIVIDUAL_DATE_OF_BIRTH>([\s\S]*?)<\/INDIVIDUAL_DATE_OF_BIRTH>/g)].map((d) => tag(d[1], 'DATE') || tag(d[1], 'YEAR')).filter(Boolean).map((d) => `born ${d}`) : []);
  for (const a of m[2].matchAll(/<(?:INDIVIDUAL|ENTITY)_ALIAS>([\s\S]*?)<\/(?:INDIVIDUAL|ENTITY)_ALIAS>/g)) if (!/low/i.test(tag(a[1], 'QUALITY'))) add('UN', ref, kind, '', tag(a[1], 'ALIAS_NAME'));
}

const all = [...entries.values()];
const whats = [...new Set(all.map((e) => e.what))];
const wallets: Record<string, number[]> = {};
all.forEach((e, i) => { for (const w of e.wallets) (wallets[w] ??= []).push(i); });
const about = Object.fromEntries(all.flatMap((e, i) => (e.about.size ? [[i, [...e.about]]] : [])));
const out = { read, dates: { US: usDate, 'US-NONSDN': usDate, UK: ukDate, EU: euDate, UN: unDate }, whats, entries: all.map((e) => [e.list, e.ref, e.kind[0], whats.indexOf(e.what), ...e.names]), about, wallets };
writeFileSync('data/sanctions.json', JSON.stringify(out).replace(/\],\[/g, '],\n[') + '\n');
for (const l of Object.keys(out.dates)) console.log(l, out.dates[l as 'US'], all.filter((e) => e.list === l).length, 'entries', all.filter((e) => e.list === l).reduce((s, e) => s + e.names.length, 0), 'names');
console.log(Object.keys(wallets).length, 'crypto addresses,', Object.keys(about).length, 'entries with a birth date or number');
