# Unemployment Rate

Unemployment rate by country and year, as a percentage of the labour force, from the World Bank (indicator SL.UEM.TOTL.ZS, ILO modelled estimate).

An agent can compare labour markets with one consistent yearly series for most countries of the world.

| | |
| --- | --- |
| Task type | `MACRO_ECONOMIC_INDICATOR_GENERAL` |
| On Telegraph | `last-mile-unemployment`, registration [7438](https://eth-sepolia.blockscout.com/tx/0x7f0323dc9f0ffe6d545df967535c541b80fcd1da81cd812ef9b4087797ec7e02), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/unemployment.yaml> |
| Code | [src/services/unemployment.ts](../../src/services/unemployment.ts) |
| Missions | institutional-markets, commodities, asset-management, business-commerce |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/unemployment?indicator=unemployment+rate&country=Nigeria&year=2024'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-unemployment",
  "endpoint": "/unemployment",
  "method": "GET",
  "payload": {
    "indicator": "unemployment rate",
    "country": "Nigeria",
    "year": "2024"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `indicator` | no | Only "unemployment rate" is covered. |
| `country` | yes | Country name or two- or three-letter code. World and regional totals also work. |
| `year` | no | Year, such as 2020. Leave out for the latest. |

## A real answer

Asked on 2026-12-30: `{"indicator":"unemployment rate","country":"Nigeria","year":"2023"}`

> The unemployment rate in Nigeria in 2023 was 3.074% of the labour force (World Bank series SL.UEM.TOTL.ZS, an ILO modelled estimate).

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with World Bank's live service. Half of the answers came within 0.3 s; the slowest took 1.7 s. Every question and answer is in [the test record](../../evidence/2026-12-30-unemployment.json).

3 of 3 questions with no valid answer were refused:

- `{"indicator":"inflation","country":"Nigeria"}`: ""inflation" is not covered. This service gives only the total unemployment rate (World Bank SL.UEM.TOTL.ZS)."
- `{"indicator":"unemployment rate","country":"Nigeria","year":"1965"}`: "The World Bank has no unemployment rate for Nigeria in 1965, so none is given. Nearest with a figure: 1991 (3.831%)."
- `{"indicator":"unemployment rate","country":"Narnia"}`: "No country called "Narnia" was found, so no rate is given. Send a country name or code."

## What it does not do

- This indicator only. A request for inflation or GDP is refused by name.
- Yearly figures. National offices may publish different ones because they count differently.

## Sources and their terms

World Bank (CC BY 4.0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
