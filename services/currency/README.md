# Currency

Converts an amount between about 160 currencies. Uses the European Central Bank reference rate, or the latest published daily rate for currencies it does not cover, and shows the live market rate beside it for major currencies.

An agent can put an invoice, a budget or a stablecoin payment into another currency with the central bank rate and the live market side by side.

| | |
| --- | --- |
| Task type | `CURRENCY_EXCHANGE_CONVERT` |
| On Telegraph | `last-mile-currency`, registration [7434](https://eth-sepolia.blockscout.com/tx/0xf2ea08cd2c6cc35003f6bb2a37c79f29ef2e7e8708c4f5b0b64901b0c3582bf3), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/currency.yaml> |
| Code | [src/services/currency.ts](../../src/services/currency.ts) |
| Missions | business-commerce, stablecoin |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/currency?from_currency=USD&to_currency=EUR&amount=100'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-currency",
  "endpoint": "/currency",
  "method": "GET",
  "payload": {
    "from_currency": "USD",
    "to_currency": "EUR",
    "amount": "100"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `from_currency` | yes | Currency to convert from, as a three-letter code such as USD. |
| `to_currency` | yes | Currency to convert into, as a three-letter code such as EUR. |
| `amount` | no | Amount to convert, in the source currency. 0 or more. Defaults to 1. |

## A real answer

Asked on 2026-12-30: `{"from_currency":"USD","to_currency":"EUR","amount":"100"}`

> 100 USD is 93.791 EUR at the European Central Bank reference rate for 2026-12-29, 1 USD = 0.93791 EUR. The live market is at 94.3018 EUR for the same amount.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with fawazahmed0 currency-api (daily rates). Half of the answers came within 0.4 s; the slowest took 1.1 s. Every question and answer is in [the test record](../../evidence/2026-12-30-currency.json).

3 of 3 questions with no valid answer were refused:

- `{"from_currency":"USD","to_currency":"ZZZ","amount":"5"}`: "'ZZZ' is not a currency we recognise. Use a three-letter code such as USD, EUR or NGN."
- `{"from_currency":"USD","to_currency":"EUR","amount":"-5"}`: "'-5' is not an amount we can convert. Use a number from 0 to 1,000,000,000,000,000."
- `{"from_currency":"USD"}`: "Missing 'to_currency': Currency to convert into, as a three-letter code such as EUR."

## What it does not do

- Current rates only. A past date is not used, and the answer says so.
- The reference rate is published once each working day. Banks and card companies add their own margin.

## Sources and their terms

European Central Bank reference rates through Frankfurter; Exchange Rate API open access (attribution, no redistribution of the data set); Kraken public price feed.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
