/**
 * Writes data/companies.json: names people use for well-known companies, each with its LEI.
 * The links come from Wikidata (CC0). Every LEI is then read in the GLEIF register, and only entries that exist there are kept.
 * Usage: node scripts/build-companies.ts
 */
import { writeFileSync } from 'node:fs';
import { parts } from '../src/kit/names.ts';

const COMPANY = '?item wdt:P1278 ?lei ; wikibase:sitelinks ?links . FILTER(?links >= 12)';
const NAMES = `SELECT ?item ?label ?lei ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) WHERE { ${COMPANY}
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL { ?item skos:altLabel ?alt . FILTER(LANG(?alt) = "en") }
} GROUP BY ?item ?label ?lei ?links`;
const HOMES = 'SELECT DISTINCT ?item ?country WHERE { ?item wdt:P1278 ?lei ; wdt:P17 ?country }';
const CODES = 'SELECT ?country ?iso WHERE { ?country wdt:P297 ?iso }';
type Item = { label: string; lei: string; links: number; alts: string[]; home: string[] };
type Entry = { name: string; country: string; weight: number };

const get = async (url: string, headers: Record<string, string>): Promise<any> => {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`${r.status}`);
      return await r.json();
    } catch (e) { if (tries === 3) throw e; console.log(url.slice(0, 60), String(e), 'trying again'); await new Promise((ok) => setTimeout(ok, 5000)); }
  }
};

const wikidata = async (query: string): Promise<any[]> => (await get(`https://query.wikidata.org/sparql?${new URLSearchParams({ query })}`, { accept: 'application/sparql-results+json', 'user-agent': 'company-name-list/1.0' })).results.bindings;
const homes = new Map<string, string[]>();
const code = new Map<string, string>((await wikidata(CODES)).map((b) => [b.country.value, b.iso.value]));
for (const b of await wikidata(HOMES)) homes.set(b.item.value, [...(homes.get(b.item.value) ?? []), code.get(b.country.value) ?? '']);
const items: Item[] = (await wikidata(NAMES)).map((b: any) => ({ label: b.label.value, lei: b.lei.value, links: Number(b.links.value), alts: (b.alts?.value ?? '').split('|').filter(Boolean), home: homes.get(b.item.value) ?? [] })).filter((i: Item) => /^[0-9A-Z]{18}\d{2}$/.test(i.lei));

const entries = new Map<string, Entry>();
const leis = [...new Set(items.map((i) => i.lei))];
for (let i = 0; i < leis.length; i += 190) {
  const page = await get(`https://api.gleif.org/api/v1/lei-records?${new URLSearchParams({ 'filter[lei]': leis.slice(i, i + 190).join(','), 'page[size]': '200' })}`, { accept: 'application/vnd.api+json' });
  for (const d of page.data) {
    const e = d.attributes.entity;
    // Cities, states and funds hold an LEI too, but nobody means them when they ask for a company.
    if (['RESIDENT_GOVERNMENT_ENTITY', 'FUND'].includes(e.category) || ['DUPLICATE', 'ANNULLED'].includes(d.attributes.registration.status) || !['ACTIVE', 'INACTIVE'].includes(e.status)) continue;
    entries.set(d.id, { name: e.legalName.name, country: (e.jurisdiction ?? e.legalAddress.country).slice(0, 2), weight: e.status !== 'ACTIVE' ? 0.5 : d.attributes.registration.status === 'LAPSED' ? 0.9 : 1 });
  }
}

const key = (name: string) => parts(name).core.join('');
const claims = new Map<string, Map<string, number>>();
for (const i of items) {
  const e = entries.get(i.lei);
  if (!e) continue;
  // Siemens has several entries. The one that carries the name itself, in the company's own country, is the one people mean.
  const legal = key(e.name), label = key(i.label);
  const fit = (legal === label ? 1 : legal.includes(label) ? 0.95 : 0.9) * (i.home.includes(e.country) ? 1 : 0.97);
  const claim = (name: string, weight: number) => {
    const k = key(name);
    // Two-letter nicknames are mostly airline codes: EY is Etihad.
    if (k.length < (weight === 1 ? 2 : 3) || !/[a-z]/.test(k)) return;
    const held = claims.get(k) ?? claims.set(k, new Map()).get(k)!;
    held.set(i.lei, Math.max(held.get(i.lei) ?? 0, i.links * weight * fit * e.weight));
  };
  claim(i.label, 1);
  for (const alt of i.alts) claim(alt, 0.6);
}
// Merck in the US and Merck in Germany are both well known, so a name keeps up to three companies, best known first.
const names: Record<string, string[]> = {};
for (const [k, held] of [...claims].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const ranked = [...held].sort((a, b) => b[1] - a[1]);
  names[k] = ranked.filter(([, w]) => w >= ranked[0][1] * 0.35).slice(0, 3).map(([lei]) => lei);
}
const used = new Set(Object.values(names).flat());
const companies = Object.fromEntries([...entries].filter(([lei]) => used.has(lei)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([lei, e]) => [lei, [e.country, e.name]]));
writeFileSync(new URL('../data/companies.json', import.meta.url), `${JSON.stringify({ read: new Date().toISOString().slice(0, 10), names, companies })}\n`);
console.log(`${Object.keys(names).length} names for ${used.size} companies`);
