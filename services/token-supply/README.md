# Token Supply

Current total supply of a token in whole units, read from its contract at a stated block. Accepts a symbol or contract address, with its chain. Coins without a contract come from CoinGecko.

An agent can read how many units of a token exist now, from the contract itself at a stated block, and see how that differs from the count over all chains.

| | |
| --- | --- |
| Task type | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` |
| On Telegraph | `last-mile-token-supply`, registration [7441](https://eth-sepolia.blockscout.com/tx/0xe3e12f0f29fd406679aa350bf20153f732d31751d7a6d8bcfcb145c57aad7566), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/token-supply.yaml> |
| Code | [src/services/supply.ts](../../src/services/supply.ts) |
| Missions | exchange, stablecoin, web3-defi |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/token-supply?token=USDC+on+Ethereum'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-token-supply",
  "endpoint": "/token-supply",
  "method": "GET",
  "payload": {
    "token": "USDC on Ethereum"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `token` | yes | Token symbol or contract address, with its chain if known: "USDC on Ethereum", or "0x… on Base". |
| `chain` | no | Chain name, if it is not already part of token. |
| `block` | no | A recent block number to read at. Leave out for the latest. |

## A real answer

Asked on 2026-12-30: `{"token":"USDC on Ethereum"}`

> The total supply of USDC is 46,621,812,638.306972 USDC on Ethereum, read from its contract at block 26743016 (2026-12-30T12:07:47Z). Counting every chain it is issued on, CoinGecko reports 69,099,708,682.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with other public nodes at the same block (Tenderly, BNB Chain, PublicNode, Tatum); CoinPaprika for coins without a contract, or CoinGecko when the service used CoinPaprika. Half of the answers came within 0.5 s; the slowest took 0.9 s. Every question and answer is in [the test record](../../evidence/2026-12-30-token-supply.json).

3 of 3 questions with no valid answer were refused:

- `{"token":"NOTATOKEN99 on Ethereum"}`: "No token called "NOTATOKEN99" is known on Ethereum, so no supply is given. Send its contract address and chain."
- `{"token":"0x000000000000000000000000000000000000dEaD on Ethereum"}`: "0x000000000000000000000000000000000000dEaD is not a token contract on Ethereum, so no supply is given."
- `{}`: "Missing 'token': Token symbol or contract address, with its chain if known: "USDC on Ethereum", or "0x… on Base"."

## What it does not do

- One chain for each question. Locked and bridged tokens are counted.
- Coins without a contract come from CoinGecko or CoinPaprika, and the answer names which.

## Sources and their terms

Public blockchain nodes (PublicNode, dRPC and others); CoinGecko public API (attribution); CoinPaprika public API.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
