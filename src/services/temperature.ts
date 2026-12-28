import { cached, getJson, getText, stamped } from '../kit/fetch.ts';
import { findAirport } from '../kit/airports.ts';
import { findPlace, kmBetween, type Place } from '../kit/places.ts';
import { SourcesDown, type Service, type Source } from '../kit/types.ts';
import { nowIso } from '../kit/num.ts';

type Point = { time: string; value: number };

/** The value at a moment, on the straight line between the two readings around it. */
export function interpolate(series: Point[], at: Date): number | null {
  const t = at.getTime();
  for (let i = 0; i < series.length; i++) {
    const a = Date.parse(series[i].time);
    if (a === t) return series[i].value;
    const next = series[i + 1];
    if (next && a < t && t < Date.parse(next.time)) return series[i].value + ((next.value - series[i].value) * (t - a)) / (Date.parse(next.time) - a);
  }
  return null;
}

type Report = { station: string; name: string; temperature_c: number; observed_at: string; lat: number; lon: number; raw: string };
const MET = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const AIRPORTS = 'https://aviationweather.gov/api/data/metar';
const one = (x: number) => Math.round(x * 10) / 10;

async function forecastNow(p: Place): Promise<{ value: number; url: string; read_at: string }> {
  // MET Norway asks for at most four decimals.
  const url = `${MET}?lat=${Number(p.lat.toFixed(4))}&lon=${Number(p.lon.toFixed(4))}`;
  const { value: series, read_at } = await stamped(url, 10 * 60_000, async () => {
    const b = await getJson<any>(url);
    return b.properties.timeseries.slice(0, 6).map((s: any): Point => ({ time: s.time, value: s.data.instant.details.air_temperature }));
  });
  const value = interpolate(series, new Date());
  if (value === null || !Number.isFinite(value)) throw new Error('MET Norway has no value for the current hour');
  return { value: one(value), url, read_at };
}

async function airportReports(query: string): Promise<Report[]> {
  const url = `${AIRPORTS}?${query}&format=json`;
  return cached(url, 5 * 60_000, async () => {
    const text = (await getText(url, { timeoutMs: 4000 })).trim(); // empty when there is no report
    const list: any[] = text ? JSON.parse(text) : [];
    return list
      .filter((m) => typeof m.temp === 'number' && Date.now() / 1000 - m.obsTime < 2 * 3600)
      .map((m) => ({ station: m.icaoId, name: m.name ?? m.icaoId, temperature_c: m.temp, observed_at: new Date(m.obsTime * 1000).toISOString().replace('.000', ''), lat: m.lat, lon: m.lon, raw: m.rawOb }));
  });
}

const LIMIT = 'Airport reports are rounded to whole degrees.';
const asSource = (r: Report): Source => ({ name: `Airport report from ${r.station} (aviationweather.gov)`, url: `${AIRPORTS}?ids=${r.station}&format=json`, read_at: nowIso(), note: r.raw });
const reply = (r: Report, where: string, km?: number) => ({
  fields: { temperature_c: r.temperature_c, location: where },
  answer: `It is ${r.temperature_c} °C ${km === undefined ? `at ${r.name} (${r.station})` : `in ${where}, measured at ${r.station}, the nearest airport, ${Math.round(km)} km away`}.`,
  as_of: r.observed_at, sources: [asSource(r)], limits: [LIMIT],
});

export const temperature: Service = {
  id: 'temperature',
  intent: 'WEATHER_CHECK_TEMPERATURE',
  title: 'Last Mile Temperature',
  description: 'Current air temperature in degrees Celsius for a city, airport or coordinates, from the Norwegian Meteorological Institute and checked against the nearest airport report.',
  params: [{ name: 'location', type: 'string', required: true, description: 'City or place name (add the country or state if the name is common), an airport code or name, or latitude,longitude.', aliases: ['city', 'place', 'key', 'query', 'q'] }],
  example: { location: 'London' },
  mapping: { input: { location: { from: 'location' } }, output: { temperature_c: { path: 'temperature_c' } } },
  async run(q) {
    const text = q.location;
    const own = async (code: string) => (await airportReports(`ids=${code}`).catch(() => []))[0];
    const airport = findAirport(text);
    if (airport) { const r = await own(airport.code); if (r) return reply(r, r.name); }
    const p = airport ? { name: `${airport.name} (${airport.code})`, country: airport.country, lat: airport.lat, lon: airport.lon } : findPlace(text);
    if (!p && /^[A-Za-z]{4}$/.test(text)) { // a small airport that is not on our list
      const r = await own(text.toUpperCase());
      if (r) return reply(r, r.name);
    }
    if (!p) return { fields: { location: text }, answer: `No place called "${text}" was found, so no temperature is given. Try adding the country, or use latitude,longitude.`, sources: [{ name: 'GeoNames city list', url: 'https://www.geonames.org', read_at: nowIso() }] };

    const [dLat, dLon] = [0.4, Math.min(5, 0.4 / Math.max(0.05, Math.cos((p.lat * Math.PI) / 180)))];
    const box = [p.lat - dLat, p.lon - dLon, p.lat + dLat, p.lon + dLon].map((x) => x.toFixed(2)).join(',');
    const [now, reports] = await Promise.all([
      forecastNow(p).catch((e: Error) => { console.warn(`source failed: MET Norway: ${e.message}`); return null; }),
      airportReports(`bbox=${box}`).catch((e: Error) => { console.warn(`source failed: airport reports: ${e.message}`); return []; }),
    ]);
    const nearest = reports.map((r) => ({ r, km: kmBetween(p, r) })).filter((x) => x.km <= 40).sort((a, b) => a.km - b.km)[0];
    if (!now) {
      if (!nearest) throw new SourcesDown('The weather sources could not be reached just now. Try again shortly.');
      return reply(nearest.r, p.name, nearest.km);
    }
    const as_of = nowIso();
    const gap = nearest ? Math.abs(nearest.r.temperature_c - now.value) : 0;
    return {
      fields: { temperature_c: now.value, location: p.name, latitude: p.lat, longitude: p.lon },
      answer: `It is ${now.value} °C in ${p.name} right now${nearest ? `; ${nearest.r.station} airport, ${Math.round(nearest.km)} km away, last reported ${nearest.r.temperature_c} °C` : ''}.`,
      as_of,
      sources: [{ name: 'MET Norway', url: now.url, read_at: now.read_at, note: 'CC BY 4.0' }, ...(nearest ? [asSource(nearest.r)] : [])],
      checks: nearest ? { nearest_airport: { station: nearest.r.station, temperature_c: nearest.r.temperature_c, observed_at: nearest.r.observed_at, distance_km: Math.round(nearest.km) } } : undefined,
      limits: ['This is the weather service\'s value for the current minute, not a thermometer reading at the exact spot.', ...(gap > 4 ? [`The nearest airport differs by ${one(gap)} °C.`] : [])],
    };
  },
};
