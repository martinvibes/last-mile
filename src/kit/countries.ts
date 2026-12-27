import data from '../../data/countries.json' with { type: 'json' };
import { norm } from './text.ts';

export type Country = { iso2: string; iso3: string; name: string; capital: string };
const list: Country[] = data.countries.map(([iso2, iso3, name, capital]: string[]) => ({ iso2, iso3, name, capital }));
const by = new Map<string, Country>();
for (const c of list) for (const k of [c.iso2, c.iso3, c.name]) by.set(norm(k), c);
const ALIASES: Record<string, string> = {
  uk: 'GB', 'great britain': 'GB', britain: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', 'united kingdom of great britain and northern ireland': 'GB',
  usa: 'US', america: 'US', 'united states of america': 'US', uae: 'AE', emirates: 'AE', korea: 'KR', 'republic of korea': 'KR', 'korea south': 'KR', 'korea rep': 'KR', 'korea north': 'KP',
  russia: 'RU', 'russian federation': 'RU', czechia: 'CZ', 'czech republic': 'CZ', holland: 'NL', netherlands: 'NL', 'the netherlands': 'NL', turkey: 'TR', turkiye: 'TR', 'ivory coast': 'CI', 'cote divoire': 'CI',
  drc: 'CD', 'dr congo': 'CD', 'democratic republic of congo': 'CD', 'congo dem rep': 'CD', 'congo rep': 'CG', vietnam: 'VN', 'viet nam': 'VN', laos: 'LA', syria: 'SY', iran: 'IR', bolivia: 'BO', venezuela: 'VE',
  tanzania: 'TZ', burma: 'MM', swaziland: 'SZ', macedonia: 'MK', 'cape verde': 'CV', 'cabo verde': 'CV', 'east timor': 'TL', 'slovak republic': 'SK', 'kyrgyz republic': 'KG', 'egypt arab rep': 'EG', 'iran islamic rep': 'IR', 'hong kong sar china': 'HK', 'peoples republic of china': 'CN', prc: 'CN', palestine: 'PS', 'state of palestine': 'PS', 'west bank and gaza': 'PS', macau: 'MO', 'macau sar': 'MO', 'macao sar': 'MO', congo: 'CG', 'congo brazzaville': 'CG', 'congo kinshasa': 'CD', 'hong kong sar': 'HK', 'bosnia': 'BA', 'gambia the': 'GM', 'bahamas the': 'BS', 'yemen rep': 'YE', 'venezuela rb': 'VE',
};
const byCode = new Map(list.map((c) => [c.iso2, c]));
for (const [k, v] of Object.entries(ALIASES)) by.set(k, byCode.get(v)!);

/** Finds a country by name, common short name, or two- or three-letter code. */
export function findCountry(q: string): Country | null {
  const k = norm(q);
  return by.get(k) ?? by.get(k.replace(/^(the|republic of|kingdom of|federal republic of) /, '')) ?? null;
}
export const countryByCode = (iso2: string): Country | undefined => byCode.get(iso2);
