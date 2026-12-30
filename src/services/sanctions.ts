import { findCountry } from '../kit/countries.ts';
import { norm } from '../kit/text.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';
import data from '../../data/sanctions.json' with { type: 'json' };

type List = 'US' | 'US-NONSDN' | 'UK' | 'EU' | 'UN';
export const LISTS: Record<List, { name: string; short: string; url: string; restricts: string }> = {
  US: { name: 'US OFAC Specially Designated Nationals (SDN) list', short: 'US', url: 'https://sanctionslist.ofac.treas.gov', restricts: 'US persons may not deal with the listed party, and its assets under US control are blocked' },
  'US-NONSDN': { name: 'US OFAC Consolidated (non-SDN) list', short: 'US non-SDN', url: 'https://sanctionslist.ofac.treas.gov', restricts: 'narrower US limits, for example on new debt or equity; not a full block' },
  UK: { name: 'UK sanctions list', short: 'UK', url: 'https://www.gov.uk/government/publications/the-uk-sanctions-list', restricts: 'UK measures' },
  EU: { name: 'EU consolidated financial sanctions list', short: 'EU', url: 'https://data.europa.eu/data/datasets/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions', restricts: 'its funds are frozen in the EU, and no funds may be made available to it' },
  UN: { name: 'UN Security Council consolidated list', short: 'UN', url: 'https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list', restricts: 'UN member states must apply measures such as an asset freeze or travel ban' },
};
const KINDS: Record<string, string> = { p: 'person', o: 'organisation', s: 'ship', a: 'aircraft' };
type Row = [list: List, ref: string, kind: string, what: number, ...names: string[]];
export const dates = data.dates as Record<List, string>;

/** Words that say little about who someone is: company forms, and small parts of names. */
const LIGHT = new Set('ltd limited llc inc incorporated co company corp corporation plc ag sa gmbh spa srl sarl bv nv oy ab as jsc pjsc ojsc cjsc oao ooo zao pao ao joint stock public open closed private liability the of and for de la del da do al el bin ibn bint ul ur'.split(' '));
/** Words that many companies share, so they do not tell one company from another. */
const GENERIC = new Set('technologies technology investment investments holding holdings group global international oil gas trading trade bank finance financial capital military wing concern industries industrial industry enterprise enterprises digital electronics organisation organization services service shipping lines airlines airways air engineering energy general national state central first new'.split(' '));
/** One name, many spellings. The first of each row is the one used for comparing. */
const SAME = new Map(['mohammed muhammad mohammad mohamed mohamad muhammed mohamud mahomed', 'hizballah hezbollah hizbollah hizbullah hezballah hisbollah', 'qaida qaeda qaidah kaida', 'usama osama', 'laden ladin', 'taliban taleban', 'hussein hussain husayn husain hossein', 'putin poutine', 'assad asad', 'qadhafi gaddafi qaddafi gadhafi kadhafi', 'aleksandr alexander alexandr oleksandr', 'sergei sergey serhii serguei'].flatMap((row) => row.split(' ').slice(1).map((w): [string, string] => [w, row.split(' ')[0]])));
const words = (s: string): string[] => [...new Set(norm(s).split(' ').filter(Boolean).map((w) => SAME.get(w) ?? w))];

/** Letters that stand for the same sound when a name is moved from another alphabet: Wladimir and Vladimir, Kadirov and Kadyrov. */
const fold = (w: string) => w.replace(/w/g, 'v').replace(/ph/g, 'f').replace(/[qc]k?|kh/g, 'k').replace(/[yj]/g, 'i').replace(/(.)\1/g, '$1');

/** How alike two words are, from 0 to 1. A shared beginning counts for more (Jaro-Winkler). */
export function alike(a: string, b: string): number {
  if (a === b) return 1;
  const reach = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const used = new Array<boolean>(b.length).fill(false);
  const inA: string[] = [];
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - reach); j <= Math.min(b.length - 1, i + reach); j++) if (!used[j] && a[i] === b[j]) { used[j] = true; inA.push(a[i]); break; }
  if (!inA.length) return 0;
  const inB = [...b].filter((_, j) => used[j]);
  const moved = inA.filter((c, i) => c !== inB[i]).length / 2;
  const jaro = (inA.length / a.length + inA.length / b.length + (inA.length - moved) / inA.length) / 3;
  let start = 0;
  while (start < 4 && a[start] === b[start] && start < Math.min(a.length, b.length)) start++;
  return jaro + start * 0.1 * (1 - jaro);
}

type Name = { row: number; text: string; weight: number };
type Index = { names: Name[]; where: Map<string, number[]>; byStart: Map<string, string[]> };
let index: Index | undefined;
const weightOf = (ix: Index, w: string): number => (LIGHT.has(w) ? 0.2 : 1) * Math.log(1 + ix.names.length / (ix.where.get(w)?.length ?? 1));

/** Built on the first question, so other services do not wait for it. */
function getIndex(): Index {
  if (index) return index;
  const ix: Index = { names: [], where: new Map(), byStart: new Map() };
  (data.entries as unknown as Row[]).forEach((r, row) => {
    for (const text of r.slice(4) as string[]) {
      for (const w of words(text)) { const a = ix.where.get(w); if (a) a.push(ix.names.length); else ix.where.set(w, [ix.names.length]); }
      ix.names.push({ row, text, weight: 0 });
    }
  });
  for (const w of ix.where.keys()) { const a = ix.byStart.get(fold(w)[0]); if (a) a.push(w); else ix.byStart.set(fold(w)[0], [w]); }
  for (const n of ix.names) n.weight = words(n.text).reduce((s, w) => s + weightOf(ix, w), 0);
  return (index = ix);
}

export type Match = { name: string; list: List; list_name: string; reference: string; type: string; programme: string; restricts: string; score: number };
const rowOf = (row: number) => (data.entries as unknown as Row[])[row];
const latin = (s: string) => !/[^\u0000-\u024F\u1E00-\u1EFF]/.test(s);
/** The first name the list gives in Latin letters. */
const mainName = (row: number): string => { const names = rowOf(row).slice(4) as string[]; return names.find(latin) ?? names[0]; };
const identifiers = (row: number): string[] => (data.about as Record<string, string[]>)[row] ?? [];
/** A match with what the listing says about the party: its other names, and the dates and numbers that tell it from others. */
function shown({ row, list, list_name, ...m }: Found) {
  const others = (rowOf(row).slice(4) as string[]).filter((n) => n !== m.name && latin(n)).slice(0, 5), known = identifiers(row);
  return { ...m, list: list_name, ...(others.length ? { also_listed_as: others } : {}), ...(known.length ? { identifiers: known } : {}) };
}
function asMatch(row: number, name: string, score: number): Found {
  const [list, ref, kind, what] = rowOf(row);
  const [programme, effect] = list === 'UK' ? data.whats[what].split(' | ') : [data.whats[what], ''];
  return { row, name, list, list_name: LISTS[list].name, reference: ref, type: KINDS[kind] ?? 'organisation', programme: programme.replace(/\] \[/g, ', '), restricts: effect ? effect.replace(/\|/g, ', ') : LISTS[list].restricts, score };
}
export const MATCH = 0.85;
/** Below MATCH, so it is mentioned as the nearest name and never counted. */
const NEAR = 0.8;

const TITLE = /^(?:mr|mrs|ms|miss|dr|doctor|prof|professor|sir|dame|lord|lady|president|vice president|prime minister|foreign minister|minister|general|gen|colonel|col|captain|sheikh|shaykh|sheik|hajji|haji|mullah|ayatollah|ambassador|senator|governor|oligarch|former|ex|the late)\.?\s+(?=\S)/i;
const ROLE = /\s+(?:the\s+)?(?:ceo|chief executive|chairman|chairwoman|president|prime minister|minister|leader|head|director|founder|owner|governor|chief)\s+(?:of|at)\b.*$/i;
/** The name as sent, and without the titles, initials, roles and places that people write around it. */
function plainer(name: string): string[] {
  const of = (s: string) => { let t = s.trim(); while (TITLE.test(t) && t.replace(TITLE, '').trim()) t = t.replace(TITLE, '').trim(); return t; };
  const several = (s: string) => words(s).filter((w) => w.length > 1).length > 1;
  const out = [name, of(name)];
  const bare = of(name.replace(/\([^)]*\)/g, ' '));
  // "Putin, Vladimir" is one name. "Vladimir Putin, Russia" is a name and something about it.
  const before = bare.split(',')[0], first = of(several(before) ? before : bare), named = first.replace(ROLE, '');
  out.push(first, several(named) ? named : first);
  // "Vladimir Putin of Russia" is a person and a place. "Bank of Russia" is one name.
  const placed = out.at(-1)!.replace(/\s+(?:of|from|in)\s+(?:the\s+)?[\p{L}\s]+$/iu, '');
  if (several(placed) && !words(placed).some((w) => GENERIC.has(w))) out.push(placed);
  const last = out.at(-1)!.split(/\s+/).filter((w) => !/^\p{L}\.?$/u.test(w)).join(' ');
  if (several(last)) out.push(last);
  return [...new Set(out)];
}

/** The name inside a question such as "Has Igor Sechin been sanctioned?". */
const nameIn = (asked: string): string => asked.trim()
  .replace(/^(?:please\s+)?(?:is|are|was|has|have|does|do|check|screen)\s+(?:whether\s+|if\s+)?(?=.*(?:sanction|list))/i, '')
  .replace(/^(?:a\s+)?(?:sanctions?|ofac)\s+(?:check|screening|status|search)\s+(?:for|of|on)\s+/i, '')
  .replace(/\s+(?:(?:is|been|currently|appears?|named|listed)\s+)*(?:under (?:any )?sanctions|sanctioned|(?:on|in) (?:a|any|the)\b.*lists?)\s*\??$/i, '')
  .replace(/\s*\?$/, '').trim();

/** Words people write around a name when they ask about it. They are read as such only when at least two of them are there: Will Smith is a name. */
const AROUND = new Set(`i we you he she it they me us him them my our your his their this that these those who whom whose what which where when why how
  is are was were be been being am has have had do does did can could may might should shall would will must to from with by on in at as if whether about against any
  tell say show find see look know want need please check screen verify confirm make sure pay paid paying payment payments send sending sent receive received settle money funds wire transfer invoice
  sanction sanctions sanctioned sanctioning ofac sdn us uk eu un list lists listed watchlist blacklist blacklisted screening status search deal dealing hire buy sell work working onboard
  allowed legal safe ok okay risk risky supplier customer client vendor person man woman company entity named called name born aged currently now still under appear appears not or but so then there
  asap fyi kyc aml pep usd eur gbp usdc usdt dollars euros pounds check checks`.split(/\s+/));
const FILLER = /^(?:the|a|an|of|and|for|or)$/i, PARTICLE = /^(?:al|el|bin|ibn|bint|abu|von|van|der|den|de|da|di|del|la|le|dos|du)$/i, SHORT = /^(?:I|US|UK|EU|UN|OFAC|SDN|OK|ASAP|FYI|KYC|AML|PEP|USD|EUR|GBP|USDC|USDT)$/;
/** The names in a sentence, or null when the text is a name itself. */
function namesIn(text: string): string[] | null {
  const parts = text.replace(/['’]s\b/g, '').replace(/[$€£]\s?\d[\d.,]*[kKmM]?(?=\s|$)|\b\d[\d.,]*[kKmM]?(?=\s?(?:usd|eur|gbp|usdc|usdt|dollars|euros|pounds)\b)/gi, ' ').split(/([,;:?!()"“”]|\.(?=\s|$))/).map((p) => p.split(/\s+/).filter(Boolean)), all = parts.flat().filter((w) => /[\p{L}\p{N}]/u.test(w));
  const shouted = text === text.toUpperCase(), cased = !shouted && /\p{Lu}/u.test(all.slice(1).join(' '));
  const around = (w: string) => AROUND.has(w.toLowerCase()) && (w === all[0] || shouted || SHORT.test(w) || w === w.toLowerCase());
  if (all.length === 1 && /^(?:i|we|you|he|she|it|they|me|us|him|her|them|this|that)$/.test(all[0].toLowerCase())) return [];
  if (all.filter(around).length < 2) return null;
  const runs: { words: string[]; place: boolean }[] = [];
  let before = '';
  for (const part of parts) {
    let open = false;
    for (const w of part) {
      if (around(w) || !/[\p{L}\p{N}]/u.test(w)) { open = false; before = w.toLowerCase(); continue; }
      if (open) runs.at(-1)!.words.push(w); else { runs.push({ words: [w], place: /^(?:in|from|at)$/.test(before) && runs.length > 0 }); open = true; }
      before = '';
    }
  }
  const small = (w: string) => FILLER.test(w) || (cased && w === w.toLowerCase() && !PARTICLE.test(w) && !/\d/.test(w));
  const named = runs.filter((r) => !r.place && !r.words.every(small));
  const names = (named.length ? named : runs.filter((r) => r.place).slice(0, 1)).map(({ words: r }) => { while (r.length && small(r[0])) r = r.slice(1); while (r.length && small(r.at(-1)!)) r = r.slice(0, -1); return r.join(' '); });
  return [...new Set(names.filter((n) => /\p{L}{2}/u.test(n) && !findCountry(n)))];
}
/** Words that say what someone does, and words that make a company's name out of a person's. */
const JOB = /^(?:ceo|cfo|coo|cto|chief|chairman|chairwoman|director|founder|president|minister|oligarch|businessman|politician|owner|beneficiary|passport|dob|nationality|citizen)$/i, HOUSE = /^(?:foundation|fund|trust|estate|family|charity|company|holdings?|group|partners|associates|sons|brothers|trading|investments?|capital)$/i;
/**
 * Two to five words in a row that are a listed name, or one word that is the name of a listed organisation.
 * Many ordinary names hold a listed one (Advanced Micro Devices, Doctors Without Borders), so the words around it have to be words about a person,
 * or words that make a company's name out of a listed person's. When the text gives no capitals to go by, any place counts.
 */
function heldIn(name: string, sentence: boolean): string | undefined {
  const w = name.replace(/['’]s\b/g, '').split(/[\s,;:?!()"“”]+/).filter(Boolean), open = sentence && !/\p{Lu}/u.test(name);
  const found: { part: string; score: number }[] = [];
  for (let n = Math.min(5, w.length - 1); n >= (open ? 1 : 2); n--) for (let i = 0; i + n <= w.length; i++) {
    const part = w.slice(i, i + n), text = part.join(' '), rest = [...w.slice(0, i), ...w.slice(i + n)];
    if (FILLER.test(part[0]) || FILLER.test(part.at(-1)!) || (n === 1 && AROUND.has(part[0]))) continue;
    if (n > 1 && words(text).filter((x) => !LIGHT.has(x) && !GENERIC.has(x)).length < 2) continue;
    const about = open || rest.some((x) => AROUND.has(x.toLowerCase()) || JOB.test(x) || /\d/.test(x)), house = rest.every((x) => LIGHT.has(x.toLowerCase().replace(/\./g, '')) || HOUSE.test(x));
    if (!about && !house) continue;
    const top = lookFor(text).filter((m) => (m.type === 'person' ? n > 1 : m.type === 'organisation' && about) && m.score >= (n === 1 ? 0.88 : 0.97)).sort((a, b) => b.score - a.score)[0];
    if (top) found.push({ part: text, score: top.score });
  }
  return found.sort((a, b) => b.score - a.score || b.part.length - a.part.length)[0]?.part;
}

type Found = Match & { row: number };
/** Listings whose name is close to this one, best first. Unusual words count for more than common ones. */
function look(name: string): Found[] {
  const best = new Map<number, Found>();
  for (const n of plainer(name)) for (const m of lookFor(n)) if (!((best.get(m.row)?.score ?? 0) >= m.score)) best.set(m.row, m);
  return [...best.values()].sort((a, b) => b.score - a.score);
}
export const screen = (name: string): Match[] => look(name).map(({ row, ...m }) => m);

function lookFor(name: string): Found[] {
  const ix = getIndex();
  const asked = words(name);
  const heavy = asked.filter((w) => !LIGHT.has(w));
  if (!heavy.length) return [];
  const telling = heavy.filter((w) => !GENERIC.has(w));
  const isCompany = asked.some((w) => LIGHT.has(w) && /^(?:ltd|limited|llc|inc|incorporated|co|company|corp|corporation|plc|gmbh|jsc|pjsc)$/.test(w));
  const total = asked.reduce((s, w) => s + weightOf(ix, w), 0);
  const got = new Map<number, { q: number; c: number; exact: number }>();
  for (const w of asked) {
    const f = fold(w);
    const likeness = (v: string) => (v === w ? 1 : fold(v) === f ? 0.97 : alike(w, v));
    const close = w.length < 4 ? (ix.where.has(w) ? [[w, 1] as const] : []) : (ix.byStart.get(f[0]) ?? []).filter((v) => Math.abs(v.length - w.length) <= 2).map((v) => [v, likeness(v)] as const).filter(([v, s]) => s === 1 || (s >= 0.92 && v.length >= 4)).sort((a, b) => b[1] - a[1]);
    const seen = new Set<number>();
    for (const [v, s] of close) for (const n of ix.where.get(v)!) {
      if (seen.has(n)) continue;
      seen.add(n);
      const g = got.get(n) ?? { q: 0, c: 0, exact: 0 };
      g.q += weightOf(ix, w) * s * s;
      g.c += weightOf(ix, v);
      if (telling.includes(w) && (v === w || fold(v) === f)) g.exact++;
      got.set(n, g);
    }
  }
  const spread = (w: string) => ix.where.get(w)?.length ?? 0;
  const rarest = Math.min(...heavy.map((w) => spread(w) || Infinity));
  const best = new Map<number, Found>();
  for (const [i, g] of got) {
    const n = ix.names[i];
    const kind = rowOf(n.row)[2];
    const asks = g.q / total;
    const covers = Math.min(1, g.c / n.weight);
    let score = asks * (0.75 + 0.25 * covers);
    const cap = (when: boolean) => { if (when) score = Math.min(score, NEAR); };
    if (heavy.length === 1 && covers < 0.95) {
      // One word out of a longer name. Enough for a rare surname, or for the one telling word of a company, not for a word such as Apple.
      const own = words(n.text), first = own.find((w) => !LIGHT.has(w));
      const surname = kind === 'p' && spread(heavy[0]) <= 12 && own.at(-1) === heavy[0];
      const brand = kind === 'o' && first === heavy[0] && own.every((w) => w === heavy[0] || LIGHT.has(w) || GENERIC.has(w));
      if (brand && !GENERIC.has(heavy[0])) score = Math.max(score, 0.88);
      else if (!surname) score = Math.min(score, 0.7);
    }
    // Tesla is not Tesa, and Zenith Bank is not Bank Zenit: when one word tells who it is, that word has to be right.
    cap(telling.length === 1 && !g.exact);
    cap(!telling.length && covers < 0.95);
    // Juan Perez is not every man with both names among his four.
    cap(kind === 'p' && covers < 0.8 && rarest > 25);
    cap(isCompany && (kind === 's' || kind === 'a'));
    if (score < 0.6 || (best.get(n.row)?.score ?? 0) >= score) continue;
    best.set(n.row, asMatch(n.row, n.text, Number(score.toFixed(3))));
  }
  return [...best.values()];
}

const telling = (s: string) => words(s).filter((w) => !LIGHT.has(w)).sort().join(' ');
/** Two listings are taken for the same person or company when any of their names are the same words. */
function sameParty(a: number, b: number): boolean {
  const names = (row: number) => (rowOf(row).slice(4) as string[]).map(telling);
  const mine = new Set(names(a));
  return a === b || names(b).some((n) => mine.has(n));
}

/** The words that tell one organisation from another: not legal forms, not trade words, not very short ones. */
const own = (s: string) => words(s).filter((w) => w.length > 3 && !LIGHT.has(w) && !GENERIC.has(w));
let byName: Map<string, number[]> | undefined;
/** Listings of organisations by the telling words of each of their names. A name without a word of its own joins nothing. */
function organisations(): Map<string, number[]> {
  if (byName) return byName;
  byName = new Map();
  (data.entries as unknown as Row[]).forEach((r, row) => {
    if (r[2] !== 'o') return;
    for (const key of new Set((r.slice(4) as string[]).filter((n) => own(n).length > 0).map(telling))) { const a = byName!.get(key); if (a) a.push(row); else byName!.set(key, [row]); }
  });
  return byName;
}
type Linked = Found & { via: List };
/** The same organisation on lists that hold none of the names asked for: Garantex Europe OU is Garantex on the EU list, and the US entry has both names.
 * The name that joins them must hold a word of the name that matched: Hezbollah and the Houthis are both also called Ansar Allah. */
function elsewhere(party: Found[]): Linked[] {
  const on = new Set(party.map((m) => m.list)), out = new Map<List, Linked>();
  for (const m of party) if (rowOf(m.row)[2] === 'o') for (const name of (rowOf(m.row).slice(4) as string[]).filter((n) => own(n).some((w) => own(m.name).includes(w)))) for (const row of organisations().get(telling(name)) ?? []) {
    const list = rowOf(row)[0];
    if (!on.has(list) && !out.has(list)) out.set(list, { ...asMatch(row, (rowOf(row).slice(4) as string[]).find((n) => telling(n) === telling(name))!, m.score), via: m.list });
  }
  return [...out.values()];
}

/** Listings close enough to count, and among them those that share a name with the closest one. */
export function possible(name: string): { all: Found[]; hits: Found[]; party: Found[]; linked: Linked[] } {
  const all = look(name), hits = all.filter((m) => m.score >= MATCH);
  const party = hits.filter((m) => sameParty(hits[0].row, m.row));
  return { all, hits, party, linked: elsewhere(party) };
}

export type Owner = { name: string; percent: number };
/** Reads "Name 30%, Other Name 30%", or a JSON list of names and percentages. */
export function parseOwners(text: string): Owner[] {
  let owners: Owner[] = [];
  if (text.length > 4000) throw new BadInput('`owners` is too long. The limit is 4,000 characters.');
  if (/^\s*[[{]/.test(text)) {
    let list: unknown;
    try { list = JSON.parse(text); } catch { throw new BadInput('`owners` is not valid JSON.'); }
    const rows: any[] = Array.isArray(list) ? list : Object.entries(list as object).map(([name, percent]) => ({ name, percent }));
    owners = rows.map((o) => ({ name: String(o?.name ?? o?.owner ?? ''), percent: parseFloat(String(o?.percent ?? o?.percentage ?? o?.share ?? o?.pct ?? '')) }));
  } else {
    // Each share ends the text about one owner, so what stands before it is the name. Every step reads on from the last, which keeps long text quick.
    let last = 0;
    for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s{0,3}(?:%|percent\b)?\s{0,3}\)?(?=\s{0,3}(?:[,;]|and\b|$))/gi)) {
      const before = text.slice(last, m.index);
      const end = before.search(/\S\s*$/), name = before.slice(0, end + 1).split('').reverse().join('').replace(/^[\s:=(-]+/, '').split('').reverse().join('');
      owners.push({ name: name.replace(/^[\s,;)]*(?:and\s+)?/i, '').trim(), percent: Number(m[1]) });
      last = m.index + m[0].length;
    }
  }
  if (!owners.length || owners.some((o) => !norm(o.name) || /[;%]/.test(o.name) || !(o.percent > 0 && o.percent <= 100))) throw new BadInput('Give each owner with a percentage, such as "Jane Doe 30%, John Roe 25%".');
  if (owners.reduce((s, o) => s + o.percent, 0) > 100.01) throw new BadInput('The owners\' shares add up to more than 100%.');
  return owners;
}

const OWNERSHIP_RULES = {
  US: '50% or more held in total by blocked persons. Control without ownership is not enough.',
  UK: 'More than 50% held, or control by a listed person.',
  EU: '50% or more held, or control by a listed person.',
  UN: 'The UN sets no percentage. Its resolutions freeze what a listed party owns or controls, directly or indirectly, and each member state applies them through its own law.',
};
function ownership(text: string) {
  const parsed = parseOwners(text).map((o) => { const found = look(o.name).filter((m) => m.score >= 0.9); return { ...o, found: [...found, ...elsewhere(found.filter((m) => sameParty(found[0].row, m.row)))] }; });
  // One party under two of its names is one owner, on the same lists. Its share may have been written down twice.
  const same = (a: Found[], b: Found[]) => a.length > 0 && b.length > 0 && sameParty(a[0].row, b[0].row);
  const owners = parsed.map(({ found, ...o }) => ({ ...o, lists: [...new Set(parsed.filter((p) => p.found === found || same(p.found, found)).flatMap((p) => p.found.map((m) => m.list)))] }));
  const sum = (l: List) => Number(owners.filter((o) => o.lists.includes(l)).reduce((s, o) => s + o.percent, 0).toFixed(4));
  const pct = { US: sum('US'), UK: sum('UK'), EU: sum('EU') };
  const over = { US: pct.US >= 50, UK: pct.UK > 50, EU: pct.EU >= 50 };
  const say = (Object.keys(pct) as (keyof typeof pct)[]).map((l) => `${l} ${pct[l]}% (${over[l] ? 'meets' : 'below'} the threshold of ${l === 'UK' ? 'more than 50%' : '50% or more'})`).join(', ');
  const twice = parsed.flatMap((a, i) => parsed.slice(i + 1).filter((b) => same(a.found, b.found)).map((b) => {
    const both = Number((a.percent + b.percent).toFixed(4)), { list, reference } = a.found[0];
    return ` "${a.name}" and "${b.name}" are names of the same listed party (${LISTS[list].short} entry ${reference})${a.percent === b.percent ? `. If this is one holding written twice, count it once, ${a.percent}%; if they are two separate holdings, they add up to ${both}%` : `, so their shares add up to ${both}%`}.`;
  }));
  return {
    fields: { owners: owners.map((o) => ({ ...o, lists: o.lists.map((l) => LISTS[l].short) })), listed_ownership_pct: pct, over_ownership_threshold: over },
    answer: (Object.values(pct).some(Boolean) ? ` Shares held by owners who closely match a listing: ${say}. Where the threshold is met, the company is treated as blocked too, even if it is not listed itself.` : ' None of the owners given closely matches a listing.') + twice.join(''),
  };
}

const WALLET = /\b(?:0x[0-9a-fA-F]{40}|bc1[a-z0-9]{20,87}|(?=\w*\d)[1-9A-HJ-NP-Za-km-z]{25,44})\b/;
const wallets = data.wallets as Record<string, number[]>;
const and = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const ALL: List[] = ['US', 'US-NONSDN', 'UK', 'EU', 'UN'];

export const sanctions: Service = {
  id: 'sanctions',
  intent: 'SANCTIONS_SCREENING_MATCH_GENERAL',
  title: 'Last Mile Sanctions Screening',
  description: 'Screens a person, company, ship or crypto address against the US (OFAC), UK, EU and UN sanctions lists. Returns close matches with a score, what each listing restricts, and the date of each list. Can also add up the shares of listed owners.',
  params: [
    { name: 'name', type: 'string', required: true, description: 'Name of the person, organisation or ship, in Latin letters, or a crypto address.', aliases: ['entity', 'person', 'company', 'full_name', 'subject', 'query', 'q'] },
    { name: 'owners', type: 'string', required: false, description: 'Owners and their shares, such as "Jane Doe 30%, John Roe 25%". Used to apply the US, UK and EU ownership thresholds.', aliases: ['ownership', 'shareholders'] },
  ],
  example: { name: 'Igor Sechin' },
  mapping: { input: { name: { from: 'name' } }, output: Object.fromEntries(['name', 'matched', 'matches', 'lists', 'match_score'].map((f) => [f, { path: f }])) },
  async run(q): Promise<Reply> {
    const wallet = WALLET.exec(q.name)?.[0];
    if (!wallet && q.name.length > 300) throw new BadInput('Send the name alone, such as Igor Sechin. This is longer than any name.');
    let name = wallet ?? nameIn(q.name), held: string | undefined;
    if (!wallet && !/[a-z]{2}/.test(norm(name))) throw new BadInput('Send the name in Latin letters, such as Igor Sechin.');
    if (!wallet && !possible(name).hits.length) {
      // Before saying that a name is on no list, look for a listed name inside what was sent.
      const inside = namesIn(name);
      const listedOne = inside?.find((n) => possible(n).hits.length) ?? (inside ?? [name]).find((n) => (held = heldIn(n, inside !== null)));
      if (listedOne) name = listedOne;
      else if (inside && inside.length !== 1) throw new BadInput(`Send the name alone, such as Igor Sechin. ${inside.length ? `This holds more than one: ${inside.slice(0, 4).join('; ')}.` : 'This holds no name.'}`);
      else if (inside) name = inside[0];
    }
    // Several people can share a name, so the lists named are those that hold the best match.
    const listed = wallet ? (wallets[/^0x/i.test(wallet) ? wallet.toLowerCase() : wallet] ?? []).map((row) => asMatch(row, mainName(row), 1)) : [];
    const { all, hits, party, linked } = wallet ? { all: listed, hits: listed, party: listed, linked: [] } : possible(held ?? name), others = hits.filter((m) => !party.includes(m));
    const top = [...party, ...linked.map(({ via, ...m }) => m), ...others].slice(0, 5);
    const lists = ALL.filter((l) => party.some((m) => m.list === l));
    const best = all[0]?.score ?? 0;
    const owned = q.owners ? ownership(q.owners) : null;
    const when = `US ${dates.US}, UK ${dates.UK}, EU ${dates.EU}, UN ${dates.UN}`;
    const on = `${and(lists.map((l) => `${LISTS[l].short} (entry ${party.find((m) => m.list === l)!.reference})`))} sanctions ${lists.length > 1 ? 'lists' : 'list'}`;
    const off = ALL.filter((l) => l !== 'US-NONSDN' && !lists.includes(l) && ![...others, ...linked].some((m) => m.list === l)).map((l) => (l === 'US' && lists.includes('US-NONSDN') ? 'US SDN' : LISTS[l].short));
    const effect = () => ` ${top[0].list_name}: ${top[0].restricts}.${linked.map((m) => ` The ${LISTS[m.list].short} list has it as ${m.name} (entry ${m.reference}), a name the ${LISTS[m.via].short} entry gives for it.`).join('')}${off.length ? ` No match by that ${wallet ? 'address' : 'name'} on the ${and(off)} list${off.length > 1 ? 's' : ''}.` : ''}`;
    const known = party.map((m) => identifiers(m.row)).find((a) => a.length)?.slice(0, 2).join(', ');
    let answer: string;
    if (wallet) {
      answer = hits.length ? `Yes, the crypto address ${wallet} is given for ${mainName(top[0].row)} on the ${on}.${effect()}`
        : `No, ${wallet} is not one of the ${Object.keys(wallets).length.toLocaleString('en-US')} crypto addresses on the US, UK and EU sanctions lists (lists dated ${when}). That does not show who controls it.`;
    } else if (hits.length) {
      const main = mainName(top[0].row), exact = top[0].score >= 0.999;
      answer = `${held ? `Possible match: "${name}" contains the listed name "${held}", which is on the ${on}.` : exact ? `Yes, the name "${name}" is on the ${on}${norm(main) === norm(name) ? '' : `, listed as ${main}`}.` : `Possible match: "${name}" is close to ${top[0].name} (score ${top[0].score}), who is on the ${on}.`.replace(', who is', top[0].type === 'person' ? ', who is' : ', which is')}${effect()}`
        + (others.length ? ` ${others.length === 1 ? 'One other listed name is' : `${others.length} other listed names are`} also close, such as ${others[0].name} (${LISTS[others[0].list].short}).` : '')
        + ` A ${exact ? 'shared' : 'close'} name is not proof that it is the same ${top[0].type}: compare ${known ?? (top[0].type === 'person' ? 'birth dates and nationality' : 'addresses and registration numbers')}.`;
    } else {
      answer = `No, the name "${name}" is not on the US, UK, EU or UN sanctions lists, and no listed name is close enough to count (lists dated ${when}).${all.length ? ` The nearest listed name is ${all[0].name} (${LISTS[all[0].list].short}, a ${all[0].type.replace('organisation', 'company or group')}).` : ''}`;
    }
    return {
      fields: { name, matched: hits.length > 0, match_score: best, lists: ALL.filter((l) => lists.includes(l) || linked.some((m) => m.list === l)).map((l) => LISTS[l].name), matches: top.map(shown), ...owned?.fields },
      answer: answer + (owned?.answer ?? ''),
      as_of: `${data.read}T00:00:00Z`,
      sources: (['US', 'UK', 'EU', 'UN'] as List[]).map((l) => ({ name: LISTS[l].name, url: LISTS[l].url, read_at: `${data.read}T00:00:00Z`, note: `list dated ${dates[l]}` })),
      checks: { list_dates: { US: dates.US, UK: dates.UK, EU: dates.EU, UN: dates.UN }, ...(wallet ? { addresses_checked: Object.keys(wallets).length } : { names_checked: getIndex().names.length }), ...(owned ? { ownership_rules: OWNERSHIP_RULES } : {}) },
      limits: ['The lists are a copy from the dates shown, so later changes are not included.', 'The EU list covers asset freezes. Other EU measures, such as limits on finance or trade with a named company, are in separate annexes and are not checked.', wallet ? 'Only addresses the lists themselves publish are checked, not addresses linked to them.' : 'Matching is by name only. It is a screening aid, not legal advice.', ...(owned ? ['UK guidance adds up separate owners\' shares only when they act together, so treat the UK total as a warning.'] : [])],
    };
  },
};
