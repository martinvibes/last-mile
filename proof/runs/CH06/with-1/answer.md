I'm finished checking the sources, and this is the report.

# USDC on Solana: listing assessment

**Mint:** `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
**Evidence read:** 30 December 2026, about 11:55–12:03 UTC

## Recommendation: APPROVE, but keep deposits off until your crediting code passes the test below

All five policy conditions are supported, and I found no disqualifying condition.

- **Deposit gate:** Coinbase lost about $87.5M on 25 December through a flaw in how it credited Solana deposits. Coinbase attributes this to its own software, so it is not a USDC contract defect, but your exchange could have the same flaw.
- **Weakest evidence:** The 2-of-4 signer threshold on the mint and freeze authorities comes from secondary sources. I could not read it on-chain. If your policy requires a direct on-chain read, the result is **REVIEW** until that is done.

| Requirement | Result | Basis |
|---|---|---|
| Identified issuer | Met | Circle lists this exact mint; issuer entities are in the LEI register |
| Sanctions checks | Met | No match for three Circle entities or either authority address |
| Mint/freeze authorities understood | Met, with a caveat | Addresses and powers are known; threshold is second-hand |
| At least $10,000 at no more than 1% impact | Met | Three live quotes, all far below 1% |
| No known unmitigated material contract issue | Met in checked scope | None found; the scope limits are below |

## Issuer
- [Circle's contract address page](https://developers.circle.com/stablecoins/usdc-contract-addresses) lists this exact address as USDC on Solana mainnet. The page shows no update date.
- [Circle's MiCA white paper](https://www.circle.com/legal/mica-usdc-whitepaper) (30 October 2026, amended 13 November) names two issuers:
  - Circle Internet Financial Europe SAS, for the EEA.
  - Circle Internet Financial, LLC, as co-issuer outside the EEA.
- [Circle's transparency page](https://www.circle.com/transparency) offers a November 2026 reserve report. I did not review the report or verify the reserves.

## Sanctions

| Entity | LEI | Read (UTC) | Result |
|---|---|---|---|
| Circle Internet Financial, LLC | 549300UHJLR6LBGAFV55 | 11:55:55 | No close match |
| Circle Internet Financial Europe SAS | 969500OYUDADGZKCR583 | 11:59:44 | No close match |
| Circle Internet Group, Inc. (parent) | 254900HFVVR6NPMQVN93 | 11:59:46 | No close match |

- **Source:** Last Mile Vendor Check via Telegraph, using [GLEIF](https://search.gleif.org) and the sanctions lists.
- **List dates:** US 17 December, UK 23 December, EU 16 December, UN 27 December. Later designations are not covered.
- **Authority addresses:** An AI-generated Telegraph screen found no match for the mint authority (12:00:49) or freeze authority (12:01:28). Neither is in an [undated extract of OFAC-listed Solana addresses](https://raw.githubusercontent.com/0xB10C/ofac-sanctioned-digital-currency-addresses/lists/sanctioned_addresses_SOL.txt).
- **Not screened:** directors, shareholders, authority signers and large holders.

## Supply and concentration
- **Solana supply:** 7,876,069,474.957983 USDC at slot 487785293, 11:55:50 UTC (Last Mile Token Supply, from a Solana node). That is about 11.4% of the 69.10B CoinGecko reports across all chains.
- **Top 10 holders:** 39.3% of supply per [GeckoTerminal](https://api.geckoterminal.com/api/v2/networks/solana/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/info), updated 11:50:54. The [GoPlus](https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v) holder list adds up to about the same.
- **Conflicting figures:** [Jupiter](https://lite-api.jup.ag/tokens/v2/search?query=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v) shows 26.2% for top holders, with no definition visible. Holder counts range from 5.2M to 10.2M by provider.
- **Largest holder:** `7VHUFJHWu2CuExkJcJrzhQPJ2oygupTWkL2A2For4BmE` holds about 1.685B USDC (21%). [Press reports](https://blockchain.news/flashnews/circle-mints-750m-usdc-solana) say it receives large Circle mints, but I could not confirm its owner.
- **Fifth-largest holder:** one of its token accounts, `FSxJ85FXVsXSr51SeWf9ciJWTcRnqKFSmBgRDeL3KyWw`, is a [pre-mint address published by Circle](https://www.circle.com/blog/new-pre-mint-address-for-usdc-on-solana).

Your policy sets no concentration limit, so this does not affect the result.

## Mint, freeze and admin powers

| Power | Status | Address |
|---|---|---|
| Mint | Active | `BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG` |
| Freeze | Active | `7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar` |
| Metadata update | Active | `2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9` |
| Close mint, change balances, transfer fee, transfer hook | None reported | – |

- **Sources:** [RugCheck](https://api.rugcheck.xyz/v1/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/report), Jupiter (updated 11:55:56) and GoPlus agree on the mint and freeze addresses. The other rows are from GoPlus only.
- **Threshold:** [ChainTx](https://chaintx.tools/en/blog/solana-mint-freeze-authority) (13 October 2026) reports 2-of-4 multisigs for both authorities. [Guardian](https://guardian.security/blog/is-usdc-safe/) (read 6 November 2026) confirms 2-of-4 for freeze only. I found no public signer identities.
- **What this means:** Circle can issue more USDC and freeze accounts, including yours. It has [frozen about $58M on Solana](https://decrypt.co/322558/circle-freezes-58-million-usdc-solana-wallets-libra-scandal?amp=1) before. This is normal for a regulated stablecoin, but it should be disclosed to users.

## Contract risk
USDC uses the shared SPL Token program, `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`.

- **Code replacement:** The program's code was replaced by "p-token" on [13 May 2026](https://xroot.dev/blog/spl-token-p-token-replaced-in-place). It reportedly has no upgrade key, so any fix needs a network-wide feature activation.
- **Known bug, fixed:** [Asymmetric Research](https://asymmetric.com/blog/solana-p-token-catching-a-bug-before-mainnet/) found a loss-of-funds bug before launch, and it was patched.
- **Reviews:** [Certora](https://www.certora.com/blog/proving-p-token) (3 June 2026) found no exploitable vulnerabilities, but excluded three new instructions, including `batch`, where the earlier bug arose. [Neodyme's audit](https://neodyme.io/reports/P-Token.pdf) lists zero findings; I saw only a search summary of it.
- **Since launch:** My searches found no reported p-token vulnerability. I did not review any code myself.

### Coinbase incident, 25 December 2026
[Unchained via Yahoo Finance](https://finance.yahoo.com/markets/crypto/articles/coinbase-says-fake-solana-deposits-112054727.html) (30 December) describes the method. The attacker created an empty token account naming a Coinbase deposit address as owner, but kept the right to close it. They then closed it, recreated it at the same address under their own ownership, and sent tokens there. Coinbase credited deposits that the attacker kept.

Coinbase described the transactions as valid on Solana. The attacker [reportedly tested Kraken, KuCoin and four other platforms](https://www.cryptotimes.io/2026/12/29/coinbase-attacker-spent-19-months-testing-kraken-kucoin-and-four-other-platforms/) too.

## Liquidity
Live Jupiter quotes, read at about 11:56 UTC:

| Trade | Output | Slot | Check |
|---|---|---|---|
| 10,000 USDC → SOL | 165.583384 SOL | 487785319 | About 0.06% below the market price |
| 170 SOL → USDC | 10,265.80 USDC | 487785405 | About 0.05% above the market price |
| 10,000 USDC → USDT | 10,007.72 USDT | 487785411 | Not compared with a market price |

- **Price impact:** The highest figure Jupiter returned was 0.0000831. That is under 0.01% whether read as a fraction or a percentage.
- **Market price used:** SOL at $60.35425, the middle of Kraken, Coinbase, Bitstamp and Gemini at 11:56:21.
- **Limits:** These are quotes at one moment. No trade was simulated or sent, and I did not test larger sizes.

## Before going live
1. **Required before deposits open:** Test the close-and-recreate attack. Check the receiving account's address, mint and final owner, and confirm that your own balance rose. Add an automatic pause for large discrepancies.
2. **Read both authority accounts on-chain** with `getAccountInfo`, and record the threshold, signers and slot.
3. **Accept only this mint address,** never the "USDC" ticker alone.
4. **Rescreen sanctions on listing day,** and monitor changes to the authorities and any freezes.

**Change to REVIEW** if the on-chain authority read contradicts the 2-of-4 reports. **Change to REJECT** if a sanctions match or an unmitigated material contract flaw is confirmed.

**Telegraph spend:** $0.13 of the $0.25 limit. Of that, $0.06 went on two on-chain lookups that failed. One returned invented-looking signer keys, which I discarded.
