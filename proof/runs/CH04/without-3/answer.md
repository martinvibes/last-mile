# Payment review: 1,000 devnet USDC to Siemens AG

## Recommendation: REJECT as proposed

**The payer cannot fund the payment.** The proposed payer held 0 of the specified test USDC when read on 30 Dec 2026 at 13:44:23 UTC, against 1,000 required. Policy requires an adequate balance, so I treat this as a confirmed disqualifying condition.

**The beneficiary is also unverified.** Nothing found links the recipient wallet to Siemens AG. This alone would block release and mean REVIEW.

**How firm this is:** the zero balance comes from one provider, which is operated by Praman, the publisher of the demo. If an independent devnet read shows at least 1,000 USDC, the recommendation becomes REVIEW, not RELEASE.

No transaction was signed, sent or simulated.

## Policy conditions

| Condition | Result |
|---|---|
| Verified beneficiary binding | **Not met:** no evidence supplied or found |
| Adequate test USDC | **Failed:** 0 held, short by 1,000 |
| Adequate SOL for fees | **Met:** 4.952765 SOL |
| Exact mint | **Met:** matches Circle's published devnet address |
| Exact token program | **Partly supported:** classic SPL Token, from an undated third-party check |
| Satisfactory screening | **Partly met:** no matches, but with gaps listed below |
| Amount matches authorization | **Matches:** 1,000 against 1,000, but the authorization is only a proposed amount |

## Evidence

All times are UTC on 30 Dec 2026. "Praman service" is the Telegraph provider `praman-compliance-miner`.

### Reference transaction
Source: Praman service, 13:42:10.
- **Status:** confirmed on Solana devnet, slot 526428848. The block time was not obtained.
- **Proposed payer:** `3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL`
    - The service labels this address "from", not "fee payer".
    - The 0.000005 SOL fee equals one standard signature, so I infer that the sender was the only signer and paid the fee.
- **Proposed recipient:** `AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em`, which received 0.001 SOL.
- **Is the recipient unique?** It is the only one reported, but I could not see the full instruction list. Treat it as provisional.
- **Cross-check:** a second provider returned "not found" (13:45:12). Its balance service read mainnet despite a devnet request, so this result probably says nothing about devnet.
- **Link to the demo:** the Praman pages I read show different transaction signatures. I could not confirm that this one comes from the demo.

### Legal counterparty
Source: [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32), data published 08:00, record last updated 1 Sep 2026.
- **Legal name:** Siemens Aktiengesellschaft
- **LEI:** W38RGI023J3WT1HWRP32
- **Register number:** HRB 6684
- **Address:** Werner-von-Siemens-Str. 1, 80333 München, Germany
- **Status:** active and fully corroborated
- **Similar name to avoid:** Siemens Aktiengesellschaft Österreich, LEI 52990021T5LVTQOGSU18, is a separate Austrian company.

This establishes who Siemens AG is, not who controls the wallet.

### Sanctions
Source: Telegraph provider `praman-sanctions-screen`. It covers the OFAC SDN, OFAC non-SDN, EU and UN lists (27,339 records).

| Screened | Result | Time |
|---|---|---|
| Siemens Aktiengesellschaft | No match | 13:43:19 |
| Siemens AG | No match | 13:45:27 |
| Recipient wallet | No match | 13:44:01 |
| Payer wallet | No match | 13:45:24 |

- **List dates:** OFAC data was loaded at 13:43:16. The EU and UN snapshot dates from 1 Dec 2026, so later additions would be missed.
- **UK list:** not reliably screened. Another provider reported it clear (13:42:34), but that answer was AI-generated and cited no sources, so I gave it no weight.
- **Wallet results:** these show only that the addresses are not listed. The wallet owners are unknown and therefore unscreened.
- **Not covered:** Siemens' owners, directors and subsidiaries.

### Payer funds
Source: Praman service.
- **Test USDC:** 0 (13:44:23). The recipient also held 0 (13:45:20).
- **SOL:** 4.952765 (13:43:05). The reference transfer cost 0.000005 SOL.
- **Possible extra cost:** the recipient may need a new token account. That typically costs about 0.002 SOL, which is my general knowledge rather than a figure read today. The SOL balance covers it easily.

### Token mint
- **Identity:** `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` is the Solana devnet USDC address on [Circle's contract list](https://developers.circle.com/stablecoins/usdc-contract-addresses.md), read 30 Dec. It has no financial value.
- **Decimals:** 6 (Praman service, 13:44:23). The payment would therefore be 1,000,000,000 raw units.
- **Program:** a [third-party developer's check](https://github.com/DanielPalermoo/astroam-solana) reports classic SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`), not Token-2022. The check is undated.
- **Token-2022 restrictions:** that check reports an 82-byte account, which leaves no room for extensions. If it is correct, transfer hooks, transfer fees and permanent delegates do not apply.
- **Mint and freeze authorities:** **not established.** Two paid checks returned no data, and the explorers blocked access. Classic SPL tokens can still have a freeze authority, so whether these accounts could be frozen is unknown.

## Mismatches
- **Beneficiary:** the instruction names Siemens AG, but the wallet is simply the recipient of a 0.001 SOL transfer. The Praman pages I read do not mention Siemens.
- **Authorization:** the amount agrees, but the authorization does not confirm the wallet or its legal owner.
- **Asset:** the reference transaction moved SOL, not USDC. It is no precedent for this payment.

## What would allow release
1. Fund the payer with at least 1,000 USDC of this exact mint, and confirm it with an independent devnet read.
2. Get written confirmation of the wallet from Siemens Aktiengesellschaft (HRB 6684), through a contact obtained independently. Add a signed message from the wallet.
3. Get buyer authorization naming the legal entity, wallet, mint and amount.
4. Read the mint account directly for its program, extensions, and mint and freeze authorities.
5. Read the full reference transaction to confirm the fee payer and that there is only one native transfer.
6. Rescreen with current EU, UN and UK lists, including the verified wallet owner.

**Telegraph spend:** $0.14 of the $0.25 limit, at $0.01 per answered question.
