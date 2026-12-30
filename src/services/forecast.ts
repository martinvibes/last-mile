import { findAirport, type Airport, reportTime } from '../kit/airports.ts';
import { cached, getJson, getText, stamped } from '../kit/fetch.ts';
import { nowIso } from '../kit/num.ts';
import { findPlace, kmBetween, type Place } from '../kit/places.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';

const HOUR = 3600_000;
const MET = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const AVIATION = 'https://aviationweather.gov/api/data';
const iso = (ms: number) => new Date(ms).toISOString().replace('.000', '');
const one = (x: number) => Math.round(x * 10) / 10;

// ---- Words for the sky ----
export function sky(symbol: string): string {
  const s = symbol.replace(/_.*$/, '');
  const plain: Record<string, string> = { clearsky: 'clear sky', partlycloudy: 'partly cloudy' };
  if (plain[s]) return plain[s];
  const m = /^(light|heavy)?s?(rain|sleet|snow)(showers)?(andthunder)?$/.exec(s);
  return m ? [m[1], m[2], m[3], m[4] && 'and thunder'].filter(Boolean).join(' ') : s;
}
/** How much a kind of weather matters to someone reading one line. */
const weight = (s: string): number => (/thunder/.test(s) ? 10 : 0) + (/snow|sleet/.test(s) ? 3 : 0) + (/rain|snow|sleet/.test(s) ? 2 : 0) + (/heavy/.test(s) ? 3 : /light/.test(s) ? -1 : 0) + (s === 'fog' ? 1 : 0);

// ---- The general forecast ----
type Step = { at: number; hours: number; temp: number; wind?: number; gust?: number; high?: number; low?: number; rain?: number; chance?: number; symbol?: string };
async function metNorway(p: { lat: number; lon: number }) {
  const url = `${MET}?lat=${Number(p.lat.toFixed(4))}&lon=${Number(p.lon.toFixed(4))}`;
  const { value, read_at } = await stamped(url, 20 * 60_000, async () => {
    const b = await getJson<any>(url);
    const steps: Step[] = b.properties.timeseries.map((s: any) => {
      const d = s.data, i = d.instant.details, next = d.next_1_hours ?? d.next_6_hours, long = d.next_1_hours ? undefined : d.next_6_hours?.details;
      return { at: Date.parse(s.time), hours: d.next_1_hours ? 1 : d.next_6_hours ? 6 : 0, temp: i.air_temperature, wind: i.wind_speed, gust: i.wind_speed_of_gust, high: long?.air_temperature_max, low: long?.air_temperature_min, rain: next?.details?.precipitation_amount, chance: next?.details?.probability_of_precipitation, symbol: next?.summary?.symbol_code };
    });
    return { steps, issued: b.properties.meta.updated_at as string };
  });
  return { ...value, url, read_at };
}

/** Highest hourly chance of rain from the US National Weather Service, in percent. */
async function usChance(p: { lat: number; lon: number }, from: number, to: number) {
  const at = `https://api.weather.gov/points/${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  const { value, read_at } = await stamped(at, 30 * 60_000, async () => {
    const url = (await getJson<any>(at)).properties.forecastHourly as string;
    if (!url.startsWith('https://api.weather.gov/')) throw new Error('unexpected address');
    return { url, periods: (await getJson<any>(url)).properties.periods as any[] };
  });
  const list = value.periods.filter((x) => Date.parse(x.startTime) >= from - HOUR && Date.parse(x.startTime) < to).map((x) => x.probabilityOfPrecipitation?.value).filter((v) => typeof v === 'number');
  return list.length ? { pct: Math.max(...list), url: value.url, read_at } : null;
}

// ---- What pilots get ----
const KM = 1.609344;
/** Visibility comes in miles; "6+" and "10+" mean that or more. */
const visibility = (v: unknown): number | undefined => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? (String(v).includes('+') ? 10 : Math.min(10, one(n * KM))) : undefined; };
type Point = { lat: number; lon: number };
export function inside(p: Point, area: Point[]): boolean {
  // Follow the border step by step, so an area across the date line stays in one piece.
  const xs: number[] = [];
  for (const v of area) { const before = xs.at(-1) ?? v.lon; xs.push(before + ((((v.lon - before + 540) % 360) + 360) % 360) - 180); }
  return [-360, 0, 360].some((turn) => {
    let hit = false;
    for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
      const [a, b] = [area[i], area[j]];
      if (a.lat > p.lat !== b.lat > p.lat && p.lon + turn < ((xs[j] - xs[i]) * (p.lat - a.lat)) / (b.lat - a.lat) + xs[i]) hit = !hit;
    }
    return hit;
  });
}
const HAZARDS: Record<string, string> = { TS: 'thunderstorms', CONVECTIVE: 'thunderstorms', TURB: 'turbulence', ICE: 'icing', ICING: 'icing', VA: 'volcanic ash', MTW: 'mountain waves', TC: 'tropical cyclone', IFR: 'low visibility', ASH: 'volcanic ash', DS: 'dust storm', SS: 'sandstorm' };
type Warning = { hazard: string; valid_from: string; valid_to: string; text: string };

const list = (what: string, minutes: number) => stamped(`${AVIATION}/${what}`, minutes * 60_000, async () => { const t = (await getText(`${AVIATION}/${what}`)).trim(); return (t ? JSON.parse(t) : []) as any[]; });
/** What a report itself expects for the two hours after it. The feed gives this part as raw text only; remarks (RMK) are something else. */
function trendIn(raw: string) {
  const text = raw.split(/\sRMK\b/)[0].match(/\s((?:TEMPO|BECMG)\s.+)$/)?.[1].replace(/=$/, '').trim();
  if (!text) return;
  const winds = [...text.matchAll(/\b(?:\d{3}|VRB)P?(\d{2,3})(?:GP?(\d{2,3}))?(KT|MPS)\b/g)], kt = (n: string, unit: string) => Math.round(Number(n) * (unit === 'MPS' ? 1.94384 : 1));
  const wind = winds.map((w) => kt(w[1], w[3])), gust = winds.filter((w) => w[2]).map((w) => kt(w[2], w[3]));
  const seen = [...text.matchAll(/(?<=\s)(\d{4})(?=\s|$)/g)].map((v) => (v[1] === '9999' ? 10 : Number(v[1]) / 1000));
  return { ...(wind.length ? { max_wind_kt: Math.max(...wind) } : {}), ...(gust.length ? { max_gust_kt: Math.max(...gust) } : {}), ...(seen.length ? { lowest_visibility_km: Math.min(...seen) } : {}), ...(/\s[+-]?(?:VC)?TS/.test(text) ? { thunderstorm: true } : {}), text };
}
const stormNow = (weather = '') => (/VCTS/.test(weather) ? ', and a thunderstorm was reported near the airport' : /\+\w*TS/.test(weather) ? ', and a heavy thunderstorm was reported at the airport' : /TS/.test(weather) ? ', and a thunderstorm was reported at the airport' : '');

async function airportWeather(a: Airport, from: number, to: number) {
  const quiet = <T>(p: Promise<T>) => p.catch((e: Error) => { console.warn(`source failed: aviationweather.gov: ${e.message}`); return null; });
  const [metar, taf, world, usa] = await Promise.all([quiet(list(`metar?ids=${a.code}&format=json`, 3)), quiet(list(`taf?ids=${a.code}&format=json`, 10)), quiet(list('isigmet?format=json', 5)), quiet(list('airsigmet?format=json', 5))]);
  const m = metar?.value[0], t = taf?.value[0];
  const now = m && Date.now() / 1000 - m.obsTime < 3 * 3600 ? { ...reportTime(m), wind_kt: m.wspd ?? undefined, wind_from_deg: typeof m.wdir === 'number' ? m.wdir : undefined, gust_kt: m.wgst ?? undefined, visibility_km: visibility(m.visib), temperature_c: m.temp ?? undefined, weather: m.wxString ?? undefined, trend: trendIn(m.rawOb ?? ''), text: m.rawOb } : undefined;
  let ahead;
  if (t) {
    const parts = (t.fcsts as any[]).filter((f) => f.timeFrom * 1000 < to && f.timeTo * 1000 > from);
    const top = (k: string) => { const v = parts.map((f) => f[k]).filter((x) => typeof x === 'number'); return v.length ? Math.max(...v) : undefined; };
    const seen = parts.map((f) => visibility(f.visib)).filter((x): x is number => x !== undefined);
    const storms = parts.filter((f) => /TS/.test(f.wxString ?? '') || (f.clouds ?? []).some((c: any) => c.type === 'CB'));
    ahead = {
      issued_at: iso(Date.parse(t.issueTime)), valid_to: iso(t.validTimeTo * 1000), max_wind_kt: top('wspd'), max_gust_kt: top('wgst'), lowest_visibility_km: seen.length ? Math.min(...seen) : undefined,
      thunderstorms: storms.map((f) => ({ from: iso(f.timeFrom * 1000), to: iso(f.timeTo * 1000), ...(f.probability ? { probability_pct: f.probability } : {}), type: /TS/.test(f.wxString ?? '') ? 'thunderstorm' : 'storm cloud (CB)' })), text: t.rawTAF,
    };
  }
  const known = world && (a.country !== 'US' || usa);
  const covers = (w: any) => { const areas: Point[][] = Array.isArray(w.coords?.[0]) ? w.coords : [w.coords ?? []]; return w.validTimeFrom * 1000 < to && w.validTimeTo * 1000 > Date.now() && areas.some((x) => inside(a, x)); };
  const warnings: Warning[] | undefined = known ? [...(usa?.value ?? []).filter((w) => w.airSigmetType === 'SIGMET'), ...world.value].filter(covers).map((w) => ({ hazard: HAZARDS[w.hazard] ?? String(w.hazard).toLowerCase(), valid_from: iso(w.validTimeFrom * 1000), valid_to: iso(w.validTimeTo * 1000), text: w.rawSigmet ?? w.rawAirSigmet })) : undefined;
  const sources: Source[] = [
    ...(now ? [{ name: `Airport report for ${a.code} (aviationweather.gov)`, url: `${AVIATION}/metar?ids=${a.code}&format=json`, read_at: metar!.read_at, note: `observed ${now.observed_at}` }] : []),
    ...(ahead ? [{ name: `Airport forecast (TAF) for ${a.code}`, url: `${AVIATION}/taf?ids=${a.code}&format=json`, read_at: taf!.read_at, note: `issued ${ahead.issued_at}` }] : []),
    ...(warnings ? [{ name: 'SIGMET warnings (aviationweather.gov)', url: `${AVIATION}/isigmet?format=json`, read_at: world!.read_at }] : []),
  ];
  const say: string[] = [];
  if (now) say.push(`At ${a.code} at ${now.observed_at}${now.stamped ? ` (report stamped ${now.stamped}, sent early)` : ''} the wind was ${now.wind_kt ?? 'not reported'}${now.wind_kt === undefined ? '' : ' kt'}${now.gust_kt ? `, gusting to ${now.gust_kt} kt` : ' with no gusts reported'}${now.visibility_km === undefined ? '' : `, visibility ${now.visibility_km === 10 ? '10 km or more' : `${now.visibility_km} km`}`}${stormNow(now.weather)}.`);
  const next = now?.trend, expects = next && [next.max_wind_kt === undefined ? '' : `wind of ${next.max_wind_kt} kt${next.max_gust_kt ? ` gusting to ${next.max_gust_kt} kt` : ''}`, next.lowest_visibility_km === undefined ? '' : `visibility ${next.lowest_visibility_km === 10 ? '10 km or more' : `${next.lowest_visibility_km} km`}`, next.thunderstorm ? 'a thunderstorm' : ''].filter(Boolean);
  if (expects?.length) say.push(`The report's own outlook for the next two hours adds ${expects.join(', ')}.`);
  if (ahead) say.push(`The airport forecast to ${ahead.valid_to < iso(to) ? ahead.valid_to : iso(to)} has ${ahead.max_gust_kt ? `gusts up to ${ahead.max_gust_kt} kt` : `wind up to ${ahead.max_wind_kt ?? '?'} kt and no gusts`}${ahead.lowest_visibility_km === undefined ? '' : `, visibility ${ahead.lowest_visibility_km === 10 ? 'of 10 km or more' : `down to ${ahead.lowest_visibility_km} km`}`}, and ${ahead.thunderstorms.length ? `a possible ${ahead.thunderstorms[0].type} from ${ahead.thunderstorms[0].from} to ${ahead.thunderstorms[0].to}` : 'no thunderstorms'}.`);
  if (warnings) say.push(warnings.length ? `${warnings.length} SIGMET ${warnings.length > 1 ? 'warnings cover' : 'warning covers'} the airport: ${[...new Set(warnings.map((w) => w.hazard))].join(', ')}, valid to ${warnings[0].valid_to}.` : 'No SIGMET warning covers the airport.');
  const limits = [...(!now ? ['No airport report from the last 3 hours could be read.'] : []), ...(!ahead ? ['No airport forecast (TAF) could be read.'] : ahead.valid_to < iso(to) ? [`The airport forecast ends at ${ahead.valid_to}.`] : []), ...(!warnings ? ['SIGMET warnings could not be read, so none being listed does not mean there are none.'] : [])];
  return { fields: { code: a.code, name: a.name, ...(now ? { now } : {}), ...(ahead ? { forecast: ahead } : {}), ...(warnings ? { sigmet_warnings: warnings } : {}) }, say: say.join(' '), sources, limits };
}

export const forecast: Service = {
  id: 'forecast',
  intent: 'WEATHER_FORECAST_GENERAL',
  title: 'Last Mile Weather Forecast',
  description: 'High, low, sky and precipitation for the next 1 to 240 hours, for a city, airport or coordinates. For airports it adds wind gusts, visibility, thunderstorms and official SIGMET warnings, each with its report time.',
  params: [
    { name: 'location', type: 'string', required: true, description: 'City or place (add the country or state if the name is common), airport code or name, or latitude,longitude.', aliases: ['city', 'place', 'airport', 'query', 'q'] },
    { name: 'window_hours', type: 'integer', required: false, description: 'How many hours ahead, 1 to 240. 24 if left out.', aliases: ['hours', 'window', 'horizon_hours'] },
  ],
  example: { location: 'London', window_hours: '24' },
  mapping: {
    input: { location: { from: 'location' }, window_hours: { from: 'window_hours', how: 'Whole hours from now. Leave out when the question names no period.' } },
    output: Object.fromEntries(['location', 'when', 'temp_max_c', 'temp_min_c', 'precipitation_probability_pct', 'condition'].map((f) => [f, { path: f }])),
  },
  async run(q) {
    const span = /^(?:the\s+)?(?:next\s+|over\s+)?(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|d|days?|w|weeks?)?$/i.exec(q.window_hours?.trim() ?? '24');
    const hours = span ? Number(span[1]) * (/^d/i.test(span[2] ?? '') ? 24 : /^w/i.test(span[2] ?? '') ? 168 : 1) : NaN;
    if (!Number.isInteger(hours) || hours < 1 || hours > 240) throw new BadInput('`window_hours` must be a whole number from 1 to 240, or something like 3 days.');
    const airport = findAirport(q.location);
    const place: Place | null = airport ? { name: `${airport.name} (${airport.code})`, country: airport.country, lat: airport.lat, lon: airport.lon } : findPlace(q.location);
    if (!place) return { fields: { location: q.location }, answer: `No place called "${q.location}" was found, so no forecast is given. Try adding the country, or use latitude,longitude.`, sources: [{ name: 'GeoNames city list', url: 'https://www.geonames.org', read_at: nowIso() }] };

    const from = Math.floor(Date.now() / HOUR) * HOUR, wanted = from + hours * HOUR;
    const [met, us, pilots] = await Promise.all([
      metNorway(place).catch((e: Error) => { console.warn(`source failed: MET Norway: ${e.message}`); throw new SourcesDown('MET Norway could not be reached just now. Try again shortly.'); }),
      place.country === 'US' ? usChance(place, from, wanted).catch((e: Error) => { console.warn(`source failed: api.weather.gov: ${e.message}`); return null; }) : null,
      airport ? airportWeather(airport, from, wanted) : null,
    ]);
    const last = met.steps.at(-1)!;
    const to = Math.min(wanted, last.at + last.hours * HOUR);
    const steps = met.steps.filter((s) => s.at >= from && s.at <= to);
    const spans = steps.filter((s) => s.hours && s.at < to);
    const whole = spans.filter((s) => s.at + s.hours * HOUR <= to);
    const numbers = (l: (number | undefined)[]) => l.filter((x): x is number => typeof x === 'number');
    const temps = numbers([...steps.map((s) => s.temp), ...whole.flatMap((s) => [s.high, s.low])]);
    if (!temps.length) throw new SourcesDown('MET Norway sent no values for this period. Try again shortly.');
    const [high, low] = [one(Math.max(...temps)), one(Math.min(...temps))];
    const rain = one(numbers(spans.map((s) => s.rain)).reduce((a, b) => a + b, 0));
    const chances = numbers(spans.map((s) => s.chance));
    const chance = chances.length ? Math.round(Math.max(...chances)) : us ? us.pct : undefined;
    const wind = numbers(steps.map((s) => s.wind)), gust = numbers(steps.map((s) => s.gust));

    const count = new Map<string, number>();
    for (const s of spans) if (s.symbol) count.set(sky(s.symbol), (count.get(sky(s.symbol)) ?? 0) + s.hours);
    const kinds = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const worst = [...kinds].sort((a, b) => weight(b) - weight(a))[0];
    const condition = kinds.length ? (worst !== kinds[0] && weight(worst) > weight(kinds[0]) ? `${kinds[0]}, with ${worst} at times` : kinds[0]) : undefined;
    const kmh = (ms: number) => Math.round(ms * 3.6);
    return {
      fields: {
        location: place.name, when: `${iso(from)} to ${iso(to)}`, window_hours: hours, temp_max_c: high, temp_min_c: low,
        ...(chance === undefined ? {} : { precipitation_probability_pct: chance }), precipitation_mm: rain, ...(condition ? { condition } : {}),
        ...(wind.length ? { max_wind_kmh: kmh(Math.max(...wind)) } : {}), ...(gust.length ? { max_gust_kmh: kmh(Math.max(...gust)) } : {}),
        latitude: place.lat, longitude: place.lon, ...(pilots ? { airport: pilots.fields } : {}),
      },
      answer: `Forecast for ${place.name}, ${to < wanted ? `up to ${iso(to)}` : `next ${hours} hour${hours > 1 ? 's' : ''}`}: high ${high} °C, low ${low} °C${condition ? `, ${condition}` : ''}, ${rain ? `${rain} mm of precipitation` : 'no measurable precipitation'}${chance === undefined ? '' : ` (highest chance ${chance}%)`}${wind.length ? `, wind up to ${kmh(Math.max(...wind))} km/h` : ''}.${pilots?.say ? ` ${pilots.say}` : ''}`,
      as_of: met.issued,
      sources: [{ name: 'MET Norway', url: met.url, read_at: met.read_at, note: `issued ${met.issued}, CC BY 4.0` }, ...(us && !chances.length ? [{ name: 'US National Weather Service', url: us.url, read_at: us.read_at }] : []), ...(pilots?.sources ?? [])],
      limits: [
        ...(chance === undefined ? ['MET Norway gives an amount but no chance of rain for this place, so no percentage is given.'] : ['The chance of precipitation is the highest for any single period, not for the whole window.']),
        ...(to < wanted ? [`The forecast ends at ${iso(to)}, before the ${hours} hours asked for.`] : []), ...(pilots?.limits ?? []),
      ],
    };
  },
};
