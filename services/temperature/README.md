# Temperature

Current air temperature in degrees Celsius for a city, airport or coordinates, from the Norwegian Meteorological Institute and checked against the nearest airport report.

An agent can act on the temperature at a place now, with the nearest airport's own reading beside it as a check.

| | |
| --- | --- |
| Task type | `WEATHER_CHECK_TEMPERATURE` |
| On Telegraph | `last-mile-temperature`, registration [7435](https://eth-sepolia.blockscout.com/tx/0xb8b56cc2524f58a372e3cb8aa4c5de0009972061d194c0c793b91450a12d6bea), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/temperature.yaml> |
| Code | [src/services/temperature.ts](../../src/services/temperature.ts) |
| Missions | resources-and-agriculture, personal-agent |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/temperature?location=London'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-temperature",
  "endpoint": "/temperature",
  "method": "GET",
  "payload": {
    "location": "London"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `location` | yes | City or place name (add the country or state if the name is common), an airport code or name, or latitude,longitude. |

## A real answer

Asked on 2026-12-30: `{"location":"London"}`

> It is 8.6 °C in London, England, United Kingdom right now; EGLC airport, 13 km away, last reported 9 °C.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with Open-Meteo. Half of the answers came within 1.3 s; the slowest took 4.6 s. Every question and answer is in [the test record](../../evidence/2026-12-30-temperature.json).

3 of 3 questions with no valid answer were refused:

- `{"location":"Zzyzxville Nowhere"}`: "No place called "Zzyzxville Nowhere" was found, so no temperature is given. Try adding the country, or use latitude,longitude."
- `{}`: "Missing 'location': City or place name (add the country or state if the name is common), an airport code or name, or latitude,longitude."
- `{"location":"95.0,200.0"}`: "Latitude must be from -90 to 90 and longitude from -180 to 180."

## What it does not do

- A weather service's value for the current minute, not a thermometer at the exact spot.

## Sources and their terms

MET Norway (CC BY 4.0); airport reports from aviationweather.gov (US government data, public domain); GeoNames (CC BY 4.0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
