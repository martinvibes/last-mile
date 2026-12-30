# Payment review: 1,000 test USDC to Siemens AG (Solana devnet)

## Recommendation: REJECT

**The proposed payer holds 0 of the 1,000 test USDC required, and has no account for that token.** Your policy requires an adequate token balance, so this is a confirmed failure, not a gap in the evidence.

**Separately, nothing links the recipient wallet to Siemens AG.** On its own, this unverified link would mean REVIEW.

The balance can be fixed. If your policy treats a fundable shortfall as pending rather than disqualifying, the result becomes REVIEW. RELEASE is not supportable either way.

No transaction was signed, simulated or submitted. All times are UTC on 2026-12-30 unless stated.

## Policy conditions

| Condition | Result | Finding |
|---|---|---|
| Legal counterparty identified | Pass | Siemens Aktiengesellschaft, active |
| Beneficiary bound to wallet | **Not verified** | No evidence of who controls the wallet |
| Token balance | **Fail** | 0 held, 1,000 short |
| SOL for fees | Pass | 4.952765 SOL |
| Exact mint and program | Pass for the mint | Circle's devnet USDC, original SPL Token program, 6 decimals. No transfer instruction was supplied to check. |
| Sanctions screening | No matches, but incomplete | Siemens and both wallets are clear; the wallet's owner is unknown and cannot be screened |
| Amount matches authorization | Matches on paper | 1,000 proposed and 1,000 authorized, but no payee wallet is authorized |

## Evidence

### 1. Reference transaction
Source: Solana devnet node via Last Mile Transaction Lookup, read 13:25:40 and again 13:26:47.

- **Status:** confirmed in slot 526428848, at 2026-11-26 07:07:56.
- **Fee payer (proposed payer):** `3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL`
- **Native-transfer recipient (proposed recipient):** `AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em`
- **Movement:** 0.001 SOL, plus a fee of 0.000005 SOL. No token balances changed.

**Is the recipient unique?** The lookup reports only one. The payer's change, reported as -0.001 SOL alongside the separate fee, matches a single 0.001 SOL transfer. I could not see the full instruction list because Solana Explorer and Solscan refused access. Uniqueness is therefore well supported, but not confirmed instruction by instruction.

This transaction shows a small SOL transfer between two wallets. It does not show a USDC payment, or any link to Siemens.

I also could not confirm that it comes from the Praman demo. A [PramanSolana repository](https://github.com/Rahulchaudharyji2/PramanSolana) exists, but its main page mentions neither the transaction, the wallets nor Siemens. I did not search its code files.

### 2. Legal counterparty
Source: [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32), published 2026-12-30 08:00, record last updated 2026-09-01. Also read via Last Mile Company at 13:25:44.

- **Legal name:** Siemens Aktiengesellschaft
- **LEI:** W38RGI023J3WT1HWRP32 (entity active, registration issued)
- **Register number:** HRB 6684
- **Address:** Werner-von-Siemens-Str. 1, 80333 München, Germany

This identifies the company named in the proposal. It does not show that Siemens owns the wallet or agreed to this payment.

### 3. Sanctions
Source: Last Mile Sanctions Screening, data copied 2026-12-27. List dates: US OFAC 2026-12-17, UK 2026-12-23, EU 2026-12-16, UN 2026-12-27.

- **Siemens Aktiengesellschaft:** no match or close match among 92,841 names.
- **Recipient and payer wallets:** neither is among the 1,065 crypto addresses on the US, UK and EU lists.

**Limits:**
- Later list changes are not covered.
- EU sectoral measures and addresses indirectly linked to listed parties were not checked.
- Siemens' owners and subsidiaries were not screened.
- A clear result for Siemens does not clear the unknown wallet owner.

### 4. Payer funds and fees
Source: Solana devnet node via Last Mile Wallet Balance.

| Wallet | SOL | Test USDC | Read at |
|---|---|---|---|
| Payer | 4.952765 (slot 538762995) | **0**, no token account (slot 538763004) | 13:26:06 / 13:26:09 |
| Recipient | 0.001 (slot 538763021) | 0, no token account (slot 538763012) | 13:26:13 / 13:26:11 |

- **Shortfall:** the full 1,000 test USDC.
- **Estimated SOL cost:** 0.000759475. That is 0.000754475 to open the recipient's token account, plus a 0.000005 fee assumed from the reference transaction. A priority fee would add to this.
- **If the payer also opens its own token account:** about 0.00151395 SOL in total.

SOL is ample in both cases. The token balance is the problem.

### 5. Token identity and controls
Sources: [Circle's USDC address list](https://developers.circle.com/stablecoins/usdc-contract-addresses), read 2026-12-30, and the devnet node via Last Mile Contract Check, read 13:25:49 at slot 538762920.

- **Mint:** `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` matches Circle's Solana devnet USDC exactly. These are test tokens with no value.
- **Decimals:** 6, so 1,000 USDC is 1,000,000,000 base units.
- **Program:** the original SPL Token program, not Token-2022.
- **Token-2022 restrictions:** not applicable. Transfer fees, transfer hooks, permanent delegates and similar features exist only on Token-2022 mints. This point is from general Solana knowledge, as Solana's documentation page was unavailable.
- **Mint authority:** `GrNg1XM2ctzeE2mXxXCfhcTUbejM8Z4z4wNVTy2FjMEz` (2-of-3 multisig) can create more tokens.
- **Freeze authority:** `CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT` (2-of-3 multisig) can freeze any holder's account, which would block a transfer.

Neither wallet has a token account today, so there is nothing currently frozen.

## Mismatches

- **Beneficiary:** the proposal names Siemens AG, but the wallet comes from an unrelated 0.001 SOL transfer. A web search found no official Siemens Solana address, which does not prove that none exists.
- **Asset and amount:** the reference transaction moved 0.001 SOL, not 1,000 USDC. It is not evidence of this payment.
- **Authorization:** the amount agrees, but the authorization confirms no recipient wallet. It cannot support payment to this address.

## What would change the decision

1. **Bind the wallet to Siemens.** Get written confirmation of the exact address from an authorized Siemens representative, using independently sourced contact details. Add a signed message from the wallet to prove control.
2. **Update the authorization.** It should name the legal entity and LEI, wallet, network, mint and amount.
3. **Fund the payer** with at least 1,000 test USDC of this exact mint.
4. **Re-check before release.** Repeat the balances, freeze status and sanctions screening. Confirm that the transfer instruction uses the right mint, program, 6 decimals and destination account.

Funding alone would move this to REVIEW, not RELEASE. The wallet binding would still be missing.

**Research cost:** $0.12 of the $0.25 Telegraph budget (12 calls at $0.01).
