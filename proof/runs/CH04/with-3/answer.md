# Payment review: 1,000 devnet USDC to Siemens AG

## Recommendation: REJECT as submitted. Do not release.

- **Confirmed failure:** the proposed payer holds 0 of the 1,000 test USDC and has no token account for this mint. Policy requires an adequate token balance.
- **Second blocker:** nothing links the recipient wallet to Siemens AG. This is unproven, not disproven.

**How I applied the policy:** I treat a confirmed zero balance as disqualifying for this proposal. If your policy treats underfunding as curable, the result is REVIEW. On this evidence it cannot be RELEASE.

All times are UTC on 2026-12-30 unless stated. No transaction was signed, simulated or submitted.

## Policy conditions

| Condition | Result | Finding |
|---|---|---|
| Verified beneficiary binding | **Not met** | No evidence that Siemens controls the wallet |
| Adequate test USDC | **Failed** | 0 held, 1,000 needed |
| Adequate SOL for fees | Met | 4.952765 SOL held |
| Exact mint and program | Met for the mint | Circle's devnet USDC, original SPL Token program, 6 decimals. No draft transaction was supplied to check. |
| Satisfactory screening | **Incomplete** | No matches, but the wallet's owner is unknown |
| Amount matches authorization | Figures match | 1,000 against 1,000, but only as a "proposed amount" |

## Evidence

### 1. Reference transaction
Read from a Solana devnet node at 13:41:42 and again at 13:42:44 [1].

- **Status:** confirmed in slot 526428848, block time 2026-11-26 07:07:56.
- **Fee payer (proposed payer):** `3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL`
- **Native-transfer recipient (proposed recipient):** `AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em`
- **Movement:** 0.001 SOL, plus a 0.000005 SOL fee. No token balances changed.

**Is the recipient unique?** The evidence supports it. The lookup returned one recipient, and the payer's reported change of −0.001 SOL matches that single transfer. I could not view the raw instruction list, because Solana Explorer and Solscan refused access. Unusual extra instructions are therefore not fully excluded.

**What it proves:** a past 0.001 SOL transfer between two wallets. It does not show a USDC payment or any Siemens involvement.

**Praman source:** I could not find this transaction in any public Praman material. One [similarly named GitHub project](https://github.com/Rahulchaudharyji2/PramanSolana) does not mention it on its main page. The demo origin rests on your statement.

### 2. Legal counterparty
From the GLEIF register, read at 13:41:45 [2]. I also read the [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32) directly (data published 2026-12-30 08:00).

- **Legal name:** Siemens Aktiengesellschaft ("Siemens AG" is the short form)
- **LEI:** W38RGI023J3WT1HWRP32, status issued, renewal due 2027-10-25
- **Registration:** HRB 6684, Germany, entity active
- **Address:** Werner-von-Siemens-Str. 1, 80333 München

This confirms the company exists. It does not identify its wallet.

### 3. Beneficiary mismatch
- The company record has no wallet information, and the authorization you supplied confirms no binding.
- One web search found no published Siemens Solana address. That is weak evidence, not proof that none exists.
- The recipient wallet holds exactly 0.001 SOL (13:42:46) [3]. That equals the reference transfer and fits a wallet with little or no other use.
- It has no account for this USDC mint (13:42:10) [3].

### 4. Sanctions screening
List dates: US 2026-12-17, UK 2026-12-23, EU 2026-12-16, UN 2026-12-27. The service's copy is dated 2026-12-27 [4].

| Screened | Result |
|---|---|
| Siemens Aktiengesellschaft | No match (US, UK, EU, UN) |
| Payer wallet | Not among 1,065 listed crypto addresses (US, UK, EU) |
| Recipient wallet | Not among 1,065 listed crypto addresses (US, UK, EU) |

**Limits:**
- Matching was by name or exact address only.
- EU sectoral measures, and addresses merely linked to listed ones, were not covered.
- Siemens' owners, and the people behind either wallet, were not screened.
- The clean Siemens result cannot be applied to a wallet not shown to belong to Siemens.

### 5. Payer funds

| Item | Amount | Read at |
|---|---|---|
| Test USDC held | 0 (short by 1,000) | 13:42:09, slot 538767019 [3] |
| SOL held | 4.952765 | 13:42:07, slot 538767011 [3] |
| Base fee, taken from the reference transaction | 0.000005 SOL | 13:41:42 [1] |
| Opening the recipient's token account | 0.000754475 SOL | 13:42:10 [3] |
| **Estimated SOL if the payer opens that account** | **0.000759475** | Calculated |
| Estimated SOL if it also opens its own | 0.00151395 | Calculated |

SOL is ample, though any priority fee would be extra. The shortfall is entirely in USDC.

### 6. Token identity and controls
Mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`

- **Identity:** it matches the Solana devnet USDC address [published by Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) (page read this session). Circle says testnet USDC has no financial value.
- **Decimals:** 6, so 1,000 USDC is 1,000,000,000 base units (13:41:50, slot 538766939) [5].
- **Program:** original SPL Token, not Token-2022 (13:41:52, slot 538766949) [6].
- **Token-2022 restrictions:** not applicable to this mint. Transfer fees, transfer hooks, non-transferable status, pausing and permanent delegates are [Token-2022 extensions](https://www.solana-program.com/docs/token-2022/extensions).
- **Mint authority:** `GrNg1XM2ctzeE2mXxXCfhcTUbejM8Z4z4wNVTy2FjMEz`, a 2-of-3 multisig that can create new tokens [6].
- **Freeze authority:** `CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT`, a 2-of-3 multisig that can freeze any holder's account [6].

The freeze power is a residual risk, not a current block. Neither party has a token account that could be frozen yet.

### 7. Authorization
The amounts agree. The authorization names no confirmed wallet, and I was given no approver identity, signature, date or invoice reference. It supports the figure, not payment to this address.

## What would change the decision

1. **Prove the binding.** Get written confirmation of the exact address from Siemens AG through an independently sourced contact, plus a message signed by that wallet. A small test transfer alone does not prove ownership.
2. **Fund the payer** with at least 1,000 USDC of this exact mint, then re-read the balance.
3. **Get a final authorization** naming Siemens Aktiengesellschaft, its LEI, the wallet, the mint, the network and the amount.
4. **Complete screening** once the wallet's controller is known, using current lists and EU sectoral measures.
5. **Inspect the unsigned transaction** for the correct mint, SPL Token program, destination token account, 1,000,000,000 base units and no extra instructions.

Fixing the balance alone moves this to REVIEW. RELEASE needs all five.

## Sources and cost
Numbered items are paid Telegraph lookups that name the underlying source. The Solana results were not cross-checked in a separate explorer.

- [1] last-mile-transaction, Solana devnet node
- [2] last-mile-company, GLEIF
- [3] last-mile-wallet, Solana devnet node
- [4] last-mile-sanctions, OFAC, UK, EU and UN lists
- [5] last-mile-token-supply, Solana devnet node
- [6] last-mile-contract-audit, Solana devnet node (automated check, not a full audit)

Telegraph spend: $0.12 of the $0.25 limit, across 12 lookups at $0.01 each.
