import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { findAirport } from '../src/kit/airports.ts';
import { forecast, inside, sky } from '../src/services/forecast.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const hour = (h: number) => new Date(Math.floor(Date.now() / 3600_000) * 3600_000 + h * 3600_000);
const iso = (d: Date) => d.toISOString().replace('.000', '');
const sec = (h: number) => hour(h).getTime() / 1000;
/** Hourly for two days, then every six hours, as MET Norway sends it. Temperature is the hour number modulo 24. */
const met = (o: { rain?: number; pop?: number; symbol?: string } = {}) => ({
  properties: { meta: { updated_at: iso(hour(-1)) }, timeseries: [...Array.from({ length: 49 }, (_, h) => h), ...Array.from({ length: 30 }, (_, i) => 54 + i * 6)].map((h) => ({
    time: iso(hour(h)),
    data: {
      instant: { details: { air_temperature: h % 24, wind_speed: 5 } },
      [h < 48 ? 'next_1_hours' : 'next_6_hours']: { summary: { symbol_code: o.symbol ?? 'cloudy' }, details: { precipitation_amount: o.rain ?? 0, ...(o.pop === undefined ? {} : { probability_of_precipitation: o.pop }), ...(h < 48 ? {} : { air_temperature_max: 30, air_temperature_min: -5 }) } },
    },
  })) },
});
const none = { 'aviationweather.gov': '[]' };

test('the high and low cover the next 24 hours unless told otherwise', async (t) => {
  stubFetch(t, { 'api.met.no': met(), ...none });
  const r = await forecast.run({ location: 'Berlin' });
  assert.equal(r.fields.temp_max_c, 23);
  assert.equal(r.fields.temp_min_c, 0);
  assert.equal(r.fields.window_hours, 24);
  assert.match(r.fields.when as string, /^\d{4}-\d\d-\d\dT.*Z to \d{4}/);
  assert.match(r.fields.location as string, /Berlin/);
  assert.match(r.answer, /23 °C/);
});

test('a longer window uses the six-hour highs and lows', async (t) => {
  stubFetch(t, { 'api.met.no': met(), ...none });
  const short = await forecast.run({ location: 'Berlin', window_hours: '6' });
  assert.ok((short.fields.temp_max_c as number) <= 7);
  const long = await forecast.run({ location: 'Berlin', window_hours: '96' });
  assert.equal(long.fields.temp_max_c, 30);
  assert.equal(long.fields.temp_min_c, -5);
});

test('a window outside 1 to 240 hours or not a number is refused', async () => {
  for (const window_hours of ['0', '241', 'soon', '-5']) await assert.rejects(forecast.run({ location: 'Berlin', window_hours }), BadInput, window_hours);
});

test('a chance of rain is given only where the source gives one, and never made up from the amount', async (t) => {
  stubFetch(t, { 'api.met.no': met({ rain: 0.5, pop: 62.4 }), ...none });
  assert.equal((await forecast.run({ location: 'Oslo' })).fields.precipitation_probability_pct, 62);
  forgetAll();
  t.mock.restoreAll();
  stubFetch(t, { 'api.met.no': met({ rain: 0.5 }), ...none });
  const r = await forecast.run({ location: 'Lagos' });
  assert.ok(!('precipitation_probability_pct' in r.fields));
  assert.equal(r.fields.precipitation_mm, 12);
  assert.match(r.limits!.join(' '), /chance of rain/i);
});

test('in the United States the chance of rain comes from the National Weather Service', async (t) => {
  stubFetch(t, { 'api.met.no': met(), ...none, '/points/': { properties: { forecastHourly: 'https://api.weather.gov/gridpoints/OKX/33,35/forecast/hourly' } }, '/gridpoints/': { properties: { periods: [{ startTime: iso(hour(3)), probabilityOfPrecipitation: { value: 40 } }, { startTime: iso(hour(30)), probabilityOfPrecipitation: { value: 90 } }] } } });
  const r = await forecast.run({ location: 'New York' });
  assert.equal(r.fields.precipitation_probability_pct, 40);
  assert.ok(r.sources.some((s) => /National Weather Service/.test(s.name)));
});

test('weather symbols become words', () => {
  assert.equal(sky('clearsky_night'), 'clear sky');
  assert.equal(sky('lightrainshowersandthunder_day'), 'light rain showers and thunder');
  assert.equal(sky('heavysnow'), 'heavy snow');
  assert.equal(sky('partlycloudy_day'), 'partly cloudy');
});

test('airports are found by code or name, and cities are not mistaken for airports', () => {
  assert.equal(findAirport('KJFK')?.code, 'KJFK');
  assert.equal(findAirport('JFK')?.code, 'KJFK');
  assert.equal(findAirport('LHR')?.code, 'EGLL');
  assert.equal(findAirport('London Heathrow')?.code, 'EGLL');
  assert.equal(findAirport('Heathrow Airport')?.code, 'EGLL');
  assert.equal(findAirport('Lagos airport')?.code, 'DNMM');
  assert.equal(findAirport('Frankfurt airport')?.code, 'EDDF');
  for (const city of ['Berlin', 'London', 'Lima', 'Kobe', 'Paris', 'Oslo', 'Nice']) assert.equal(findAirport(city), null, city);
});

test('three capitals are an airport code, and a park or a state is never an airport', () => {
  const want = { MAN: 'EGCC', ATH: 'LGAV', SAN: 'KSAN', WAW: 'EPWA', CAN: 'ZGGG', DAR: 'HTDA', LGW: 'EGKK' };
  for (const [k, v] of Object.entries(want)) assert.equal(findAirport(k)?.code, v, k);
  for (const k of ['Yosemite', 'Texas', 'Arizona', 'Florida', 'USA', 'UAE', 'Grand Canyon']) assert.equal(findAirport(k), null, k);
  for (const [k, v] of Object.entries({ Heathrow: 'EGLL', Gatwick: 'EGKK', Schiphol: 'EHAM', 'Yosemite airport': 'KFAT', 'New York (JFK)': 'KJFK', Changi: 'WSSS', LaGuardia: 'KLGA' })) assert.equal(findAirport(k)?.code, v, k);
});

test('a window can be given in days or weeks', async (t) => {
  stubFetch(t, { 'met.no': met() });
  for (const [text, hours] of Object.entries({ '3 days': 72, '2 day': 48, '1 week': 168, 'next 48 hours': 48, '12 h': 12, '24.0': 24 })) assert.equal((await forecast.run({ location: 'Lagos', window_hours: text })).fields.window_hours, hours, text);
  await assert.rejects(forecast.run({ location: 'Lagos', window_hours: '3 weeks' }), BadInput);
});

test('an airport adds its report, gusts, visibility and storms, with the official times', async (t) => {
  const square = [{ lat: 40, lon: -75 }, { lat: 42, lon: -75 }, { lat: 42, lon: -72 }, { lat: 40, lon: -72 }];
  stubFetch(t, {
    'api.met.no': met(), 'api.weather.gov': 500,
    '/metar': [{ icaoId: 'KJFK', obsTime: sec(0), temp: 7.2, wdir: 40, wspd: 15, wgst: 27, visib: '10+', rawOb: 'METAR KJFK' }],
    '/taf': [{ icaoId: 'KJFK', issueTime: iso(hour(-2)), validTimeFrom: sec(-1), validTimeTo: sec(29), rawTAF: 'TAF KJFK', fcsts: [{ timeFrom: sec(0), timeTo: sec(6), wspd: 18, wgst: 35, visib: '6+', wxString: null, clouds: [] }, { timeFrom: sec(6), timeTo: sec(9), fcstChange: 'TEMPO', wspd: null, wgst: null, visib: 1.5, wxString: '+TSRA', clouds: [{ cover: 'BKN', base: 2000, type: 'CB' }] }, { timeFrom: sec(26), timeTo: sec(29), wspd: 20, wgst: 60, visib: 0.25, wxString: 'FG', clouds: [] }] }],
    '/airsigmet': [{ airSigmetType: 'SIGMET', hazard: 'CONVECTIVE', validTimeFrom: sec(-1), validTimeTo: sec(1), rawAirSigmet: 'CONVECTIVE SIGMET 5E', coords: square }, { airSigmetType: 'SIGMET', hazard: 'TURB', validTimeFrom: sec(-9), validTimeTo: sec(-5), rawAirSigmet: 'OLD', coords: square }],
    '/isigmet': [{ hazard: 'TS', validTimeFrom: sec(-1), validTimeTo: sec(1), rawSigmet: 'FAR AWAY', firName: 'X', coords: [{ lat: 0, lon: 0 }, { lat: 1, lon: 0 }, { lat: 1, lon: 1 }] }],
  });
  const r = await forecast.run({ location: 'KJFK' });
  const a = r.fields.airport as any;
  assert.equal(a.code, 'KJFK');
  assert.equal(a.now.gust_kt, 27);
  assert.equal(a.now.observed_at, iso(hour(0)));
  assert.equal(a.forecast.max_gust_kt, 35);
  assert.equal(a.forecast.lowest_visibility_km, 2.4);
  assert.equal(a.forecast.thunderstorms.length, 1);
  assert.deepEqual(a.sigmet_warnings.map((w: any) => w.text), ['CONVECTIVE SIGMET 5E']);
  assert.match(r.answer, /35 kt/);
  assert.match(r.answer, /thunderstorm/i);
});

test('warnings that could not be read are not reported as no warnings', async (t) => {
  stubFetch(t, { 'api.met.no': met(), 'api.weather.gov': 500, '/metar': '[]', '/taf': '', sigmet: 500 });
  const r = await forecast.run({ location: 'KJFK' });
  assert.ok(!('sigmet_warnings' in (r.fields.airport as any)));
  assert.doesNotMatch(r.answer, /no (storm|SIGMET) warning/i);
  assert.match(r.limits!.join(' '), /warnings could not be read/i);
});

test('a point is inside a warning area, also across the date line', () => {
  const box = (w: number, e: number) => [{ lat: 0, lon: w }, { lat: 10, lon: w }, { lat: 10, lon: e }, { lat: 0, lon: e }];
  assert.equal(inside({ lat: 5, lon: 5 }, box(0, 10)), true);
  assert.equal(inside({ lat: 5, lon: 15 }, box(0, 10)), false);
  assert.equal(inside({ lat: 5, lon: 179 }, box(175, -175)), true);
  assert.equal(inside({ lat: 5, lon: 0 }, box(175, -175)), false);
});

test('an unknown place gets no numbers, and a dead source is not an answer', async (t) => {
  stubFetch(t, { 'api.met.no': 'down', ...none });
  const r = await forecast.run({ location: 'Zzyzxqwv' });
  assert.ok(!('temp_max_c' in r.fields));
  await assert.rejects(forecast.run({ location: 'Berlin' }), SourcesDown);
});

test('an airport report sent a few minutes before the time stamped on it is given as current', async (t) => {
  const stamp = Math.ceil(Date.now() / 1000) + 240, sent = new Date(Date.now() - 20_000).toISOString();
  stubFetch(t, { 'api.met.no': met(), 'api.weather.gov': 500, '/metar': [{ icaoId: 'OPKC', receiptTime: sent, obsTime: stamp, temp: 23, wdir: 90, wspd: 14, visib: 4.35, rawOb: 'METAR OPKC' }], '/taf': '', sigmet: '' });
  const r = await forecast.run({ location: 'OPKC' }), now = (r.fields.airport as any).now;
  assert.equal(now.observed_at, sent.replace(/\.\d+Z$/, 'Z'));
  assert.equal(now.stamped, iso(new Date(stamp * 1000)));
  assert.match(r.answer, new RegExp(`At OPKC at ${now.observed_at} \\(report stamped ${now.stamped}, sent early\\) the wind was 14 kt`));
});

const reported = (rawOb: string, more: object = {}) => ({ 'api.met.no': met(), 'api.weather.gov': 500, '/metar': [{ icaoId: 'OPKC', obsTime: sec(0), temp: 22, wdir: 50, wspd: 15, visib: 2.5, rawOb, ...more }], '/taf': '', sigmet: '[]' });
test('the short-term trend at the end of an airport report is told too', async (t) => {
  stubFetch(t, reported('METAR OPKC 301130Z 05015KT 4000 HZ NSC 22/M09 Q1020 TEMPO 05027G38KT 1500 TSRA BKN030CB'));
  const r = await forecast.run({ location: 'OPKC', window_hours: '6' });
  assert.deepEqual((r.fields.airport as any).now.trend, { max_wind_kt: 27, max_gust_kt: 38, lowest_visibility_km: 1.5, thunderstorm: true, text: 'TEMPO 05027G38KT 1500 TSRA BKN030CB' });
  assert.match(r.answer, /for the next two hours adds wind of 27 kt gusting to 38 kt, visibility 1\.5 km, a thunderstorm\./);
});

test('a report without a trend, or with one that expects no change, adds nothing', async (t) => {
  for (const raw of ['METAR OPKC 301130Z 05015KT 4000 HZ NSC 22/M09 Q1020 NOSIG', 'METAR KJFK 301151Z 05015KT 10SM CLR 07/M01 A3012 RMK AO2 TEMPO 05040KT']) {
    stubFetch(t, reported(raw)); forgetAll();
    const r = await forecast.run({ location: 'OPKC', window_hours: '6' });
    assert.equal((r.fields.airport as any).now.trend, undefined);
    assert.doesNotMatch(r.answer, /next two hours/);
  }
});

test('a thunderstorm seen at the airport now is told', async (t) => {
  stubFetch(t, reported('METAR OPKC 301130Z 05015KT 4000 +TSRA BKN030CB 22/20 Q1010', { wxString: '+TSRA' }));
  assert.match((await forecast.run({ location: 'OPKC', window_hours: '6' })).answer, /and a heavy thunderstorm was reported at the airport/);
  forgetAll(); stubFetch(t, reported('METAR OPKC 301130Z 05015KT 4000 VCTS BKN030CB 22/20 Q1010', { wxString: 'VCTS' }));
  assert.match((await forecast.run({ location: 'OPKC', window_hours: '6' })).answer, /and a thunderstorm was reported near the airport/);
});
