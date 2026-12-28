import airports from '../../data/airports.json' with { type: 'json' };
import { findPlace, kmBetween } from './places.ts';
import { norm } from './text.ts';

type Row = [icao: string, iata: string, site: string, country: string, lat: number, lon: number, priority: number];
export type Airport = { code: string; name: string; country: string; lat: number; lon: number };
const rows = airports as Row[];
const asAirport = (r: Row): Airport => ({ code: r[0], name: `${r[2].replace('/', ' ').replace(/ (Intl|Arpt|Fld|Apt)\b.*$/, '')} airport`, country: r[3], lat: r[4], lon: r[5] });
const FILLER = /\b(?:airport|aerodrome|airfield|intl|international|arpt|the|weather|at|in)\b/g;
/** Names people use that the official list writes differently. */
const KNOWN: Record<string, string> = { 'charles de gaulle': 'LFPG', 'paris charles de gaulle': 'LFPG', 'roissy': 'LFPG', 'john f kennedy': 'KJFK', 'murtala muhammed': 'DNMM', 'lagos murtala muhammed': 'DNMM', 'nnamdi azikiwe': 'DNAA', 'ohare': 'KORD', 'chicago ohare': 'KORD', 'dulles': 'KIAD', 'washington dulles': 'KIAD', 'reagan national': 'KDCA', 'barajas': 'LEMD', 'fiumicino': 'LIRF', 'malpensa': 'LIMC', 'sheremetyevo': 'UUEE', 'incheon': 'RKSI', 'narita': 'RJAA', 'chek lap kok': 'VHHH', 'pudong': 'ZSPD', 'indira gandhi': 'VIDP', 'kotoka': 'DGAA', 'jomo kenyatta': 'HKJK', 'or tambo': 'FAOR', laguardia: 'KLGA', 'la guardia': 'KLGA' };
/** Airport names that stand on their own. Any other name needs the word "airport" or its city: Yosemite is a park, not Fresno's airport. */
const ALONE = new Set('heathrow gatwick stansted schiphol orly linate ciampino haneda gimpo hongqiao suvarnabhumi changi baiyun hartsfield arlanda gardermoen vnukovo domodedovo ben gurion pearson trudeau shivaji daxing'.split(' '));

/** True for "London Heathrow", which has a word from each side of "London/Heathrow Intl". */
const bothParts = (site: string, words: string[]) => { const [city, own] = site.split('/').map((p) => norm(p).split(' ')); return Boolean(own) && words.some((w) => city.includes(w)) && words.some((w) => own.includes(w)); };

/** Finds an airport by code or name. A plain city name gives null, so cities get the city forecast. */
export function findAirport(text: string): Airport | null {
  const q = text.trim();
  const says = /\b(?:airport|aerodrome|airfield|intl)\b/i.test(q);
  const code = q.replace(/\s*\b(?:airport|aerodrome)\b\s*/i, '').trim();
  // Three capitals are an airport to most people: MAN is Manchester, not Man in Ivory Coast.
  if (/^[A-Z]{3}$/.test(code) && !/^(?:USA|UAE|DRC|NYC)$/.test(code)) { const r = rows.find((x) => x[1] === code); if (r) return asAirport(r); }
  const city = findPlace(code);
  if (/^[A-Za-z]{3,4}$/.test(code) && (says || !city)) {
    const r = rows.find((x) => x[code.length === 4 ? 0 : 1] === code.toUpperCase());
    if (r) return asAirport(r);
  }
  if (!says && findPlace(q)) return null;
  const inside = /\(([A-Z]{3,4})\)/.exec(q); // "New York (JFK)"
  if (inside) { const r = rows.find((x) => x[inside[1].length === 4 ? 0 : 1] === inside[1]); if (r) return asAirport(r); }
  const name = norm(q).replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (!name) return null;
  const known = rows.find((x) => x[0] === KNOWN[name]);
  if (known) return asAirport(known);
  const words = name.split(' ');
  const near = findPlace(name);
  const hits = rows.filter((r) => { const site = norm(r[2]).split(' '); return words.every((w) => site.includes(w)) && (says || words.every((w) => ALONE.has(w)) || bothParts(r[2], words)); });
  const local = near ? hits.filter((r) => kmBetween(near, { lat: r[4], lon: r[5] }) < 120) : hits;
  const best = (local.length ? local : says && near ? rows.filter((r) => r[6] <= 5 && kmBetween(near, { lat: r[4], lon: r[5] }) < 60) : near ? [] : hits).sort((a, b) => a[6] - b[6])[0];
  return best ? asAirport(best) : null;
}

const seconds = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
/** When an airport report was made. Many are sent a few minutes before the round time stamped on them, which must not look like a report from the future. */
export function reportTime(m: { obsTime: number; receiptTime?: string }): { observed_at: string; stamped?: string } {
  const stamp = m.obsTime * 1000, sent = Math.min(Date.parse(m.receiptTime ?? '') || Date.now(), Date.now());
  return stamp > sent ? { observed_at: seconds(sent), stamped: seconds(stamp) } : { observed_at: seconds(stamp) };
}
