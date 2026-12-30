# Crypto Price

Current price of a crypto asset in US dollars: the middle price across Kraken, Coinbase, Bitstamp and Gemini, with each exchange named and outliers dropped.

An agent can value a payment or a holding in dollars without trusting one exchange: it gets the middle price, each exchange's own price and the time of each.

| | |
| --- | --- |
| Task type | `CRYPTO_PRICE_USD` |
| On Telegraph | `last-mile-crypto-price`, registration [7433](https://eth-sepolia.blockscout.com/tx/0x8bff80232e5077147cd5be510c7c021a77178578cbbdec13bdc7ec75d5b00900), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/crypto-price.yaml> |
| Code | [src/services/crypto-price.ts](../../src/services/crypto-price.ts) |
| Missions | asset-management, personal-agent, exchange |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/crypto-price?symbol=BTC'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-crypto-price",
  "endpoint": "/crypto-price",
  "method": "GET",
  "payload": {
    "symbol": "BTC"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `symbol` | yes | Coin symbol, for example BTC, ETH, SOL, BNB or XRP. Send the symbol only, without a currency pair. |

## A real answer

Asked on 2026-12-30: `{"symbol":"BTC"}`

> BTC is $48,722.878 right now, the middle price across Kraken, Coinbase, Bitstamp, Gemini.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with CoinGecko. Half of the answers came within 0.6 s; the slowest took 0.9 s. Every question and answer is in [the test record](../../evidence/2026-12-30-crypto-price.json).

3 of 3 questions with no valid answer were refused:

- `{"symbol":"NOTACOIN9"}`: "No US dollar price was found for NOTACOIN9 on Kraken, Coinbase, Bitstamp, Gemini, CoinGecko."
- `{}`: "Missing 'symbol': Coin symbol, for example BTC, ETH, SOL, BNB or XRP. Send the symbol only, without a currency pair."
- `{"symbol":"!!!"}`: "Give a coin symbol such as BTC, ETH or SOL."

## What it does not do

- A current price, not a past one, and not an offer to trade.
- A small coin that none of the four exchanges lists comes from CoinGecko alone, and the answer says so.

## Sources and their terms

Public price feeds of Kraken, Coinbase, Bitstamp and Gemini; CoinGecko public API (attribution).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
