# USDC holdings of two Ethereum accounts

**Observation point:** Ethereum block 26742969, 2026-12-30 11:58:23 UTC. Balances, Ethereum supply and blocklist states were all read at this block. The price was read 35 seconds later.

## Conclusion

- **0xd8dA…6045 (vitalik.eth):** holds 55.500364 USDC, worth about $55.49. It is not blocklisted, and the exposure is immaterial.
- **0x28C6…1d60 (Binance 14):** holds 52,363.119552 USDC, with a face value of about $52,357.62. **Circle has blocklisted it, so treat the balance as frozen, not liquid.** This wallet was also taken over in the 29 October 2026 Binance theft.
- **Related balance, not included above:** Binance 14 reportedly owns a separate contract wallet holding 2,956,093.654297 USDC. That wallet is also blocklisted.

## Holdings at block 26742969

| | 0xd8dA…6045 | 0x28C6…1d60 |
|---|---|---|
| USDC balance (6 decimals) | 55.500364 | 52,363.119552 |
| Value at $0.999895 | $55.49 | $52,357.62 (face value, frozen) |
| Share of Ethereum USDC supply | 0.000000119% | 0.000112% |
| Share of all-chain circulating supply | about 0.00000008% | about 0.000076% |
| USDC blocklisted | No | **Yes** |
| USDT blocklisted | No | **Yes** |
| USDC contract paused | No | No |
| USDC transfers, prior 24 hours | 1 in, 0 out | 0 in, 0 out |

- **Balances:** Etherscan's token pages showed the same two balances at about 12:00 UTC ([0xd8dA](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045), [0x28C6](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0x28C6c06298d514Db089934071355E5743bf21d60)).
- **Price:** $0.999895 is the middle market price at 11:58:58 UTC. The quotes were Kraken 0.99975, Bitstamp 0.99979, Coinbase 1.00 and Gemini 1.00001. This is a market price, not a NAV.
- **Ethereum supply:** 46,622,769,782.846494 USDC, read from the contract. This is total issued supply on Ethereum, not strictly circulating supply.
- **All-chain circulating supply:** 69,098,326,640 USDC from [CoinGecko](https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=usd-coin), updated 11:59:37 UTC. It is not tied to the block, so those shares are approximate.

## Account 1: 0xd8dA…6045

- **Recent transfer:** it received 0.1 USDC from 0x125714905b8e445a0cf51654a48445fb16d05a97 at block 26736361. The [transaction](https://etherscan.io/tx/0x5dc91fac5b645ab3cc4d945b07b1e7309951f0fc239544858e44975dfe029e3b) was found in the 24-hour scan starting 2026-12-29 11:47:35 UTC.
- **Authority:** [Etherscan](https://etherscan.io/address/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045) shows an EIP-7702 delegation to "Ambire: EIP-7702 Delegator" (0x5A7FC11397E9a8AD41BF10bf13F22B0a63f96f6d). That code can act for the account under its own rules. It is not an extra holding, and I did not audit it.

## Account 2: 0x28C6…1d60

**Transfers**
- There were no USDC transfers in the 24 hours before the block.
- The balance was already 52,363.12 USDC on [29 October at block 26,301,820](https://www.maborak.com/blog/binance-hot-wallet-transfers-eip-7702), so there has been no net change since.
- Small amounts of other tokens still arrive, including [165.91 USDT on 29 December](https://etherscan.io/tokentxns?a=0x28C6c06298d514Db089934071355E5743bf21d60).

**Freeze**
- The blocklist flag was read at the block above.
- A [2 November report](https://achivx.com/blog/binance-hack-tether-circle-freezes/) separately lists a Circle USDC freeze on this address on Ethereum by 00:42 UTC on 30 October. It found no unfreeze as of 1 November.
- I found no Circle statement of the reason or any release terms.

**Compromise**
- On 29 October at 20:20:59 UTC, a malicious EIP-7702 delegation was placed on the wallet. Sweeps [began at 20:24:23 UTC](https://www.hypernative.io/insights/blog/inside-the-largest-crypto-theft-of-all-time-the-6-3b-binance-hot-wallet-drain).
- Binance says it cleared the delegation at [00:10 UTC on 30 October](https://www.binance.com/en/blog/community/3229153443759566763). It also said it had [no evidence that private keys leaked](https://www.binance.com/en/support/announcement/detail/d3306d9dca5243548c813b605e1d1751).
- The Etherscan page text I read showed no current delegation. I did not confirm this with a direct code read.

## Holdings versus authority

| Party | Authority | Effect |
|---|---|---|
| Circle | Can blocklist addresses | Overrides the holder's ability to move USDC. |
| Binance (reported operator) | Signs for 0x28C6 | Cannot move the USDC while the blocklisting stands. |
| 0x28C6 | Reported sole owner of [0xee7a…4055](https://etherscan.io/address/0xee7ae85f2fe2239e27d9c1e23fffe168d63b4055) ("Hot Wallet 34") | Control over a separate balance, **not a holding of 0x28C6**. |

- **Size of the related wallet:** 0xee7a…4055 held 2,956,093.654297 USDC (about $2,955,783) at the same block. It is USDC-blocklisted and had no USDC transfers in the prior 24 hours.
- **Basis for the ownership link:** it comes from Hypernative's 30 October analysis. Etherscan shows "Execute" calls from Binance 14 to that contract up to 30 October. I did not read the current owner on-chain.
- **Beneficial ownership:** an exchange hot wallet may hold customer funds. The chain does not show who ultimately owns them.

## Unavailable or unconfirmed

| Item | What it means for you |
|---|---|
| Official NAV or same-day Circle circulation figure (Circle's page, dated 28 December, returned no numbers) | Market price and CoinGecko supply were used instead. The effect on value is negligible. |
| Second live read of the blocklist flags | They rest on one node read per account. The 0x28C6 USDC flag is also supported by the November report. Re-check before relying on it for a large decision. |
| Transaction and exact time of Circle's freeze on 0x28C6 | The current state is known, but the start time is only bounded. |
| USDC transfers before the 24-hour window | Not fully listed. This is not a complete transfer history. |
| Token approvals granted to third parties | Not checked, so spending authority over account 1 may be incomplete. |

## What to do

- **0xd8dA:** no action is needed on size.
- **0x28C6:** value the USDC at zero for liquidity purposes until Circle lifts the blocklisting. Do not send funds there. Confirm any claim on the balance with Binance and Circle directly.

## Evidence

The block-level data came from Telegraph's Last Mile services (wallet, token supply and price), which read a public Ethereum node (ethereum-rpc.publicnode.com) and the exchanges between 11:58:56 and 12:01:03 UTC. Etherscan and the other web pages were read at about 11:59–12:01 UTC. Telegraph spend was $0.06 of the $0.25 limit. No transaction was signed, sent or simulated.
