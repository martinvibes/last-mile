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

function inArea(r: Row, area: string): boolean {
  if (findCountry(area)?.iso2 === r[3]) return true;
  const k = norm(area);
  return k === r[4].toLowerCase() || k === norm(regions[`${r[3]}.${r[4]}`] ?? '');
}

function pick(name: string, areas: string[]): Row | null {
  const k = norm(name);
  for (const m of [byMain, byOther]) {
    const hit = m.get(k)?.find((r) => areas.every((a) => inArea(r, a)));
    if (hit) return hit;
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
  let r = pick(name, areas);
  const words = name.split(/\s+/);
  for (let n = 1; !r && n < words.length; n++) r = pick(words.slice(0, -n).join(' '), [words.slice(-n).join(' '), ...areas]);
  if (!r) return null;
  const region = regions[`${r[3]}.${r[4]}`];
  const country = countryByCode(r[3])?.name ?? r[3];
  const sameName = byMain.get(norm(r[0]))!.length > 1;
  return { name: [r[0], sameName && region && norm(region) !== norm(r[0]) ? region : '', country].filter(Boolean).join(', '), country: r[3], lat: r[5], lon: r[6] };
}
