# USDC holdings assessment: two Ethereum mainnet accounts

**Observed 30 December 2026. Balances read at block 26,743,033, about 12:11 UTC.**

## Conclusion
- **0x28C6…1d60 ("Binance 14") holds 52,363.119552 USDC, worth about $52,345, but Circle has it blocklisted.** Treat this as frozen, with no spendable value while the block stands. Circle blocklisted it on 29 October 2026, the day Binance's hot wallets were hacked.
- **0xd8dA…6045 (vitalik.eth) holds 55.500364 USDC, worth about $55.48.** It is not blocklisted, and the amount is immaterial.
- Neither balance is material against USDC supply.

## Holdings

| | 0xd8dA…6045 | 0x28C6…1d60 |
|---|---|---|
| Label (Etherscan) | vitalik.eth | Binance 14 |
| Raw balance | 55500364 | 52363119552 |
| Balance (6 decimals) | **55.500364 USDC** | **52,363.119552 USDC** |
| Market value at $0.99965042 | **$55.48** | **$52,344.81** (nominal, frozen) |
| Share of Ethereum supply (46,622,769,187 USDC) | 0.00000012% | 0.000112% |
| Share of all-chain circulation (about 69.117bn) | 0.00000008% | 0.000076% |
| Blocklisted? | **No** (0) | **Yes** (1) |

- **Balances:** [Telegraph's LiveCert service](https://ethereum-rpc.publicnode.com/) read both at the same block, at 12:11:22 and 12:11:25 UTC. My own contract calls through [Routescan](https://routescan.io) and [Ethplorer's index](https://api.ethplorer.io) (12:09:02 UTC) gave the same amounts.
- **Price:** [CoinGecko](https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_market_cap=true&include_last_updated_at=true&precision=full), updated 12:07:50 UTC. Etherscan showed $0.999618.
- **NAV:** I found no published NAV. [Circle](https://circle.com/transparency) states that USDC is redeemable 1:1 for US dollars. That is a par claim, and it does not make frozen tokens redeemable.
- **Supply:** the Ethereum figure is the contract's total supply, the closest match to these balances. It may include tokens that are not circulating. The all-chain figure is from Ethplorer (12:04:02 UTC).

## Account 1: 0xd8dA…6045

**Recent transfers.** The latest are all small and incoming:

| Time (UTC) | Amount (USDC) | Transaction |
|---|---|---|
| 29 Dec 13:46:11 | 0.10 | 0x5dc91fac… |
| 24 Dec 17:57:35 | 0.01 | 0x976b33db… |
| 9 Dec 02:47:23 | 5.00 | 0x4da9934a… |
| 8 Dec 21:20:59 | 1.00 | 0x8cb4a7c8… |
| 4 Dec 19:08:47 | 7.199314 | 0xcbd3dc46… |

The last 25 transfers go back to 12 May 2026. The only two outgoing ones were for zero USDC, to lookalike addresses. That pattern suggests address-poisoning spam, not spending by the owner.

**Freeze state.** The blocklist check returned 0 twice, and Routescan shows no past blocklisting event.

**Authority.** The account has an active EIP-7702 delegation to 0x5a7fc11397e9a8ad41bf10bf13f22b0a63f96f6d, which [Etherscan](https://etherscan.io/address/0xd8da6bf26964af9d7eed9e03e53415d37aa96045) labels as Ambire's delegator. That contract's code can run on the account's behalf. This is authority over the account, not an extra holding.

## Account 2: 0x28C6…1d60

**Freeze evidence**
- The blocklist check returned 1.
- [Transaction 0xb57c2143…84f5](https://etherscan.io/tx/0xb57c2143508019ac592a9dadb988b39003589f6f54c1924d4163f60520a784f5) succeeded on 29 October 2026 at 23:53:35 UTC, in block 26,301,812.
- It called `blacklist` on this exact address. The sender was 0x0A06…78F9, labelled "Circle: USDC Blacklister 2", which is also the contract's current blacklister.
- Routescan shows no later unblocking event.

**Recent transfers.** The latest are all incoming, and all before the freeze:

| Time (UTC) | Amount (USDC) | Transaction |
|---|---|---|
| 26 Oct 12:55:47 | 246.611332 | 0x8b7bdd74… |
| 23 Oct 15:08:23 | 99.20 | 0x47f0af56… |
| 13 Oct 10:43:35 | 66.00 | 0x3290cf20… |
| 12 Oct 12:43:11 | 0.01 | 0x6fd82007… |
| 1 Oct 06:33:23 | 0.0003 | 0x50414541… |

Routescan shows no outgoing USDC from block 25,700,000 (roughly early August) to 26,742,841. The account's last outgoing transaction of any kind was on 30 October at 08:44:11 UTC.

**Hack context**
- Press reports say an attacker used a [malicious EIP-7702 delegation](https://tech-insider.org/eip-7702-binance-hack-50-authorizations-sweeper-contract-2026/) on Binance 14. Search summaries say Binance cleared it on 30 October; I did not open those articles.
- The account now has no code, so no delegation is active. That does not show its signing key is safe.
- US prosecutors are seeking forfeiture of about [$1.17bn in USDC](https://news.bitcoin.com/stablecoins/us-government-targets-1-17b-circle-offers-reissue-binance-frozen-usdc/). Circle has agreed to issue replacement tokens to the US government if a court orders it. The article does not list the addresses, so **I could not establish whether this balance is covered**.

## Holding versus authority
- **Account holder:** the key controls the address, but a blocklisted address cannot send or receive USDC. A signature does not override that.
- **Circle:** its blacklister can freeze or unfreeze either account. That is control over the tokens, not ownership. The contract as a whole was not paused.
- **Ownership:** the labels are Etherscan's, not proof of legal title. Binance 14 is an exchange wallet, so its balance may not be Binance's own money, and it says nothing about Binance's total reserves.

## What could not be established

| Gap | Effect on the decision |
|---|---|
| Blocklist, supply, pause and code reads used "latest", not the balance block. Routescan's reported chain head was about 38 minutes behind that block. | The balances share one block, but the freeze status does not. Recheck it before acting. |
| Current blocklist status came from one provider. | Etherscan independently confirms the blocklisting transaction, but not that it is still in force. |
| Third-party spending approvals were not checked. | Someone else may have permission to spend from either account. Most relevant to account 1. |
| No public report found of this specific address being blocklisted. | The evidence is on-chain. Circle's reason and any release terms are unknown. |
| Recovery value of the frozen USDC. | No sourced discount exists, so $52,344.81 is a nominal value, not a realisable one. |

## Recommended treatment
- **Account 1:** record $55.48 as transferable, subject to the approvals check.
- **Account 2:** record $52,344.81 as restricted and **$0 as currently available**. Do not send USDC to this address or accept it as collateral. Any recovery depends on Circle or a court process.

*Telegraph spend: $0.05 of the $0.25 budget. No transaction was signed, sent or simulated.*
