// Builds data/unemployment.json from the World Bank's own file. Usage: node scripts/build-unemployment.ts [saved-response.json]
import { readFileSync, writeFileSync } from 'node:fs';

const url = 'https://api.worldbank.org/v2/country/all/indicator/SL.UEM.TOTL.ZS?format=json&per_page=20000';
const file = process.argv[2];
const [head, list] = file ? JSON.parse(readFileSync(file, 'utf8')) : await (await fetch(url)).json();
if (head.pages !== 1 || list.length !== head.total) throw new Error(`expected everything on one page, got ${list.length} of ${head.total}`);

const areas: Record<string, { name: string; rates: Record<string, number> }> = {};
for (const x of list) {
  if (!x.countryiso3code) continue;
  const a = (areas[x.countryiso3code] ??= { name: x.country.value, rates: {} });
  if (x.value !== null) a.rates[x.date] = Number(x.value.toFixed(3));
}
writeFileSync('data/unemployment.json', JSON.stringify({ source: url, updated: head.lastupdated, read_at: process.argv[3] ?? new Date().toISOString().slice(0, 10), areas }));
console.log(Object.keys(areas).length, 'areas, updated', head.lastupdated);
