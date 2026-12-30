# Ethereum Validator Check

Reads an Ethereum validator's effective balance in gwei, balance, status and slashing record from the beacon chain at a stated slot, and measures how much of the possible attestation reward it earned in the last few epochs.

An agent can check a staking provider's claim: balance, status, any slashing and the share of possible rewards earned, read from the beacon chain at a stated slot.

| | |
| --- | --- |
| Task type | `VALIDATOR_PERFORMANCE_VERIFY_GENERAL` |
| On Telegraph | `last-mile-validator`, registration [7838](https://eth-sepolia.blockscout.com/tx/0xcd6ad88b3f618915c07d96be68aa94024deb331c27a6b230c5c7ffe492da9a8b), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/validator.yaml> |
| Code | [src/services/validator.ts](../../src/services/validator.ts) |
| Missions | asset-management, mining-and-power |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/validator?validator_index=206'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-validator",
  "endpoint": "/validator",
  "method": "GET",
  "payload": {
    "validator_index": "206"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `validator_index` | yes | Ethereum mainnet validator index, such as 206. |

## A real answer

Asked on 2026-12-30: `{"validator_index":"206"}`

> The effective balance of Ethereum validator 206 is 315,000,000,000 gwei (315 ETH) at slot 15983592. It has been active since 2020-12-01 (status active_ongoing). It has never been slashed. In the last 2 finished epochs it earned 100% of the possible attestation reward.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with QuickNode's public beacon node. Half of the answers came within 0.6 s; the slowest took 2.6 s. Every question and answer is in [the test record](../../evidence/2026-12-30-validator.json).

3 of 3 questions with no valid answer were refused:

- `{"validator_index":"999999999"}`: "There is no validator with index 999999999 on Ethereum mainnet at slot 15983592, so it has no effective balance."
- `{"validator_index":"abc"}`: ""abc" is not a validator index. Send a whole number, such as 206."
- `{"validator_index":"-5"}`: ""-5" is not a validator index. Send a whole number, such as 206."

## What it does not do

- Performance covers about the last 20 minutes. Uptime over weeks needs an indexer, which this service does not use.
- Validator numbers only, not public keys.

## Sources and their terms

Public Ethereum beacon nodes (PublicNode, ChainSafe Lodestar).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
