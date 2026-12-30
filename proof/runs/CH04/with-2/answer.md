# Payment review: 1,000 test USDC to Siemens AG on Solana devnet

## Recommendation: REJECT

**The payer cannot fund the payment.** At 13:36:55 UTC on 30 December 2026, the proposed payer held 0 of the specified test USDC and had no token account for it. The shortfall is the full 1,000. Your policy requires an adequate token balance, so this is a confirmed failed condition, not an evidence gap.

**The beneficiary is also unverified.** I found nothing linking the recipient wallet to Siemens AG. This alone would hold the decision at REVIEW, so funding the payer would not make the payment releasable.

No transaction was signed, simulated or submitted.

## Policy conditions

| Condition | Result | Finding |
|---|---|---|
| Test token balance | **FAIL** | 0 held, 1,000 needed |
| Verified beneficiary binding | **NOT MET** | No evidence that Siemens controls the wallet |
| SOL for fees | Pass | 4.952765 SOL held, about 0.00076 needed |
| Exact mint and program | Pass | Circle's devnet USDC, original SPL Token program, 6 decimals |
| Screening | **Incomplete** | No matches found, but the wallet's owner is unknown |
| Amount | Matches, not confirmed | 1,000 equals 1,000, but the authorization is only a proposed amount |

## Evidence
All times are UTC on 30 December 2026 unless stated.

### 1. Reference transaction
Read at 13:36:30 from the public devnet node [T1]:
- **Status:** confirmed in slot 526428848 on 26 November 2026 at 07:07:56.
- **Fee payer (proposed payer):** `3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL`
- **Recipient (proposed recipient):** `AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em`
- **Movement:** 0.001 SOL, plus a 0.000005 SOL fee. No token balances changed.

**Is the recipient unique?** The evidence supports this one address. It is the only recipient returned, and the payer's balance change excluding the fee was exactly 0.001 SOL. I could not get a full instruction list, because the explorers blocked access.

**What this transaction does not show:** it is a small SOL transfer. It is not evidence of a USDC payment, a Siemens relationship or wallet ownership.

I found no public page for the "Praman" demo. Its link to this transaction rests on your brief.

### 2. Legal counterparty
| Field | Value |
|---|---|
| Legal name | Siemens Aktiengesellschaft |
| Register number | HRB 6684, Germany |
| LEI | W38RGI023J3WT1HWRP32 |
| Status | Entity active, LEI issued |
| Address | Werner-von-Siemens-Str. 1, 80333 München |

Read from the global LEI register at 13:36:33 [T2] and confirmed against the [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32), last updated 1 September 2026. I did not read the German commercial register directly.

This establishes who Siemens AG is, not that it owns the wallet. A web search found no published Siemens Solana address. In a [Global Finance interview](https://gfmag.com/executive-interviews/siemens-heiko-nix-corporate-treasury-tech/), as summarised in the search results, its treasury head describes using J.P. Morgan's coin system rather than a stablecoin. That is context, not proof either way.

### 3. Sanctions findings
The screening data was captured on 27 December 2026. List dates are US 17 December, UK 23 December, EU 16 December and UN 27 December.

| Subject | Result |
|---|---|
| Siemens Aktiengesellschaft | No match and no close match on the US, UK, EU or UN lists [T3] |
| Recipient wallet | Not among 1,065 listed crypto addresses (US, UK, EU) [T4] |
| Payer wallet | Not among the same 1,065 addresses [T5] |

**Limits:**
- The US source cited is the SDN list, so other US lists are not shown as covered.
- EU sectoral measures were not checked.
- Changes after the list dates are not covered.
- Neither wallet's owner is known, so neither owner has been screened. The clean Siemens result cannot be carried over to the recipient wallet.

### 4. Payer funds and fees
| Item | Amount | Read at |
|---|---|---|
| Payer's test USDC | **0, no token account** | 13:36:55 [T6] |
| Payer's SOL | 4.952765 | 13:36:53 [T7] |
| Recipient's test USDC | 0, no token account | 13:36:58 [T8] |
| Recipient's SOL | 0.001 | 13:37:31 [T9] |

**Estimated SOL cost to the payer:**
- Opening the recipient's token account: 0.000754475 SOL [T8]
- Network fee, based on the reference transaction: 0.000005 SOL
- **Total: 0.000759475 SOL**, before any priority fee

If the payer also funds its own token account, the total is about 0.00151395 SOL. SOL is not a blocker in either case.

All balances come from one service reading the public devnet node. My attempt to cross-check the payer on an explorer was blocked.

### 5. Token mint
Mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`

- **Identity:** it matches the devnet USDC address on [Circle's contract list](https://developers.circle.com/stablecoins/usdc-contract-addresses), read during this review. Circle says testnet tokens have no financial value.
- **Program:** original SPL Token, not Token-2022 (13:36:39) [T10].
- **Decimals:** 6, so 1,000 USDC is 1,000,000,000 base units.
- **Token-2022 restrictions:** not applicable. Transfer fees, transfer hooks, permanent delegates and similar extensions exist only on Token-2022 mints.
- **Mint authority:** `GrNg1XM2ctzeE2mXxXCfhcTUbejM8Z4z4wNVTy2FjMEz`, a 2-of-3 multisig that can create new tokens.
- **Freeze authority:** `CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT`, a 2-of-3 multisig that can freeze any holder's token account.

The freeze power is a residual risk, not a current block. Neither wallet has a token account to freeze.

### 6. Mismatches
- **Beneficiary:** the named payee is Siemens AG, but the destination is a wallet with no known owner. This is an unproven link, not proof that the wallet belongs to someone else.
- **Amount:** the proposal and the authorization both say 1,000 test USDC. The authorization names no confirmed wallet, so it does not approve this destination.
- **Asset:** the reference transaction moved SOL, not USDC, so it sets no precedent for this payment.

## What would change the decision
1. **Fund the payer** with at least 1,000 units of this exact mint, then re-read the balance. The decision would then move to REVIEW.
2. **Verify the wallet with Siemens AG.** Get written confirmation of the full address through an independently sourced Siemens contact. Add a message signed by that wallet.
3. **Get a final buyer authorization** naming the legal entity, LEI, wallet, mint, network and amount.
4. **Re-screen on current lists**, covering the confirmed wallet owner, the payer's legal entity, other US lists and EU sectoral measures.

RELEASE is supportable only when all four are complete and the balances are re-read just before payment.

## Sources and cost
[T] items are automated Telegraph lookups, not certified records.

| Ref | Service | Receipt starts |
|---|---|---|
| T1 | Transaction lookup | 0x16f0b517 |
| T2 | Company register | 0x7030a283 |
| T3 | Sanctions, Siemens | 0x9d08fc54 |
| T4 | Sanctions, recipient | 0xaea5075b |
| T5 | Sanctions, payer | 0x9a9c9670 |
| T6 | Payer USDC | 0x616b69e7 |
| T7 | Payer SOL | 0x9f0af8a8 |
| T8 | Recipient USDC | 0xcd81f84f |
| T9 | Recipient SOL | 0x88a160c0 |
| T10 | Mint check | 0xb80228f2 |

Telegraph spend was $0.12 of the $0.25 limit, across 12 calls at $0.01 each. The two calls not listed were a token supply check and a repeat transaction lookup, which returned the same single recipient.
