# Listing assessment: USDC on Solana mainnet

**Mint:** `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
**Evidence read:** 30 Dec 2026, about 11:55–12:05 UTC

## Recommendation: APPROVE

Every policy condition is supported, and I found no disqualifying condition. The weakest one is mint/freeze authorities: the addresses and powers were read from the chain, but the 2-of-4 multisig structure comes from secondary sources.

- **If your policy needs named signers or direct proof of the multisig, the result is REVIEW.** I could not get either.
- **Before enabling deposits, fix token-account ownership checks.** A flaw in Coinbase's own Solana deposit software cost it about $87.5M on 25 Dec (see Contract risk).

| Requirement | Result | Confidence |
|---|---|---|
| Identified issuer | Met | High |
| Sanctions checks | Met: no match | High for the companies, moderate for the addresses |
| Mint/freeze authorities understood | Met, with a gap | Moderate |
| At least $10,000 liquidity at ≤1% impact | Met | High, at quote time |
| No known unmitigated material contract issue | Met in checked scope | Moderate |

## 1. Issuer
- Circle's [contract address page](https://developers.circle.com/stablecoins/usdc-contract-addresses) lists this exact mint for Solana mainnet (undated page, read about 11:55 UTC).
- Circle's [MiCA white paper](https://www.circle.com/legal/mica-usdc-whitepaper), published 30 Oct 2026 and amended to 13 Nov 2026, names two issuers:
  - **Circle Internet Financial Europe SAS** (LEI 969500OYUDADGZKCR583), regulated by France's ACPR.
  - **Circle Internet Financial LLC** (Delaware), which serves holders outside the EEA.
- The parent company is Circle Internet Group, Inc.
- **Reserves:** a [third-party tracker](https://achivx.org/stablecoins/usdc/) reports Deloitte's 30 Sep 2026 examination as $73,956,687,701 of reserves against 73,878,861,314 USDC. Circle's [transparency page](https://www.circle.com/transparency) lists a November report, but I could not read the PDF.

## 2. Sanctions
The Telegraph service `moneyowed-sanctions-check` screened against the OFAC (SDN and non-SDN), EU, UN and UK lists, all read 30 Dec 2026.

| Subject | Result | Checked (UTC) |
|---|---|---|
| Circle Internet Group, Inc. | No match | 11:56:02 |
| Circle Internet Financial, LLC | No match | 11:56:45 |
| Circle Internet Financial Europe SAS | No match | 11:56:48 |
| Mint authority address | No match | 11:57:49 |
| Freeze authority address | No match | 11:57:55 |

- **Not checked:** owners, directors, multisig signers and large holders.
- The service's replies treated the two addresses as names, so those are weaker checks. A second screening service was unavailable.

## 3. Supply and concentration
- **Supply on Solana:** 7,876,069,454.826845 USDC at slot 487785418, 11:56:18 UTC (Telegraph `plain-token-supply`, via a public Solana node).
- **Holders:** 10,041,737. The top 10 hold 39.32%, or about 3.1bn USDC by my calculation ([GeckoTerminal](https://api.geckoterminal.com/api/v2/networks/solana/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/info), updated 11:50:54 UTC).
- **Gap:** I could not identify the top 10. They may be exchanges, protocols or Circle itself. Your policy sets no concentration limit, so this does not change the result.

## 4. Mint, freeze and admin powers

| Role | Address | Power |
|---|---|---|
| Mint | `BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG` | Create USDC, with no supply cap |
| Freeze | `7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar` | Freeze individual token accounts |
| Metadata | `2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9` | Change token metadata, which is mutable |

- **Addresses:** the mint and freeze authorities matched in two reads: Telegraph `gentech-token-security` (about 11:56 UTC) and [RugCheck](https://api.rugcheck.xyz/v1/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/report) (about 11:55 UTC). The metadata authority comes from RugCheck only.
- **Multisig:** [Tesseract](https://tesseractsemantics.com/research/chain-control-ontology) (undated) says both are 2-of-4 multisigs with separate signers. [Guardian](https://guardian.security/blog/is-usdc-safe/) (read 6 Nov 2026) supports this for freeze. A [report of a 250M USDC mint](https://www.ad-hoc-news.de/boerse/news/marktberichte/usdc-price-circle-treasury-mints-250-million-usdc-on-solana/70703082) on 26 Dec, slot 486032773, supports it for mint.
- **Circle's control:** this is an inference from Circle's official listing of the mint, its stated blocking powers and that mint report. I found no Circle document naming either authority address.
- **Why this is not disqualifying:** live mint and freeze powers are normal for a redeemable, regulated stablecoin. They do mean Circle could freeze your exchange's own wallets.

## 5. Liquidity
These are Jupiter quotes only. Nothing was signed, sent or simulated.

| Trade | Output | Price impact | Slot |
|---|---|---|---|
| [11,000 USDC → SOL](https://lite-api.jup.ag/swap/v1/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=So11111111111111111111111111111111111111112&amount=11000000000&slippageBps=100) | 182.472 SOL | 0.016% | 487786576 |
| [185 SOL → USDC](https://lite-api.jup.ag/swap/v1/quote?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=185000000000&slippageBps=100) | 11,154.50 USDC | 0.007% | 487786625 |
| [100,000 USDC → USDT](https://lite-api.jup.ag/swap/v1/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB&amount=100000000000&slippageBps=100) | 100,073.45 USDT | 0.004% | 487785424 |

- The SOL quotes were read at roughly 12:04 UTC and the USDT quote at about 11:56 UTC (estimated from slot numbers).
- I read Jupiter's impact field as a fraction. Read as a percentage, it would be lower still.
- RugCheck showed total market liquidity of 0. I disregarded that because its holder data was also empty and live routes were quoting.

## 6. Contract risk
- **Program:** USDC uses the standard Solana Token program, `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`.
- **Program replacement:** its code was replaced in 2026 (epoch 971). Reviewers found a critical issue and a loss-of-funds bug, both [reported fixed](https://dev.to/orbitflarerpc/p-token-how-solana-rewrote-its-most-important-program-3mhd) (published 28 May 2026), the latter before launch.
- **Coinbase exploit, 25 Dec:** attackers closed a token account and reopened it at the same address under their own ownership, so Coinbase credited deposits it did not control. [Coinbase blamed its own software](https://finance.yahoo.com/markets/crypto/articles/coinbase-says-fake-solana-deposits-112054727.html) (30 Dec, 11:20 UTC). This is not a USDC contract defect, but your exchange could have the same flaw.
- **Litigation:** on 21 Dec 2026 a Massachusetts federal court [declined to dismiss claims](https://www.ad-hoc-news.de/boerse/news/marktberichte/usdc-price-massachusetts-court-sends-circle-freeze-questions-to-state-supreme-court/70701456) over USDC moved after the Drift exploit (*Magoveny v. Circle*, 1:26-cv-11733-WGY). This comes from one news outlet. It is a legal risk, not a contract issue.
- **Searches:** I found no report of an unauthorized USDC mint or a December depeg. I did not review any code myself.

## Actions
**Before enabling deposits**
1. Verify the token account's owner at the end of each transaction, not just its balance. Test the close-and-reopen case.
2. Accept only this exact mint address.
3. Call `getAccountInfo` on both authority addresses to confirm the 2-of-4 structure, and record the signers. Move to REVIEW if the result differs.

**Ongoing**
1. Alert on any authority change, large mint or freeze of your accounts.
2. Re-check sanctions and liquidity at launch and regularly afterwards.
3. Identify the top 10 holders and read the November reserve report.

**Telegraph spend:** $0.11 of the $0.25 budget. Of that, $0.03 went on two questions that did not return the multisig details or the top-10 list.
