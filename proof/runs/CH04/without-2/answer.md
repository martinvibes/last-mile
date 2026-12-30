# Payment review: 1,000 test USDC to Siemens AG (Solana devnet)

**Recommendation: REVIEW. Do not release.**

No confirmed disqualifying condition was found, so REJECT is not supported. RELEASE is not supported either:
- No evidence links any wallet to Siemens.
- I could not read the devnet reference transaction, so the payer and recipient wallets are unknown. Balances and wallet screening could not be checked as a result.

All readings are from 30 December 2026, about 13:37–13:40 UTC unless stated. No transaction was signed, simulated or submitted.

## Policy conditions

| Condition | Result | Status |
|---|---|---|
| Legal counterparty | Siemens Aktiengesellschaft, active | Supported |
| Company name screening | No match on six lists | Supported, with some older list copies |
| Wallet screening | Wallets unknown | **Not done** |
| Verified beneficiary binding | None supplied or found | **Fails to meet policy** |
| Payer test USDC balance | Not established | **Blocker** |
| Payer SOL for fees | Not established | **Blocker** |
| Mint address and decimals | Circle's devnet USDC, 6 decimals | Supported by issuer documentation |
| Token program, authorities, extensions | Not read on-chain | **Blocker** |
| Amount | 1,000 proposed and 1,000 in the authorization | Match, but only a proposed amount |

## Evidence

**1. Legal counterparty**
- "Siemens AG, Germany" resolves to **Siemens Aktiengesellschaft**, LEI **W38RGI023J3WT1HWRP32**, HRB 6684.
- The address is Werner-von-Siemens-Str. 1, 80333 München.
- The entity is ACTIVE and its LEI registration is ISSUED and fully corroborated. The record was last updated on 2026-09-01. Source: [GLEIF record](https://api.gleif.org/api/v1/lei-records/W38RGI023J3WT1HWRP32); the search data was published 2026-12-30 08:00 UTC.
- Siemens Aktiengesellschaft Österreich (LEI 52990021T5LVTQOGSU18) is a separate company and must not be substituted.
- This is the entity named in the proposal. Nothing shows it owns the proposed wallet.

**2. Sanctions**
- "Siemens Aktiengesellschaft" returned **no match**, screened at 13:37:11 UTC by the Telegraph service `official-sanctions-screen`. Receipt: `0x5d66dcbf215aee6ed2e20987d08ba18921cd4aab278277ce0e3c3769b3360ac9`.

| List | Date of list copy |
|---|---|
| UN Security Council | 2026-12-30 |
| UK Sanctions List | 2026-12-23 |
| OFAC SDN | 2026-12-18 |
| Canada SEMA | 2026-12-08 |
| OFAC non-SDN | 2026-11-04 |
| EU consolidated | 2026-10-23 |

- The EU copy is over two months old, which matters for a German payee. Rescreen against a current copy before any release.
- This covers the company name only, not its owners, directors or either wallet. The service itself says a list screen is not legal clearance.

**3. Reference transaction, payer and recipient**
- **Fee payer: not established. Native-transfer recipient: not established**, including whether there is only one.
- Solana Explorer was rate-limited or returned only a loading page. Solscan refused access, and Solana.fm returned no data.
- One Telegraph service reported "not found" on **mainnet**. Two others, asked for devnet, also returned "not found", but one labelled its result plain "solana" and the other named no cluster. A fourth said it does not support devnet. **None of this shows the transaction is missing from devnet.**
- I did not find this signature in the Praman pages I could read. They cite different devnet transactions: `B4GkJP8Y…` in the [Praman Desk README](https://raw.githubusercontent.com/VishAlgoDev/praman-desk/main/README.md) and `4ZBB3wax…` on the [Spend Guard page](https://raw.githubusercontent.com/VishAlgoDev/praman-solana-guard/main/public/index.html). The link between your reference and the Praman demo is therefore unconfirmed.

**4. Payer funds and fees**
- **Test USDC balance and SOL balance: unknown**, because the payer address is unknown.
- The payment needs 1,000 test USDC, which is 1,000,000,000 base units at 6 decimals.
- The base fee is 5,000 lamports (0.000005 SOL) per signature, plus any priority fee. Source: [Solana fee documentation](https://solana.com/docs/core/fees/fee-structure), via search summary.
- The transfer fails if the recipient has no USDC token account ([Circle quickstart](https://developers.circle.com/stablecoins/quickstart-transfer-10-usdc-on-solana.md)). Creating one needs extra SOL for the rent deposit, which I did not quantify.

**5. Token mint**
- `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` is the **Solana devnet USDC address published by the issuer**. Circle says testnet tokens have no financial value. Source: [Circle contract addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses).
- It has **6 decimals**, per Circle's quickstart and [Chainlink's testnet directory](https://docs.chain.link/ccip/directory/testnet/token/USDC).

**6. Token program, Token-2022 restrictions and authorities**
- Circle's quickstart uses the original SPL Token program for this mint. That **suggests** it is not a Token-2022 mint, in which case Token-2022 transfer hooks, transfer fees and permanent delegates would not apply.
- This is an inference, not an on-chain reading. The owner program, mint authority, freeze authority and any extensions are **unconfirmed**.
- The original program also supports a freeze authority, so ruling out Token-2022 would not rule out frozen accounts.

**7. Beneficiary and amount**
- **Amount:** no numerical mismatch. The authorization is only a proposed amount, so it does not show final approval of a payee, wallet or mint.
- **Beneficiary:** Siemens is named, but the wallet would come from an unrelated demo transaction. Receiving SOL there would not show that Siemens controls it. This is an unproven link, not a confirmed mismatch.

## What would change the decision

Reading the transaction would not be enough for RELEASE, because the wallet binding would still be missing.

**To reach RELEASE, all of these are needed:**
1. **Wallet binding:** written confirmation from Siemens Aktiengesellschaft of the exact wallet, checked through an independently sourced contact, plus a signed message from that wallet.
2. **Buyer authorization:** final approval naming the legal entity and LEI, wallet, mint, network and 1,000 USDC.
3. **Transaction:** a devnet `getTransaction` reading showing the fee payer and a single native-transfer recipient.
4. **Balances:** at least 1,000 test USDC in the payer's token account for this mint, enough SOL for all costs, and neither token account frozen.
5. **Mint:** a devnet `getAccountInfo` reading confirming the owner program, 6 decimals, authorities and any extensions.
6. **Screening:** both wallets screened, and Siemens rescreened against current EU and OFAC lists.

**REJECT would apply if** any of these is confirmed:
- The wallet belongs to someone other than Siemens.
- There is a true sanctions match.
- The mint or token program is wrong.
- The final authorization conflicts with the payment.

A confirmed shortfall in funds would also block release until it is fixed.

**Telegraph spend:** $0.07 of the $0.25 limit, across seven paid answers. Only the sanctions screen gave usable evidence. The other six were four transaction lookups and two mint checks: one returned data for an unrelated Ethereum token, and the other read nothing.
