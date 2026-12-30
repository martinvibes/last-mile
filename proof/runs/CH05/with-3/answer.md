Checks are finished, and the report is below.

# USDC holdings of two Ethereum accounts, 30 December 2026

## Conclusion

| | Account A: 0xd8dA…6045 (vitalik.eth) | Account B: 0x28C6…1d60 (Binance 14) |
|---|---|---|
| USDC balance | **55.500364** | **52,363.119552** |
| Market value at $0.999895 | **$55.49** | **$52,357.62**, notional only |
| Circle blocklist | Not listed | **Listed, so frozen** |
| Movable now? | Not blocked by the token contract | **No** |
| Exposure | Immaterial | About $52,000, illiquid while frozen |

**The main finding is Account B.** Circle blocklisted it on 29 October 2026, during the Binance hot-wallet theft, and it was still listed at the observation block. Do not count its balance as available liquidity.

## Observation basis

- **Block:** Ethereum block 26743016, 2026-12-30 12:07:47 UTC. Both balances, both blocklist states, the pause state and Ethereum supply were read at this block.
- **Price:** read 50 seconds later, at 12:08:37 UTC.
- **Token:** USDC, contract 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48, **6 decimals**. The contract was not paused.

## Valuation

- **Market price:** $0.999895, the middle of Kraken $0.99975, Bitstamp $0.99979, Coinbase $1.00 and Gemini $1.00001 [3].
- **Cross-check:** CoinGecko showed $0.99965 at 12:07:50 UTC [4].
- **NAV:** USDC has no published fund-style NAV that I found. Circle says it is "always redeemable 1:1" for US dollars [5]. At $1.00, A is $55.50 and B is $52,363.12.
- **Limit for B:** these prices apply to USDC that can move. I found no sourced discount for frozen USDC, so its realisable value is unavailable.

## Share of supply

| Base | Supply (USDC) | A | B |
|---|---|---|---|
| Ethereum total supply, same block [2] | 46,621,812,638.306972 | 0.000000119% | 0.000112% |
| Circulating, all chains, CoinGecko 12:06:49 UTC [4] | 69,098,326,640.32 | 0.0000000803% | 0.0000758% |

The Ethereum figure is total supply, not circulating supply. The all-chain figure is circulating but was not read at the block, so treat that share as approximate.

## Account A: 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045

- **Balance:** 55.500364 USDC [1]. Etherscan's token page shows the same amount [6].
- **Blocklist:** not listed by Circle.
- **Last 24 hours** (from 29 Dec 11:56:59 UTC): one receipt of 0.1 USDC and no sends [1].
- **Recent history:** the last 10 indexed transfers, back to 21 November, are all receipts and total 16.30824 USDC [7]. The latest five are:

| Time (UTC) | Received (USDC) | From | Transaction |
|---|---|---|---|
| 29 Dec 13:46:11 | 0.10 | 0x1257…5a97 | 0x5dc91fac…9e3b |
| 24 Dec 17:57:35 | 0.01 | 0x7bf9…53f6 | 0x976b33db…b039 |
| 9 Dec 02:47:23 | 5.00 | 0x2fc6…befe | 0x4da9934a…c902 |
| 8 Dec 21:20:59 | 1.00 | 0x4c2c…00b8 | 0x8cb4a7c8…e78d |
| 4 Dec 19:08:47 | 7.199314 | 0xce43…b946 | 0xcbd3dc46…3756 |

- **Authority:** Etherscan shows the account delegated under EIP-7702 to "Ambire: EIP-7702 Delegator" [8]. That lets the account run wallet code. It is not an additional holding.

## Account B: 0x28C6c06298d514Db089934071355E5743bf21d60

- **Balance:** 52,363.119552 USDC [1]. Etherscan's token page shows the same amount and the label "Binance 14" [9].
- **Blocklist:** listed by Circle. It is also on Tether's USDT blocklist [1].
- **Freeze transaction:** "Circle: USDC Blacklister 2" called `blacklist` on this exact address at block 26301812, **29 Oct 2026 23:53:35 UTC**. The call succeeded [10].
- **Last 24 hours:** no USDC received or sent [1]. This fits the freeze, which blocks transfers both in and out.
- **Earlier transfers:** the newest one indexed by Ethplorer is a receipt of 246.611332 USDC on 25 Oct 12:55:47 UTC (0x8b7bdd74…b800) [11]. The index looks too sparse for an exchange hot wallet, so do not treat it as a full history.
- **Background:**
  - The attacker got this wallet to run hostile code through an EIP-7702 delegation on 29 October [12].
  - Etherscan shows the delegation cleared to the null address on 30 Oct 00:10:35 UTC [13].
  - I did not confirm the wallet's delegation state at the observation block.
- **Not this account's holding:** the 823,000,000 frozen USDC in press reports was attributed to a separate collection wallet, 0x5227…2f8c [14].

## Holdings versus authority

| Party | What it can do | Is it a holding? |
|---|---|---|
| Account key holder | Transfer USDC, unless blocklisted or the token is paused | Yes, on-chain control. Beneficial ownership is not proven. |
| Circle's blacklister | Freeze or unfreeze an address [15] | No |
| USDC contract owner | Replace the blacklister [15] | No |
| Approved spenders | Move USDC up to their allowance. Blocked while the holder is blocklisted [16]. | No |

- In the published base token code, freezing does not change a balance or move it to Circle [16]. I did not check the deployed version for later changes.
- "Binance 14" is an explorer label. The balance could relate to Binance, its customers or theft claims, and the chain does not settle which.

## What could not be established

| Gap | What it means |
|---|---|
| Spending allowances for either account | Third-party spending rights over A are unknown. For B they cannot be used while it is frozen. |
| When or whether B will be unfrozen | Assign no recovery date. Circle says it freezes on valid legal process and that courts and law enforcement decide outcomes [17]. |
| Complete transfer history | Only the 24-hour window comes from a direct node read. |
| Second same-block blocklist read | One service made the read. For B, the freeze transaction supports it, but A's clear status rests on that read alone. |
| Other assets and chains | Outside the USDC target and not valued. |

## Decision guidance

- **Account A:** no material USDC exposure, and no freeze.
- **Account B:** record 52,363.119552 USDC as **frozen**, with $0 currently available. Any carrying value above zero needs a recovery judgment.
- **Before any dealing with B:** get written confirmation from Binance or Circle on ownership and release, and recheck the blocklist. USDC sent to B will fail while it is listed.

## Sources

Times are 30 Dec 2026 UTC. Pages marked † were read between about 12:08 and 12:18, and the exact time was not recorded.

1. Last Mile Wallet Balance via Telegraph, Ethereum node read at 12:08:17 (A) and 12:08:32 (B)
2. Last Mile Token Supply via Telegraph, node read at 12:08:34
3. Last Mile Crypto Price via Telegraph, 12:08:37
4. CoinGecko: [price](https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_market_cap=true&include_last_updated_at=true&precision=full), [supply](https://api.coingecko.com/api/v3/coins/usd-coin?localization=false&tickers=false&community_data=false&developer_data=false)
5. [Circle transparency page](https://www.circle.com/transparency), as of 28 Dec 2026 †
6. [Etherscan, USDC held by A](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045) †
7. [Ethplorer, A's transfers](https://api.ethplorer.io/getAddressHistory/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?apiKey=freekey&token=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&limit=10) †
8. [Etherscan, account A](https://etherscan.io/address/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045) †
9. [Etherscan, USDC held by B](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0x28C6c06298d514Db089934071355E5743bf21d60) †
10. [Freeze transaction](https://etherscan.io/tx/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5) †
11. [Ethplorer, B's transfers](https://api.ethplorer.io/getAddressHistory/0x28C6c06298d514Db089934071355E5743bf21d60?apiKey=freekey&token=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&limit=10) †
12. [Panoptic incident timeline](https://panopticprotocol.com/binance-hack-2026.html), updated 29 Dec 2026 22:15 †
13. [Delegation-clearing transaction](https://etherscan.io/tx/0xafbf94c92a8d749988411669fa14d4f8866d9b4420b4ebd299f28e958dac7209) †
14. [Cloudskope analysis](https://www.cloudskope.com/insights/post/binance-hack-2026-eip-7702-hot-wallet-signer-north-korea), 30 Oct 2026, updated 3 Nov †
15. [Circle Blacklistable.sol](https://raw.githubusercontent.com/circlefin/stablecoin-evm/master/contracts/v1/Blacklistable.sol) †
16. [Circle FiatTokenV1.sol](https://raw.githubusercontent.com/circlefin/stablecoin-evm/master/contracts/v1/FiatTokenV1.sol) †
17. [Circle on the Binance incident](https://www.circle.com/blog/the-binance-incident-collective-defense-must-move-at-machine-speed), 5 Nov 2026 †

**Telegraph spend:** $0.04 confirmed. One further question, capped at $0.05, timed out and may still be billed, so the maximum is $0.09 of the $0.25 budget. No transaction was signed, sent or simulated.
