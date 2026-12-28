// Packs the official US, UK, EU and UN sanctions lists into data/sanctions.json.
// Usage: node scripts/build-sanctions.ts <folder> <date of the US files, yyyy-mm-dd> <day downloaded, yyyy-mm-dd>
// The folder holds: sdn.csv, alt.csv, cons_prim.csv, cons_alt.csv (sanctionslistservice.ofac.treas.gov), uk.csv (UK sanctions list), eu.csv (EU consolidated list) and un.xml (scsanctions.un.org).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { norm } from '../src/kit/text.ts';

const [folder, usDate, read] = process.argv.slice(2);
if (!folder || !usDate || !read) { console.error('Usage: node scripts/build-sanctions.ts <folder> <US date> <day downloaded>'); process.exit(2); }
const file = (n: string) => readFileSync(join(folder, n), 'utf8').replace(/^\uFEFF/, '');

/** Reads CSV with quoted fields that may hold separators, quotes and line breaks. */
function* csv(text: string, sep = ','): Generator<string[]> {
  let row: string[] = [], i = 0;
  while (i < text.length) {
    let v = '';
    if (text[i] === '"') {
      for (i++; i < text.length; i++) { if (text[i] !== '"') v += text[i]; else if (text[i + 1] === '"') { v += '"'; i++; } else { i++; break; } }
      while (i < text.length && text[i] !== sep && text[i] !== '\n') i++;
    } else { const from = i; while (i < text.length && text[i] !== sep && text[i] !== '\n') i++; v = text.slice(from, i); }
    row.push(v.trim());
    if (text[i] !== sep) { yield row; row = []; }
    i++;
  }
}

type Entry = { list: string; ref: string; kind: string; what: string; names: string[] };
const entries = new Map<string, Entry>();
const same = new Set<string>();
function add(list: string, ref: string, kind: string, what: string, name: string) {
  const n = name.replace(/\s+/g, ' ').trim();
  if (norm(n).length < 3) return;
  const id = `${list} ${ref}`;
  const e = entries.get(id) ?? { list, ref, kind, what, names: [] };
  entries.set(id, e);
  const key = `${id} ${norm(n).split(' ').sort().join(' ')}`; // the same words in another order add nothing
  if (!same.has(key)) { same.add(key); e.names.push(n); }
}
const none = (s: string) => (s.startsWith('-0-') ? '' : s);
const firstLast = (s: string) => s.replace(/^([^,]+), (.+)$/, '$2 $1'); // PUTIN, Vladimir -> Vladimir PUTIN

for (const [list, main, other] of [['US', 'sdn.csv', 'alt.csv'], ['US-NONSDN', 'cons_prim.csv', 'cons_alt.csv']]) {
  const kinds = new Map<string, string>();
  for (const r of csv(file(main))) {
    if (!/^\d+$/.test(r[0]) || r.length < 4) continue;
    const kind = { individual: 'person', vessel: 'ship', aircraft: 'aircraft' }[none(r[2])] ?? 'organisation';
    kinds.set(r[0], kind);
    add(list, r[0], kind, none(r[3]), kind === 'person' ? firstLast(r[1]) : r[1]);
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
  const parts = ['Name 1', 'Name 2', 'Name 3', 'Name 4', 'Name 5', 'Name 6'].map(at);
  for (const r of rows) if (r[id] && !/low/i.test(r[weak] ?? '')) add('UK', r[id], { Individual: 'person', Ship: 'ship' }[r[type]] ?? 'organisation', `${r[regime]} | ${r[effect]}`, parts.map((p) => r[p]).filter(Boolean).join(' '));
}

let euDate = '';
{
  const rows = csv(file('eu.csv'), ';');
  const h = rows.next().value as string[];
  const [date, id, kind, name, prog] = ['fileGenerationDate', 'Entity_EU_ReferenceNumber', 'Entity_SubjectType', 'NameAlias_WholeName', 'Entity_Regulation_Programme'].map((n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`EU file has no column ${n}`); return i; });
  for (const r of rows) { euDate ||= r[date]; if (r[id] && r[name]) add('EU', r[id], /person|^P$/i.test(r[kind]) ? 'person' : 'organisation', r[prog], r[name]); }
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
  for (const a of m[2].matchAll(/<(?:INDIVIDUAL|ENTITY)_ALIAS>([\s\S]*?)<\/(?:INDIVIDUAL|ENTITY)_ALIAS>/g)) if (!/low/i.test(tag(a[1], 'QUALITY'))) add('UN', ref, kind, '', tag(a[1], 'ALIAS_NAME'));
}

const all = [...entries.values()];
const whats = [...new Set(all.map((e) => e.what))];
const out = { read, dates: { US: usDate, 'US-NONSDN': usDate, UK: ukDate, EU: euDate, UN: unDate }, whats, entries: all.map((e) => [e.list, e.ref, e.kind[0], whats.indexOf(e.what), ...e.names]) };
writeFileSync('data/sanctions.json', JSON.stringify(out).replace(/\],\[/g, '],\n[') + '\n');
for (const l of Object.keys(out.dates)) console.log(l, out.dates[l as 'US'], all.filter((e) => e.list === l).length, 'entries', all.filter((e) => e.list === l).reduce((s, e) => s + e.names.length, 0), 'names');
