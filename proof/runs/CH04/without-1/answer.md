# Payment review: 1,000 devnet test USDC to "Siemens AG, Germany"

## Recommendation: REJECT as proposed

**Confirmed disqualifying condition:** the proposed payer holds 0 of the specified token, against 1,000 needed. Your policy requires an adequate token balance, and two separate reads on 30 Dec 2026 show it is missing.

**Second, independent blocker:** nothing links the proposed recipient wallet to Siemens. Funding the payer would therefore move this only to REVIEW, not RELEASE.

I treated the zero balance as disqualifying, not as a gap in evidence. If your policy treats a curable funding shortfall as a hold, the result is REVIEW. It is not RELEASE under either reading.

No transaction was signed, simulated or submitted.

## Condition check

| Policy condition | Finding | Result |
|---|---|---|
| Verified beneficiary binding | No evidence links the wallet to Siemens | **Not met (unverified)** |
| Adequate token balance | 0 held, 1,000 required | **Failed (confirmed)** |
| Adequate fees | 4.952765 SOL held | Met |
| Exact mint and program | Circle's devnet USDC, original SPL Token program, 6 decimals | Met |
| Satisfactory screening | No list matches, but the wallet's owner is unknown and Siemens' ownership was not checked | **Incomplete** |
| Amount matches authorization | Both are 1,000, but the authorization is only a "proposed amount" | Figures match; approval unconfirmed |

## Evidence

Explorer pages were read between about 13:26 and 13:33 UTC on 30 Dec 2026, through a page-rendering service. They carry no read timestamp of their own.

### 1. Reference transaction
Source: [Solana Explorer, devnet](https://explorer.solana.com/tx/E3qVPMwcssFhxQuZyCgJ47yzZAk7UAUUgtxRwUAYtyD8pFZjnRrHcC91MLwMWxLixhb3YRMjWB8ifkk4cJjNEQq?cluster=devnet)

- **Status:** successful and finalized on 26 Nov 2026 at 07:07:56 UTC, slot 526,428,848.
- **Fee payer (proposed payer):** `3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL`
- **Recipient (proposed recipient):** `AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em`. It is uniquely identifiable, because the transaction has only one instruction, a native transfer.
- **Amount:** 0.001 SOL, plus a 0.000005 SOL fee.
- **What it does not show:** there is no memo, name, invoice reference or USDC movement. It proves a small SOL transfer between two wallets, not who owns either one.
- **Origin:** I could not independently confirm that it comes from the public Praman demo.

### 2. Legal counterparty
Source: [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32), record updated 1 Sep 2026, data published 30 Dec 2026 at 08:00 UTC

- **Legal name:** Siemens Aktiengesellschaft
- **LEI:** W38RGI023J3WT1HWRP32
- **German register number:** HRB 6684
- **Address:** Werner-von-Siemens-Str. 1, 80333 München
- **Status:** active, fully corroborated
- **Similar name to avoid:** Siemens Aktiengesellschaft Österreich is a separate Austrian entity, LEI 52990021T5LVTQOGSU18.

This identifies the company that "Siemens AG, Germany" most plausibly means. It does not show that the company controls the wallet. A web search for the recipient address alongside Siemens found no link.

### 3. Sanctions screening
Source: MONEY OWED Sanctions Check via Telegraph. It covers the US OFAC (SDN and non-SDN), EU, UN and UK lists, all read 30 Dec 2026.

| Subject | Result | Checked (UTC) |
|---|---|---|
| Siemens Aktiengesellschaft | No match | 13:26:43 |
| Recipient wallet | No match | 13:31:06 |
| Payer wallet | No match | 13:31:21 |

- All three results come from one service. Attempts to get a second opinion failed.
- The service does not check whether a company is blocked through its owners.
- A wallet with no match is not cleared, because its owner is still unknown.

### 4. Payer funds
- **Test USDC:** 0. A Praman service reported a raw balance of 0 at 13:28:15 UTC. [Solana Explorer](https://explorer.solana.com/address/3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL/tokens?cluster=devnet) separately showed "No token holdings found".
- **Shortfall:** the full 1,000 test USDC.
- **SOL for fees:** 4.952765 SOL. The reference transaction's fee was 0.000005 SOL.
- **Recipient setup cost:** the recipient showed [no token holdings](https://explorer.solana.com/address/AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em/tokens?cluster=devnet), so a token account would probably have to be created. That normally costs about 0.00204 SOL. This is my general knowledge, as the documentation page would not load. The payer's SOL covers it many times over.

### 5. Token identity
- **Mint:** `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` matches the Solana devnet USDC address [published by Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses). Solana Explorer labels it "Unknown Token", so rely on the address, not the label.
- **Decimals:** 6, per the [mint page](https://explorer.solana.com/address/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU/instructions?cluster=devnet). The payment would be 1,000,000,000 base units.
- **Program:** the original SPL Token program, `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`. I inferred this from a [successful transfer of this mint](https://explorer.solana.com/tx/5RMoHCmsiLiRTxmLHHqE5KWfjjxjzxWXnp3fnWXwbsK7BF357Rik6eNZgPCBR6UmkisKz1PHsF3p6NJUa98GKAvi?cluster=devnet) through that program on 30 Dec 2026 at 13:27:31 UTC. I did not read the mint account's owner field directly.

### 6. Transfer restrictions and authorities
- **Token-2022 features:** not applicable. Transfer fees, transfer hooks, permanent delegates and similar extensions exist only on Token-2022 mints.
- **Freeze authority:** `CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT`. It can freeze individual token accounts, which would block transfers. No payer or recipient token account was found to check for a freeze.
- **Mint authority:** `GrNg1XM2ctzeE2mXxXCfhcTUbejM8Z4z4wNVTy2FjMEz`. It can issue more tokens, but does not restrict transfers.
- **Conflicting evidence discarded:** an AI research service twice said the mint was Token-2022, contradicting itself on the extensions. It then said it had no live chain access. The on-chain transfer outweighs it.

## Mismatches
- **Beneficiary:** the named payee is Siemens, but the wallet is simply the recipient in an unrelated demo transfer. This is an unverified link, not proof that the wallet belongs to someone else.
- **Amount:** the proposal and the authorization both say 1,000. The reference transaction moved 0.001 SOL, so it does not support this payment's asset or amount.
- **Authorization:** it covers a proposed amount only. It does not confirm the payee's legal entity or wallet.

## Needed before resubmitting
1. **Fund the payer** with at least 1,000 units of this exact mint, then recheck the balance.
2. **Prove the wallet binding.** Get written confirmation from Siemens Aktiengesellschaft (LEI above) naming the full address, verified through an independently sourced contact. Add a signed message from that wallet.
3. **Get final buyer approval** naming the legal entity, wallet, mint, network and amount.
4. **Complete screening** with a second provider, an ownership check on Siemens, and screening of the wallet's verified owner.
5. **Recheck just before release:** balances, the mint account's owner field, and the freeze status of both token accounts.

**Telegraph spend:** $0.08 of the $0.25 limit.
