// Builds data/places.json and data/countries.json from GeoNames (CC BY 4.0).
// Usage: node scripts/build-places.ts <folder with cities15000.txt, admin1CodesASCII.txt, countryInfo.txt>
import { readFileSync, writeFileSync } from 'node:fs';
import { norm } from '../src/kit/text.ts';

const dir = process.argv[2];
if (!dir) throw new Error('Give the folder that holds the GeoNames files.');
const rows = (f: string) => readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));

const countries = rows('countryInfo.txt').map((c) => [c[0], c[1], c[4], c[5]]);
const regions = Object.fromEntries(rows('admin1CodesASCII.txt').map((a) => [a[0], a[2]]));
const places = rows('cities15000.txt').map((c) => {
  const [name, ascii, alt, lat, lon, cc, a1, pop] = [c[1], c[2], c[3], c[4], c[5], c[8], c[10], Number(c[14])];
  const main = new Set([norm(name), norm(ascii)]);
  const others = pop < 100_000 ? [] : [...new Set(alt.split(',').filter((a) => /^[\x20-\x7e\u00c0-\u024f]{3,40}$/.test(a)).map(norm))].filter((a) => a.length > 2 && !main.has(a));
  return [name, [...main].join('|'), others.join('|'), cc, a1, Number(Number(lat).toFixed(4)), Number(Number(lon).toFixed(4)), pop];
}).sort((a, b) => (b[7] as number) - (a[7] as number));

const built = new Date().toISOString().slice(0, 10);
writeFileSync('data/places.json', JSON.stringify({ source: 'GeoNames cities15000, CC BY 4.0', built, regions, places }));
writeFileSync('data/countries.json', JSON.stringify({ source: 'GeoNames countryInfo, CC BY 4.0', built, countries }));
console.log(places.length, 'places,', countries.length, 'countries');
