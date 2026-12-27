import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPlace, kmBetween } from '../src/kit/places.ts';
import { BadInput } from '../src/kit/types.ts';

const near = (q: string, country: string, lat: number, lon: number) => {
  const p = findPlace(q);
  assert.ok(p, `${q} was not found`);
  assert.equal(p.country, country, q);
  assert.ok(kmBetween(p, { lat, lon }) < 40, `${q} is at ${p.lat},${p.lon}`);
};

test('the largest city with that name wins', () => {
  near('London', 'GB', 51.51, -0.13);
  near('Paris', 'FR', 48.85, 2.35);
  near('Lagos', 'NG', 6.45, 3.39);
  near('Tokyo', 'JP', 35.69, 139.69);
  near('karachi', 'PK', 24.86, 67.01);
});

test('naming the country, region or state picks that one', () => {
  near('London, Ontario', 'CA', 42.98, -81.25);
  near('Paris, Texas', 'US', 33.66, -95.56);
  near('Portland, OR', 'US', 45.52, -122.68);
  near('Lagos, Portugal', 'PT', 37.1, -8.67);
  near('Birmingham, UK', 'GB', 52.48, -1.9);
  near('Birmingham, Alabama, USA', 'US', 33.52, -86.8);
  near('London UK', 'GB', 51.51, -0.13);
});

test('accents, other names and extra words are fine', () => {
  near('Sao Paulo', 'BR', -23.55, -46.64);
  near('São Paulo', 'BR', -23.55, -46.64);
  near('Bombay', 'IN', 19.07, 72.88);
  near('New York', 'US', 40.71, -74.01);
  near('NYC', 'US', 40.71, -74.01);
  near('Washington DC', 'US', 38.9, -77.04);
  near('city of Tokyo', 'JP', 35.69, 139.69);
});

test('coordinates are used as given', () => {
  assert.deepEqual(findPlace('6.45,3.39'), { name: '6.45, 3.39', country: '', lat: 6.45, lon: 3.39 });
  assert.deepEqual(findPlace(' -33.87 151.21 '), { name: '-33.87, 151.21', country: '', lat: -33.87, lon: 151.21 });
  assert.throws(() => findPlace('91,0'), BadInput);
  assert.throws(() => findPlace('0,181'), BadInput);
});

test('an unknown place, or a real city in the wrong country, is not guessed', () => {
  assert.equal(findPlace('Qwertyville'), null);
  assert.equal(findPlace('Tokyo, Nigeria'), null);
});

test('a country name means its capital, and the answer says so', () => {
  const want = { Lebanon: 'Beirut', Jamaica: 'Kingston', Mexico: 'Mexico City', Jordan: 'Amman', Georgia: 'Tbilisi', Kuwait: 'Kuwait City', UK: 'London', Scotland: 'Edinburgh' };
  for (const [k, v] of Object.entries(want)) { const p = findPlace(k); assert.match(p?.name ?? 'nothing', new RegExp(`^${v}.*capital`), k); }
  assert.doesNotMatch(findPlace('Singapore')!.name, /capital/);
});

test('a name people use for a big city is not given to a small town', () => {
  const want = { 'St Petersburg': 'RU', Medina: 'SA', Hanover: 'DE', Calcutta: 'IN', Bali: 'ID', Valencia: 'ES', Odessa: 'UA', Victoria: 'CA', Bethlehem: 'PS', LA: 'US', Hawaii: 'US', Pekin: 'CN', Leon: 'MX' };
  for (const [k, v] of Object.entries(want)) assert.equal(findPlace(k)?.country, v, k);
  assert.equal(findPlace('St Petersburg, Florida')?.country, 'US');
  assert.match(findPlace('Medina, Ohio')!.name, /Ohio/);
});

test('provinces, states and repeated names after the comma are understood', () => {
  const want = { 'Vancouver, BC': 'CA', 'Toronto, ON': 'CA', 'London, ON': 'CA', 'Sydney, NSW': 'AU', 'Melbourne, VIC': 'AU', 'Lagos, Lagos State, Nigeria': 'NG', 'Berlin, Berlin, Germany': 'DE', 'Montreal, QC, Canada': 'CA', 'Perth, WA': 'AU', 'Seattle, WA': 'US' };
  for (const [k, v] of Object.entries(want)) assert.equal(findPlace(k)?.country, v, k);
});
