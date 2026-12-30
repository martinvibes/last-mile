# Wallet Balance

Balance of a wallet in the native coin or one token, read from the blockchain at a stated block. Covers Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Sepolia, Solana, Solana devnet and Bitcoin.

An agent can see whether a wallet can cover a payment before it is prepared, at a stated block, on eleven networks.

| | |
| --- | --- |
| Task type | `WALLET_BALANCE_CHECK_GENERAL` |
| On Telegraph | `last-mile-wallet`, registration [7439](https://eth-sepolia.blockscout.com/tx/0x429ae4e1b60c2584f19c8048f74f47e1e67c4612fb9410af38a21a9cbc8bf03d), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/wallet.yaml> |
| Code | [src/services/wallet.ts](../../src/services/wallet.ts) |
| Missions | web3-defi, stablecoin |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/wallet?address=vitalik.eth&chain=ethereum&token=USDC'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-wallet",
  "endpoint": "/wallet",
  "method": "GET",
  "payload": {
    "address": "vitalik.eth",
    "chain": "ethereum",
    "token": "USDC"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `address` | yes | Wallet address, or an ENS name such as vitalik.eth. |
| `chain` | yes | Chain name, such as ethereum, base, arbitrum, polygon, bsc, solana or bitcoin. |
| `token` | no | Token symbol or contract address. Leave out for the chain's own coin. |
| `block` | no | A recent block number to read at. Leave out for the latest. |
| `transfers` | no | Send yes to also list recent transfers of the token. |

## A real answer

Asked on 2026-12-30: `{"address":"vitalik.eth","chain":"ethereum"}`

> 0xd8da6bf26964af9d7eed9e03e53415d37aa96045 holds 5.994025197623098208 ETH on Ethereum at block 26743015 (2026-12-30T12:07:35Z).

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with other public nodes at the same block (Tenderly, BNB Chain, PublicNode), Jupiter for Solana, and blockchain.info. Half of the answers came within 0.4 s; the slowest took 1.3 s. Every question and answer is in [the test record](../../evidence/2026-12-30-wallet.json).

3 of 3 questions with no valid answer were refused:

- `{"address":"vitalik.eth","chain":"ethereum","token":"NOTATOKEN99"}`: "No token called "NOTATOKEN99" is known on Ethereum, so no balance is given. Send the token's contract address instead."
- `{"address":"0x123","chain":"ethereum"}`: ""0x123" is not a valid Ethereum address. It should be 0x and 40 characters."
- `{"address":"vitalik.eth","chain":"moonchain"}`: "The chain "moonchain" is not supported, so no balance is given. Supported: Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain, Avalanche C-Chain, Ethereum Sepolia, Solana, Solana devnet, Bitcoin."

## What it does not do

- One coin or token for each question.
- A balance does not show who controls the wallet, and tokens can still be frozen by their issuer.

## Sources and their terms

Public blockchain nodes (PublicNode, dRPC and others); ENS; CoinGecko public API (attribution).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
