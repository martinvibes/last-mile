# USDC holdings: 0xd8dA…6045 (vitalik.eth) and 0x28C6…1d60 (Binance 14)

**Main finding: Account B's 52,363.12 USDC is frozen.** Circle blocklisted the address on 29 Oct 2026, and it was still blocklisted when read today. Account A is not blocklisted, but holds only 55.50 USDC.

| | A: 0xd8dA…6045 | B: 0x28C6…1d60 |
|---|---|---|
| Public label (Etherscan) | vitalik.eth | Binance 14 |
| USDC balance | **55.500364** | **52,363.119552** |
| Raw units (6 decimals) | 55500364 | 52363119552 |
| Value at market price of $0.999612 | $55.48 | $52,342.83 (nominal) |
| Value at $1.00 | $55.50 | $52,363.12 (nominal) |
| Share of Ethereum USDC supply | 0.000000119% | 0.000112% |
| Share of all-chain USDC supply | 0.00000008% | 0.000076% |
| Blocklisted? | **No** | **Yes** |
| Can the holder move it now? | Nothing in the USDC contract prevents it | **No** |

## Observation time
All times are UTC on 30 Dec 2026 unless stated. The core readings span about two minutes, not one single block, because the data source rejected block-specific queries.

| Reading | Block | Time |
|---|---|---|
| Ethereum supply | 26,742,933 | 11:51:11 |
| B's balance | 26,742,943 | 11:53:17 |
| Both blocklist flags, pause flag, B's balance again | about 26,742,944 | about 11:53 |
| A's balance | 26,742,945 | 11:53:42 |

Each balance matched across two sources, and neither transfer list showed a movement during the window.

## Price and supply
- **Market price:** $0.9996125 (CoinGecko, 11:49:33).
- **Cross-check:** Chainlink's on-chain feed gave $0.99983, last updated at 02:16:23. That values A at $55.49 and B at $52,354.22.
- **NAV:** USDC has no published fund-style NAV. Circle says it is "always redeemable 1:1" for US dollars. Its page is dated 28 Dec 2026, but the reserve figures did not load, so I did not verify the backing.
- **Ethereum supply:** 46,631,148,693.318346 USDC, from the contract's total supply. This includes frozen tokens.
- **All-chain supply:** about 69,102,923,826 USDC (Ethplorer, 11:49:02).

## Account A: 0xd8dA…6045
**Exposure:** immaterial, at about $55.

**Recent incoming transfers:** the latest 10 are all incoming and total 16.31 USDC. The five most recent are:

| Date | USDC |
|---|---|
| 29 Dec 13:46 | 0.10 |
| 24 Dec 17:57 | 0.01 |
| 9 Dec 02:47 | 5.00 |
| 8 Dec 21:20 | 1.00 |
| 4 Dec 19:08 | 7.199314 |

**Recent outgoing transfers:** the last one above zero was 120,133.877066 USDC on [12 May 2026](https://etherscan.io/tx/0xcdca6219c1c3f2e34b9c0a20347a6338219663aa9acd7adb1426fdabda0267d7). Before that came 70,000 on 1 Apr and 2,973 on 11 Feb. Today's balance is what remains after much larger flows.

**Spoofing risk:** the history also shows zero-value "outgoing" transfers to addresses resembling the real recipients. This fits address poisoning (my inference), so do not copy addresses from this history.

**Authority:** the account has an active EIP-7702 delegation to contract `0x5a7fc11397e9a8ad41bf10bf13f22b0a63f96f6d`, which Etherscan identifies as Ambire's. That code can run as the account, under its own permission rules. I did not review the contract or establish whether anyone else has signing rights.

## Account B: 0x28C6…1d60
**Exposure:** $52,363 nominal, with no current liquidity. I give no discounted value because I found no basis for release odds or timing.

**Freeze evidence:**
- The USDC contract returned "true" for this address on two separate reads. The same check returned "false" for A.
- The [blocklisting transaction](https://etherscan.io/tx/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5) succeeded in block 26,301,812 on 29 Oct 2026 at 23:53:35. It was sent by `0x0A06…78F9`, labelled "Circle: USDC Blacklister 2", which the contract confirms is the current blocklister.
- An [independent freeze tracker](https://stablescan.achivx.com/ethereum/freeze/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5) shows the same event and no later release (data as of 00:29).
- That tracker also lists USDT and USD1 freezes on this address, plus freezes on other networks. I did not verify those.

**Recent transfers:** none since the freeze. The most recent are all incoming:

| Date | USDC |
|---|---|
| 26 Oct 12:55 | 246.611332 |
| 23 Oct 15:08 | 99.20 |
| 13 Oct 10:43 | 66.00 |
| 12 Oct 12:43 | 0.01 |
| 1 Oct 06:33 | 0.0003 |

The latest 100 transfers, going back to 6 Nov 2025, include no outgoing ones.

**Authority:** this is an ordinary key-controlled address with no contract code. The label points to Binance as operator, but does not show who owns the funds; they could be customer assets. This balance says nothing about Binance's total USDC.

## Holding versus control
- **Circle's powers:** the [USDC design document](https://raw.githubusercontent.com/circlefin/stablecoin-evm/master/doc/tokendesign.md) says a blocklisted address cannot send or receive. It describes no way to seize a holder's balance, so B still holds its tokens but cannot use them.
- **Wider controls:** Circle-side roles can also pause all transfers and upgrade the contract. USDC was not paused when read.

## What I could not establish
- **Reason for B's freeze:** I found no public explanation. **Get one from Circle or Binance before relying on this balance.**
- **Spending approvals:** the approval-log queries failed, so third parties may have permission to spend from either account. This matters more for A, since B is frozen.
- **Beneficial ownership:** public labels are not legal proof for either account.
- **Other assets:** this report covers only USDC on Ethereum.

## Conflicting evidence
A paid Telegraph answer said B was **not** blocklisted. I rejected it because its block numbers were inconsistent and far too old, and the contract and event log contradict it. GoPlus also showed no risk flags for B, but that is not a check of USDC's blocklist.

## Decision summary
- **A:** transferable as far as the USDC contract is concerned, but immaterial. Check approvals and the delegation before sending funds there.
- **B:** treat as **frozen, not as available cash**. Do not send USDC to it, as the transfer should fail.

**Sources:** [Routescan](https://api.routescan.io) (contract reads, transfers and logs), LiveCert via Telegraph (balances), [Ethplorer](https://api.ethplorer.io) (transfers, supply and B's balance), [CoinGecko](https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_market_cap=true&include_last_updated_at=true&precision=full), [Circle](https://www.circle.com/transparency), and Etherscan for [A](https://etherscan.io/address/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045) and [B](https://etherscan.io/address/0x28C6c06298d514Db089934071355E5743bf21d60).

Telegraph spend was $0.05 of the $0.25 budget. No transactions were signed, sent or simulated.
