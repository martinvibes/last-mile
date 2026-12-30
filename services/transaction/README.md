# Transaction Lookup

Status, block, sender, recipient, amount and token transfers of a blockchain transaction. Covers Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Sepolia, Solana and Solana devnet.

An agent can check what a payment really did: whether it succeeded, who paid whom, how much, and which tokens moved.

| | |
| --- | --- |
| Task type | `ONCHAIN_TX_LOOKUP_GENERAL` |
| On Telegraph | `last-mile-transaction`, registration [7440](https://eth-sepolia.blockscout.com/tx/0x62f84bb402995b379e3850b32385a6b38b763c4fefa2f87b61d5fb3cdee98e5b), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/transaction.yaml> |
| Code | [src/services/transaction.ts](../../src/services/transaction.ts) |
| Missions | web3-defi, stablecoin |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/transaction?tx_hash=0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060&chain=ethereum'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-transaction",
  "endpoint": "/transaction",
  "method": "GET",
  "payload": {
    "tx_hash": "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060",
    "chain": "ethereum"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `tx_hash` | yes | Transaction hash (0x and 64 characters) or Solana signature. On Solana, an address also works and gives its latest transaction. |
| `chain` | yes | Chain name, such as ethereum, base, arbitrum, polygon, bsc or solana. |

## A real answer

Asked on 2026-12-30: `{"tx_hash":"0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060","chain":"ethereum"}`

> Transaction 0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060 on Ethereum is confirmed in block 46147, from 0xa1e4380a3b1f749673e270229993ee55f35663b4 to 0x5df9b87991262f6ba471f09758cde1c0fc1de734, with a value of 0.000000000000031337 ETH. It was mined at 2015-08-07T03:30:33Z and cost 1.05 ETH in fees.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with other public nodes (Tenderly, BNB Chain, PublicNode). Half of the answers came within 0.5 s; the slowest took 2.0 s. Every question and answer is in [the test record](../../evidence/2026-12-30-transaction.json).

3 of 3 questions with no valid answer were refused:

- `{"tx_hash":"0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef","chain":"ethereum"}`: "No transaction 0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef was found on Ethereum. It was not found on the other supported chains either."
- `{"tx_hash":"0x1234","chain":"ethereum"}`: ""0x1234" is not a transaction hash. It should be 0x and 64 characters."
- `{"tx_hash":"0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060","chain":"base"}`: "No transaction 0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060 was found on Base. It does exist on Ethereum."

## What it does not do

- The hash must be looked up on the right chain. When it is not found there, the answer says so and claims nothing else.

## Sources and their terms

Public blockchain nodes (PublicNode, dRPC and others).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
