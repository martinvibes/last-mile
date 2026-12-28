import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { interpolate, temperature } from '../src/services/temperature.ts';
import { SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const hour = 3_600_000;
const start = () => Math.floor(Date.now() / hour) * hour;
const met = (a: number, b: number) => ({ properties: { meta: { updated_at: '2026-12-27T19:00:00Z' }, timeseries: [a, b].map((t, i) => ({ time: new Date(start() + i * hour).toISOString(), data: { instant: { details: { air_temperature: t } } } })) } });
const metar = (id: string, lat: number, lon: number, temp: number | null, agoMin = 20) => ({ icaoId: id, name: `${id} Airport`, lat, lon, temp, obsTime: Math.floor(Date.now() / 1000) - agoMin * 60, rawOb: `${id} RAW` });

test('interpolate finds the value between two times and refuses to go outside them', () => {
  const s = [{ time: '2026-01-01T10:00:00Z', value: 10 }, { time: '2026-01-01T11:00:00Z', value: 14 }];
  assert.equal(interpolate(s, new Date('2026-01-01T10:15:00Z')), 11);
  assert.equal(interpolate(s, new Date('2026-01-01T10:00:00Z')), 10);
  assert.equal(interpolate(s, new Date('2026-01-01T12:00:00Z')), null);
});

test('a city gets the weather service value, checked against the nearest airport', async (t) => {
  stubFetch(t, { 'met.no': met(10, 10), aviationweather: [metar('EGLL', 51.48, -0.45, 11), metar('EGLC', 51.5, 0.05, 9)] });
  const r = await temperature.run({ location: 'London' });
  assert.equal(r.fields.temperature_c, 10);
  assert.match(r.answer, /10 °C in London/);
  assert.equal((r.checks as any).nearest_airport.station, 'EGLC');
  assert.equal((r.checks as any).nearest_airport.temperature_c, 9);
});

test('old, distant or empty airport reports are ignored', async (t) => {
  stubFetch(t, { 'met.no': met(10, 10), aviationweather: [metar('AAAA', 51.5, -0.1, 3, 200), metar('BBBB', 52.3, -0.1, 3), metar('CCCC', 51.5, -0.1, null)] });
  assert.equal((await temperature.run({ location: 'London' })).checks, undefined);
});

test('falls back to the airport report when the weather service is down', async (t) => {
  stubFetch(t, { 'met.no': 'down', aviationweather: [metar('EGLC', 51.5, 0.05, 9)] });
  const r = await temperature.run({ location: 'London' });
  assert.equal(r.fields.temperature_c, 9);
  assert.match(r.answer, /EGLC/);
});

test('an airport code uses that airport\'s own report', async (t) => {
  const calls = stubFetch(t, { 'ids=OPKC': [metar('OPKC', 24.9, 67.13, 21)], 'met.no': met(20, 20) });
  const r = await temperature.run({ location: 'opkc' });
  assert.equal(r.fields.temperature_c, 21);
  assert.match(r.answer, /OPKC/);
  assert.ok(!calls.some((c) => c.includes('bbox')));
});

test('a four-letter city that is not an airport code still works', async (t) => {
  stubFetch(t, { 'ids=ROME': '', 'met.no': met(12, 12), bbox: [] });
  assert.equal((await temperature.run({ location: 'Rome' })).fields.temperature_c, 12);
});

test('an unknown place is a clear answer with no temperature; both sources down is an outage', async (t) => {
  stubFetch(t, { 'met.no': 'down', aviationweather: 'down' });
  const r = await temperature.run({ location: 'Qwertyville' });
  assert.equal('temperature_c' in r.fields, false);
  assert.match(r.answer, /Qwertyville/);
  await assert.rejects(temperature.run({ location: 'London' }), SourcesDown);
});

test('a city whose name is also an airport code is read as the city', async (t) => {
  stubFetch(t, { 'ids=KOBE': [metar('KOBE', 27.26, -80.85, 21)], 'ids=LIMA': [metar('LIMA', 45.08, 7.6, 3)], 'met.no': met(2.5, 2.5), bbox: [] });
  for (const location of ['Kobe', 'Lima']) assert.equal((await temperature.run({ location })).fields.temperature_c, 2.5, location);
});

test('an airport can be named by its three-letter code or its name', async (t) => {
  const calls = stubFetch(t, { 'ids=KJFK': [metar('KJFK', 40.64, -73.78, 7)], 'ids=EGLL': [metar('EGLL', 51.47, -0.46, 9)], 'met.no': met(20, 20), bbox: [] });
  assert.equal((await temperature.run({ location: 'JFK' })).fields.temperature_c, 7);
  assert.equal((await temperature.run({ location: 'Heathrow Airport' })).fields.temperature_c, 9);
  assert.ok(!calls.some((c) => c.includes('bbox')));
});

test('an airport without a report of its own gets the weather service value for that spot', async (t) => {
  stubFetch(t, { 'ids=KJFK': [], 'met.no': met(20, 20), bbox: [] });
  const r = await temperature.run({ location: 'JFK' });
  assert.equal(r.fields.temperature_c, 20);
  assert.match(r.answer, /John F|Kennedy|JFK|New York/i);
});

test('a report sent before the time stamped on it is never dated in the future', async (t) => {
  stubFetch(t, { 'aviationweather.gov': [{ ...metar('KJFK', 40.64, -73.76, 7, -4), receiptTime: new Date(Date.now() - 20_000).toISOString() }] });
  const r = await temperature.run({ location: 'KJFK' });
  assert.equal(r.fields.temperature_c, 7);
  assert.ok(Date.parse(r.as_of!) <= Date.now(), r.as_of);
});
