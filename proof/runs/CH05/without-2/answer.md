# USDC holdings: 0xd8dA…6045 (vitalik.eth) and 0x28C6…1d60 (Binance 14)

## Summary
- **Account B (Binance 14) holds 52,363.119552 USDC, about $52,344, and it is frozen.** Circle blocklisted the address on 29 Oct 2026, the night of the Binance hack. Treat this balance as having no current liquidity.
- **Account A (vitalik.eth) holds 55.500364 USDC, about $55.48, and it is not blocklisted.** The amount is immaterial.
- **Neither holding is material to USDC supply.** The main risk is Account B's freeze and uncertain key control.

**Observation point:** both balances were read at Ethereum block 26,742,996, at 12:03:51–12:03:55 UTC on 30 Dec 2026. All times below are UTC.

| | A: 0xd8dA…6045 | B: 0x28C6…1d60 |
|---|---|---|
| Label (Etherscan) | vitalik.eth | Binance 14, exchange |
| USDC balance [1] | **55.500364** | **52,363.119552** |
| Raw units (6 decimals) [2] | 55,500,364 | 52,363,119,552 |
| Market value at $0.999642 [3] | **$55.48** | **$52,344.38** |
| Value at $1.00 redemption [4] | $55.50 | $52,363.12 (not realisable while frozen) |
| Share of Ethereum USDC supply [2] | 0.00000012% | 0.000112% |
| Share of all-chain USDC supply [5] | 0.00000008% | 0.000076% |
| Blocklisted [2] | **No** (returned 0) | **Yes** (returned 1) |
| Freely transferable | No token-level block found | **No** |

**How consistent the readings are**
- **Balances:** two routes agree exactly, the block-stamped reads [1] and Routescan's contract reads [2].
- **Other contract reads:** supply, decimals, pause and blocklist were read at "latest", roughly 11:32–12:05. Routescan rejected my requests for a fixed block.
- **Price:** last updated 11:59:17.

**Which supply figure to use**
- The Ethereum contract's total supply was 46,622,769,187.39 USDC. This is the like-for-like denominator.
- Etherscan showed 69,098,326,640 USDC in circulation, which I take to be the all-chain figure. Circle reported $67.9bn as of 28 Dec.
- USDC does not publish a fund-style NAV. Circle's stated 1:1 redemption is the closest equivalent, and it is open only to eligible institutions, not individuals.

## Account A: vitalik.eth

**Recent transfers** [6]. The latest 10 are all small and incoming:

| Time | USDC in | Block |
|---|---|---|
| 29 Dec 13:46:11 | 0.10 | 26,736,361 |
| 24 Dec 17:57:35 | 0.01 | 26,701,866 |
| 9 Dec 02:47:23 | 5.00 | 26,589,741 |
| 8 Dec 21:20:59 | 1.00 | 26,588,117 |
| 4 Dec 19:08:47 | 7.199314 | 26,558,786 |
| 29 Nov, about 11:43 (three transfers) | 0.998926 total | 26,520,684–690 |
| 21 Nov 20:52 and 21:03 (two transfers) | 2.00 total | 26,465,988 and 26,466,044 |

The latest is [0x5dc91fac…](https://etherscan.io/tx/0x5dc91fac5b645ab3cc4d945b07b1e7309951f0fc239544858e44975dfe029e3b). These look like unsolicited deposits, which is my inference.

**Authority over the funds**
- **Delegated code:** the account runs Ambire's EIP-7702 delegator, 0x5A7F…6f6d. This lets that code act for the account under its own rules. It is not a separate holding, and I did not audit the code.
- **Spending approvals:** the log search found two past USDC spenders, 0xc92e…0110 and 0xbd3f…3155. Both allowances now read **zero**.

**Exposure:** about $55, with only the general issuer risk every USDC holder carries.

## Account B: Binance 14

**Freeze evidence**
- Circle's contract emitted a "Blacklisted" event for this address at **23:53:35 on 29 Oct 2026**, block 26,301,812. The transaction is [0xb57c2143…](https://etherscan.io/tx/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5).
- I found no later "UnBlacklisted" event up to block 26,742,841, and the live check still returns blocked.
- [Stablescan](https://stablescan.achivx.com/ethereum/freeze/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5) independently lists the freeze as current. A [second tracker](https://bl.dzen.ws/address/0x28C6c06298d514Db089934071355E5743bf21d60) shows USDC blocks on 13 chains and a USDT block on Ethereum.
- Circle's reason for this specific address is not published. The timing points to the hack.

**Recent transfers** [6]. The latest 10 are all incoming and all predate the freeze:

| Time (2026) | USDC in | Block |
|---|---|---|
| 26 Oct 12:55:47 | 246.611332 | 26,276,997 |
| 23 Oct 15:08:23 | 99.20 | 26,256,123 |
| 13 Oct 10:43:35 | 66.00 | 26,183,047 |
| 12 Oct 12:43:11 | 0.01 | 26,176,468 |
| 1 Oct 06:33:23 | 0.0003 | 26,095,700 |
| 11 Sep 10:18:23 | 1,043.40 | 25,953,513 |
| 10 Sep 10:52:59 | 79.40 | 25,946,513 |
| 3 Sep, 09:42–10:35 (three transfers) | 0.0106 total | 25,895,952–25,896,216 |

The latest is [0x8b7bdd74…](https://etherscan.io/tx/0x8b7bdd74f4105d290b8c18c7ba2b73969ea3f015989140bb4f4e7ee7cc63b800). The absence of later transfers fits the block, which stops both sending and receiving.

**Who has authority**
- **Compromise:** [PublicAML](https://publicaml.org/binance-hack/) (updated 24 Dec) reports that an attacker used a pre-signed EIP-7702 authorization to drain this wallet on 29 Oct. It describes the signing system as compromised.
- **Current state:** the account now has no delegated code, so that delegation is gone. This does not show that the keys are safe. Who controls them today is **unverified**.
- **Spending approvals:** the log search found no USDC approvals from this address.

**Related account, not counted above**
- PublicAML says Binance 14 controlled a separate Circle smart account, [0xEe7a…4055](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0xEe7aE85f2Fe2239E27D9c1E23fFFe168D63b4055), labelled Binance: Hot Wallet 34. It says the attacker used it to send out 823m USDC.
- That account now shows **2,956,093.654297 USDC (about $2.95m)** and is also blocklisted. This is reported authority, not Account B's holding.
- PublicAML describes it as emptied on 29 Oct. I could not reconcile that with today's balance.

**Recovery**
- US authorities filed a forfeiture complaint for about $1.17bn of USDC on 23 Nov. Circle agreed to issue replacement USDC to the US government if forfeiture is ordered ([Bitcoin.com News](https://news.bitcoin.com/stablecoins/us-government-targets-1-17b-circle-offers-reissue-binance-frozen-usdc/)).
- I could not confirm whether this address is covered.

**Exposure:** $52,344 at market price, but currently immobile. Any recovery depends on Circle or the courts.

## Issuer powers over both accounts
- The blocklisting role is held by 0x0a06be16275b95a7d2567fbdae118b36c7da78f9. It can block an address but does not own its tokens.
- The USDC contract was not paused when read.

## What could not be established

| Gap | Effect on your decision |
|---|---|
| Who controls Account B's keys | Do not treat a message or signature from it as proof of Binance's authority |
| Circle's reason, and any unfreeze timetable | No basis for a recovery date or a modelled discount |
| Whether Account B is in the forfeiture complaint | Check the filing, D.D.C. case 1:26-cv-04150, before assuming a recovery route |
| USDC on other chains, off-chain claims, and other tokens | Not assessed, so this is not a full net worth |

## Recommended treatment
- **A:** carry at about $55, unrestricted at token level.
- **B:** record 52,363.119552 USDC as **restricted**, with zero available liquidity. Do not send USDC to it, because the transfer should fail while the block stands. Recheck the blocklist before relying on this.

## Sources
1. LiveCert via Telegraph, block 26,742,996. Receipts: A `0xd7cf49be…d9cf4c8`, B `0xdb29a2f4…9171a0`.
2. USDC contract `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`, read through the Routescan API, about 11:32–12:05.
3. [CoinGecko](https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_last_updated_at=true&precision=full), $0.9996421353, updated 11:59:17. Etherscan showed $0.999618.
4. [Circle](https://www.circle.com/usdc), read 30 Dec.
5. [Etherscan USDC page](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48), read 30 Dec around 12:00.
6. Routescan token-transfer records, read 30 Dec around 12:00. Etherscan's own transfer table did not load.

Telegraph spend was $0.02 of the $0.25 limit. No transaction was signed, sent or simulated.
