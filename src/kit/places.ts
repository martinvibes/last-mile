import data from '../../data/places.json' with { type: 'json' };
import { countryByCode, findCountry } from './countries.ts';
import { norm } from './text.ts';
import { BadInput } from './types.ts';

export type Place = { name: string; country: string; lat: number; lon: number };
type Row = [name: string, main: string, others: string, cc: string, region: string, lat: number, lon: number, population: number];

const regions: Record<string, string> = data.regions;
// Rows are sorted by population, so the first match is always the largest city.
const byMain = new Map<string, Row[]>();
const byOther = new Map<string, Row[]>();
const add = (m: Map<string, Row[]>, k: string, r: Row) => { const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); };
for (const r of data.places as Row[]) {
  for (const k of r[1].split('|')) add(byMain, k, r);
  if (r[2]) for (const k of r[2].split('|')) add(byOther, k, r);
}

export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Short forms that the city list does not use. */
const PROVINCES: Record<string, Record<string, string>> = {
  CA: { ab: 'alberta', bc: 'british columbia', mb: 'manitoba', nb: 'new brunswick', nl: 'newfoundland and labrador', ns: 'nova scotia', nt: 'northwest territories', nu: 'nunavut', on: 'ontario', pe: 'prince edward island', pei: 'prince edward island', qc: 'quebec', pq: 'quebec', sk: 'saskatchewan', yt: 'yukon' },
  AU: { nsw: 'new south wales', vic: 'victoria', qld: 'queensland', wa: 'western australia', sa: 'south australia', tas: 'tasmania', act: 'australian capital territory', nt: 'northern territory' },
};
function inArea(r: Row, area: string): boolean {
  if (findCountry(area)?.iso2 === r[3]) return true;
  const k = norm(area).replace(/ (state|province|region|county|prefecture)$/, '');
  return k === r[4].toLowerCase() || k === norm(regions[`${r[3]}.${r[4]}`] ?? '') || PROVINCES[r[3]]?.[k] === norm(regions[`${r[3]}.${r[4]}`] ?? '') || r[1].split('|').includes(k);
}

/** Names where the largest city with that exact spelling is not the one people mean. */
export const MEANT: Record<string, string> = {
  'st petersburg': 'Saint Petersburg, Russia', medina: 'Madinah, Saudi Arabia', hanover: 'Hannover, Germany', calcutta: 'Kolkata, India', bali: 'Denpasar, Indonesia', valencia: 'Valencia, Spain', odessa: 'Odesa, Ukraine',
  victoria: 'Victoria, British Columbia, Canada', bethlehem: 'Bethlehem, Palestine', la: 'Los Angeles, United States', hawaii: 'Honolulu, United States', pekin: 'Beijing, China', leon: 'León de los Aldama, Mexico', singapur: 'Singapore, Singapore',
  newcastle: 'Newcastle upon Tyne, United Kingdom', goa: 'Panjim, India', panaji: 'Panjim, India', nara: 'Nara-shi, Japan', halle: 'Halle (Saale), Germany', padova: 'Padua, Italy', dalat: 'Ðà Lạt, Vietnam', marsella: 'Marseille, France', 'puerto rico': 'San Juan, Puerto Rico',
  kerala: 'Thiruvananthapuram, India', kashmir: 'Srinagar, India', java: 'Jakarta, Indonesia', sumatra: 'Medan, Indonesia', majorca: 'Palma, Spain', mallorca: 'Palma, Spain', cornwall: 'Truro, United Kingdom', essex: 'Chelmsford, United Kingdom', devon: 'Exeter, United Kingdom', yorkshire: 'Leeds, United Kingdom', siberia: 'Novosibirsk, Russia', hessen: 'Frankfurt am Main, Germany',
};
const HOME_NATIONS: Record<string, string> = { scotland: 'Edinburgh', wales: 'Cardiff', 'northern ireland': 'Belfast' };

/** A bare country name stands for its capital, unless a city there has the same name. Codes are left alone: LA and CA are not countries to most people. */
function capitalOf(name: string): Row | null {
  const k = norm(name);
  const c = k.length > 3 || /^(uk|usa|uae|drc)$/.test(k) ? findCountry(k) : null;
  if (!c || byMain.get(k)?.some((r) => r[3] === c.iso2)) return null;
  return pick(HOME_NATIONS[k] ?? c.capital, [c.name]);
}

function pick(name: string, areas: string[]): Row | null {
  const k = norm(name);
  for (const m of [byMain, byOther]) {
    const hit = m.get(k)?.find((r) => areas.every((a) => inArea(r, a)));
    if (hit) return hit;
  }
  return null;
}

/** Regions by name. "Florida" is a town in Cuba too, but the state is what people mean. */
const byRegion = new Map<string, { cc: string; code: string; name: string }[]>();
for (const [key, name] of Object.entries(regions)) { const [cc, code] = [key.slice(0, 2), key.slice(3)], k = norm(name), a = byRegion.get(k); if (a) a.push({ cc, code, name }); else byRegion.set(k, [{ cc, code, name }]); }
const STATES = new Set(['US', 'CA', 'AU']);
/** Where the city or country of that name is meant and not the state. */
const NOT_A_STATE = new Set(['new york', 'washington', 'georgia', 'victoria']);
function largestIn(name: string, areas: string[]): { row: Row; region: string } | null {
  const asked = norm(name), k = asked.replace(/^(?:state|province|region) of (?:the )?/, '').replace(/ (?:state|province|region)$/, '');
  const country = areas.length === 1 ? findCountry(areas[0])?.iso2 : undefined;
  if (areas.length && !country) return null;
  if (!country && asked === k && NOT_A_STATE.has(k)) return null;
  const named = (byRegion.get(k) ?? byRegion.get(asked) ?? []).filter((g) => !country || g.cc === country).sort((a, b) => Number(STATES.has(b.cc)) - Number(STATES.has(a.cc)));
  const city = asked === k ? pick(name, areas) : null;
  for (const g of named) {
    // Quebec and Madrid are cities in the region of the same name, and a large city comes before a region elsewhere.
    if (city && ((city[3] === g.cc && city[4] === g.code) || (!STATES.has(g.cc) && city[7] >= 100_000))) return null;
    const row = (data.places as Row[]).find((r) => r[3] === g.cc && r[4] === g.code);
    if (row) return { row, region: g.name };
  }
  return null;
}

/** Finds a place by coordinates or name. Returns null when it is not known. Never guesses. */
export function findPlace(q: string): Place | null {
  const text = q.trim();
  const at = text.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*°?\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*°?\s*\)?$/);
  if (at) {
    const [lat, lon] = [Number(at[1]), Number(at[2])];
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new BadInput('Latitude must be from -90 to 90 and longitude from -180 to 180.');
    return { name: `${lat}, ${lon}`, country: '', lat, lon };
  }
  const cleaned = text.replace(/^(the\s+)?(city|town) of\s+/i, '').replace(/^(weather|temperature)\s+(in|at|for)\s+/i, '').replace(/\s+city$/i, (m, i) => (i > 0 ? m : ''));
  const [name, ...areas] = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  if (!name) throw new BadInput('Give a place name, an airport code, or latitude,longitude.');
  const meant = areas.length ? undefined : MEANT[norm(name)];
  if (meant) return findPlace(meant);
  const capital = areas.length ? null : capitalOf(name);
  const state = capital ? null : largestIn(name, areas);
  let r = capital ?? state?.row ?? pick(name, areas);
  const words = name.split(/\s+/);
  for (let n = 1; !r && n < words.length; n++) r = pick(words.slice(0, -n).join(' '), [words.slice(-n).join(' '), ...areas]);
  if (!r) return null;
  const region = regions[`${r[3]}.${r[4]}`];
  const country = countryByCode(r[3])?.name ?? r[3];
  const sameName = byMain.get(norm(r[0]))!.length > 1;
  return { name: [r[0], sameName && region && norm(region) !== norm(r[0]) ? region : '', country].filter(Boolean).join(', ') + (capital ? ' (the capital)' : state ? ` (the largest city in ${state.region})` : ''), country: r[3], lat: r[5], lon: r[6] };
}
