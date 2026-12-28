import { norm } from '../kit/text.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';
import data from '../../data/sanctions.json' with { type: 'json' };

type List = 'US' | 'US-NONSDN' | 'UK' | 'EU' | 'UN';
export const LISTS: Record<List, { name: string; short: string; url: string; restricts: string }> = {
  US: { name: 'US OFAC Specially Designated Nationals (SDN) list', short: 'US', url: 'https://sanctionslist.ofac.treas.gov', restricts: 'US persons may not deal with it, and its assets under US control are blocked' },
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
const SAME: Record<string, string> = Object.fromEntries('muhammad mohammad mohamed mohamad muhammed mohamad mohamud mahomed'.split(' ').map((w) => [w, 'mohammed']));
const words = (s: string): string[] => [...new Set(norm(s).split(' ').filter(Boolean).map((w) => SAME[w] ?? w))];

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
  for (const w of ix.where.keys()) { const a = ix.byStart.get(w[0]); if (a) a.push(w); else ix.byStart.set(w[0], [w]); }
  for (const n of ix.names) n.weight = words(n.text).reduce((s, w) => s + weightOf(ix, w), 0);
  return (index = ix);
}

export type Match = { name: string; list: List; list_name: string; reference: string; type: string; programme: string; restricts: string; score: number };
export const MATCH = 0.85;

/** Listings whose name is close to this one, best first. Unusual words count for more than common ones. */
export function screen(name: string): Match[] {
  const ix = getIndex();
  const asked = words(name);
  const heavy = asked.filter((w) => !LIGHT.has(w));
  if (!heavy.length) return [];
  const total = asked.reduce((s, w) => s + weightOf(ix, w), 0);
  const got = new Map<number, { q: number; c: number }>();
  for (const w of asked) {
    const close = w.length < 4 ? (ix.where.has(w) ? [[w, 1] as const] : []) : (ix.byStart.get(w[0]) ?? []).filter((v) => Math.abs(v.length - w.length) <= 2).map((v) => [v, alike(w, v)] as const).filter(([v, s]) => s === 1 || (s >= 0.92 && v.length >= 4)).sort((a, b) => b[1] - a[1]);
    const seen = new Set<number>();
    for (const [v, s] of close) for (const n of ix.where.get(v)!) {
      if (seen.has(n)) continue;
      seen.add(n);
      const g = got.get(n) ?? { q: 0, c: 0 };
      g.q += weightOf(ix, w) * s * s;
      g.c += weightOf(ix, v);
      got.set(n, g);
    }
  }
  const best = new Map<number, Match>();
  for (const [i, g] of got) {
    const n = ix.names[i];
    const [list, ref, kind, what] = data.entries[n.row] as unknown as Row;
    const asks = g.q / total;
    const covers = Math.min(1, g.c / n.weight);
    let score = asks * (0.75 + 0.25 * covers);
    if (heavy.length === 1 && covers < 0.6) {
      // One word out of a longer name. Enough for a rare surname, not for a word such as Apple.
      const rare = (ix.where.get(heavy[0])?.length ?? 99) <= 12;
      if (!(kind === 'p' && rare && words(n.text).at(-1) === heavy[0])) score = Math.min(score, 0.7);
    }
    if (score < 0.6 || (best.get(n.row)?.score ?? 0) >= score) continue;
    const about = data.whats[what];
    const [programme, effect] = list === 'UK' ? about.split(' | ') : [about, ''];
    best.set(n.row, { name: n.text, list, list_name: LISTS[list].name, reference: ref, type: KINDS[kind] ?? 'organisation', programme: programme.replace(/\] \[/g, ', '), restricts: effect ? effect.replace(/\|/g, ', ') : LISTS[list].restricts, score: Number(score.toFixed(3)) });
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

export type Owner = { name: string; percent: number };
/** Reads "Name 30%, Other Name 30%", or a JSON list of names and percentages. */
export function parseOwners(text: string): Owner[] {
  let owners: Owner[] = [];
  if (/^\s*[[{]/.test(text)) {
    let list: unknown;
    try { list = JSON.parse(text); } catch { throw new BadInput('`owners` is not valid JSON.'); }
    const rows: any[] = Array.isArray(list) ? list : Object.entries(list as object).map(([name, percent]) => ({ name, percent }));
    owners = rows.map((o) => ({ name: String(o?.name ?? o?.owner ?? ''), percent: parseFloat(String(o?.percent ?? o?.percentage ?? o?.share ?? o?.pct ?? '')) }));
  } else {
    for (const m of text.matchAll(/([^\d;%]+?)[\s:=(-]*(\d+(?:\.\d+)?)\s*(?:%|percent)?\s*\)?(?=\s*(?:[,;]|and\b|$))/gi)) owners.push({ name: m[1].replace(/^[\s,;)]*(?:and\s+)?/i, '').trim(), percent: Number(m[2]) });
  }
  if (!owners.length || owners.some((o) => !norm(o.name) || !(o.percent > 0 && o.percent <= 100))) throw new BadInput('Give each owner with a percentage, such as "Jane Doe 30%, John Roe 25%".');
  if (owners.reduce((s, o) => s + o.percent, 0) > 100.01) throw new BadInput('The owners\' shares add up to more than 100%.');
  return owners;
}

function ownership(text: string) {
  const owners = parseOwners(text).map((o) => ({ ...o, lists: [...new Set(screen(o.name).filter((m) => m.score >= 0.9).map((m) => m.list))] }));
  const sum = (l: List) => Number(owners.filter((o) => o.lists.includes(l)).reduce((s, o) => s + o.percent, 0).toFixed(4));
  const pct = { US: sum('US'), UK: sum('UK'), EU: sum('EU') };
  const over = { US: pct.US >= 50, UK: pct.UK > 50, EU: pct.EU >= 50 };
  const say = (Object.keys(pct) as (keyof typeof pct)[]).map((l) => `${l} ${pct[l]}% (${over[l] ? 'meets' : 'below'} the threshold of ${l === 'UK' ? 'more than 50%' : '50% or more'})`).join(', ');
  return {
    fields: { owners: owners.map((o) => ({ ...o, lists: o.lists.map((l) => LISTS[l].short) })), listed_ownership_pct: pct, over_ownership_threshold: over },
    answer: Object.values(pct).some(Boolean) ? ` Shares held by owners who closely match a listing: ${say}. Where the threshold is met, the company is treated as blocked too, even if it is not listed itself.` : ' None of the owners given closely matches a listing.',
  };
}

export const sanctions: Service = {
  id: 'sanctions',
  intent: 'SANCTIONS_SCREENING_MATCH_GENERAL',
  title: 'Last Mile Sanctions Screening',
  description: 'Screens a person, company or ship against the US (OFAC), UK, EU and UN sanctions lists. Returns close matches with a score, what each listing restricts, and the date of each list. Can also add up the shares of listed owners.',
  params: [
    { name: 'name', type: 'string', required: true, description: 'Name of the person, organisation or ship, in Latin letters.', aliases: ['entity', 'person', 'company', 'full_name', 'subject', 'query', 'q'] },
    { name: 'owners', type: 'string', required: false, description: 'Owners and their shares, such as "Jane Doe 30%, John Roe 25%". Used to apply the US, UK and EU ownership thresholds.', aliases: ['ownership', 'shareholders'] },
  ],
  example: { name: 'Igor Sechin' },
  mapping: { input: { name: { from: 'name' } }, output: Object.fromEntries(['name', 'matched', 'matches', 'lists', 'match_score'].map((f) => [f, { path: f }])) },
  async run(q): Promise<Reply> {
    const name = q.name.replace(/^(?:is|are|check|screen)\s+(?=.*(?:sanction|list))/i, '').replace(/\s+(?:currently\s+)?(?:under sanctions|sanctioned|on (?:a|any|the)\b.*(?:list|lists))\s*\??$/i, '').trim();
    if (!/[a-z]{2}/.test(norm(name))) throw new BadInput('Send the name in Latin letters, such as Igor Sechin.');
    const all = screen(name);
    const hits = all.filter((m) => m.score >= MATCH);
    const top = hits.slice(0, 5);
    const lists = (Object.keys(LISTS) as List[]).filter((l) => hits.some((m) => m.list === l));
    const best = all[0]?.score ?? 0;
    const owned = q.owners ? ownership(q.owners) : null;
    const when = `US ${dates.US}, UK ${dates.UK}, EU ${dates.EU}, UN ${dates.UN}`;
    const answer = hits.length
      ? `Possible match: "${name}" closely matches ${top[0].name} (score ${top[0].score}) on the ${lists.map((l) => LISTS[l].short).join(', ')} sanctions ${lists.length > 1 ? 'lists' : 'list'}. ${top[0].list_name}: ${top[0].restricts}. A close name is not proof that it is the same ${top[0].type}; compare birth dates, addresses and identifiers.`
      : `No match: "${name}" does not closely match any name on the US, UK, EU or UN sanctions lists (list dates: ${when}).`;
    return {
      fields: { name, matched: hits.length > 0, match_score: best, lists: lists.map((l) => LISTS[l].name), matches: top.map(({ list, list_name, ...m }) => ({ ...m, list: list_name })), ...owned?.fields },
      answer: answer + (owned?.answer ?? ''),
      as_of: `${data.read}T00:00:00Z`,
      sources: (['US', 'UK', 'EU', 'UN'] as List[]).map((l) => ({ name: LISTS[l].name, url: LISTS[l].url, read_at: `${data.read}T00:00:00Z`, note: `list dated ${dates[l]}` })),
      checks: { list_dates: { US: dates.US, UK: dates.UK, EU: dates.EU, UN: dates.UN }, names_checked: getIndex().names.length },
      limits: ['The lists are a copy from the dates shown, so later changes are not included.', 'Matching is by name only. It is a screening aid, not legal advice.', ...(owned ? ['UK guidance adds up separate owners\' shares only when they act together, so treat the UK total as a warning.'] : [])],
    };
  },
};
