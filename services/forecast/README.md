# Weather Forecast

High, low, sky and precipitation for the next 1 to 240 hours, for a city, airport or coordinates. For airports it adds wind gusts, visibility, thunderstorms and official SIGMET warnings, each with its report time.

An agent can decide whether to send a crew or start field work: for airports the answer adds gusts, visibility, thunderstorms and official warnings, each with its report time.

| | |
| --- | --- |
| Task type | `WEATHER_FORECAST_GENERAL` |
| On Telegraph | `last-mile-forecast`, registration [7444](https://eth-sepolia.blockscout.com/tx/0x96ae824d58cf208ba5d7129043ccdad88f9048a6bd60fdcc3c45a95cfa4c80e8), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/forecast.yaml> |
| Code | [src/services/forecast.ts](../../src/services/forecast.ts) |
| Missions | resources-and-agriculture, personal-agent |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/forecast?location=London&window_hours=24'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-forecast",
  "endpoint": "/forecast",
  "method": "GET",
  "payload": {
    "location": "London",
    "window_hours": "24"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `location` | yes | City or place (add the country or state if the name is common), airport code or name, or latitude,longitude. |
| `window_hours` | no | How many hours ahead, 1 to 240. 24 if left out. |

## A real answer

Asked on 2026-12-30: `{"location":"London"}`

> Forecast for London, England, United Kingdom, next 24 hours: high 8.6 °C, low 3.1 °C, fair, no measurable precipitation, wind up to 19 km/h.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with Open-Meteo hourly forecast. Half of the answers came within 0.6 s; the slowest took 4.1 s. Every question and answer is in [the test record](../../evidence/2026-12-30-forecast.json).

3 of 3 questions with no valid answer were refused:

- `{"location":"Zzyzxqwv"}`: "No place called "Zzyzxqwv" was found, so no forecast is given. Try adding the country, or use latitude,longitude."
- `{"location":"London","window_hours":"500"}`: "`window_hours` must be a whole number from 1 to 240, or something like 3 days."
- `{"location":"95.0,10.0"}`: "Latitude must be from -90 to 90 and longitude from -180 to 180."

## What it does not do

- One forecast model (MET Norway) for most places. No chance of rain is given where the source has none.
- A briefing aid. It does not replace the official briefing a pilot must take.

## Sources and their terms

MET Norway (CC BY 4.0); aviationweather.gov and api.weather.gov (US government data, public domain); GeoNames (CC BY 4.0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
