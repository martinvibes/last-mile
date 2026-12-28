// Makes data/airports.json from the station list of the US Aviation Weather Center (public domain).
// Usage: node scripts/build-airports.ts <stations.json>, from https://aviationweather.gov/data/cache/stations.cache.json.gz
import { readFileSync, writeFileSync } from 'node:fs';

type Station = { icaoId: string | null; iataId: string | null; site: string; lat: number; lon: number; country: string; siteType: string[] };
const all: Station[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = all
  .filter((s) => /^[A-Z]{4}$/.test(s.icaoId ?? '') && s.siteType?.includes('METAR') && (s.iataId || s.siteType.includes('TAF')))
  .sort((a, b) => a.icaoId!.localeCompare(b.icaoId!))
  .map((s) => [s.icaoId, s.iataId ?? '', s.site, s.country, Number(s.lat.toFixed(3)), Number(s.lon.toFixed(3)), s.siteType.includes('TAF') ? 1 : 0]);
writeFileSync('data/airports.json', `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${rows.length} airports`);
