# Sanctions and ownership report: Target Logistics Ltd (fictional)

**Checked:** 30 December 2026, about 13:57–14:00 UTC. Web pages were read then unless another date is given.
**Status:** research for a compliance decision, not a legal opinion. All ownership links to Target are fictional claims, not facts about the real parties.

## 1. Recommendation

**Do not onboard, contract with or pay Target. Hold and escalate to compliance.**

| Question | Finding | Confidence |
|---|---|---|
| Are "Garantex Europe OU" and "Garantex" the same? | Treat them as one sanctioned party. I found no evidence of a second legal entity. | High for sanctions identity; moderate for the declarant's meaning |
| Is Target itself listed? | No name match on the US, UK, EU or UN lists. | High, for name matching only |
| Is the 50% test met? | **Yes, at 60%, if the declaration means two separate 30% blocks.** It is not shown if both lines describe the same 30%. | Conditional |
| Is the declaration reliable? | **No.** The Estonian company was deleted from its register on 20 March 2024, over two years before the declaration. | High |

The hold does not depend on resolving the 60% or 30% question. Even at 30%, a listed party is a declared major shareholder and the rest of the ownership is unverified.

## 2. One entity or two?

**Evidence that they are the same**
- **US:** OFAC's entry is "GARANTEX EUROPE OU", with "GARANTEX" as a strong alias. It gives Estonian registration number 14850239, issued 18 November 2019 ([OFAC entry 36025](https://sanctionssearch.ofac.treas.gov/Details.aspx?id=36025); list updated 18 December 2026).
- **Alias date:** OFAC added that alias on [14 August 2025](https://ofac.treasury.gov/recent-actions/20250814).
- **US Treasury:** it describes Garantex as an exchange originally registered in Estonia ([press release sb0225](https://home.treasury.gov/news/press-releases/sb0225), 14 August 2025).
- **OpenSanctions:** it merges the UK, US and EU entries into [one record](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/) (last processed 25 December 2026). This is a secondary source.

**Remaining doubt**
- "Garantex" is also a trading name. The declarant gave no registration number for it, so it could loosely mean the platform, a successor or an affiliate.
- The Estonian register shows number 14850239 as **Kihonzi Buzhaga OÜ, deleted 20 March 2024**, with Garantex Europe OÜ as a former name ([Estonian register](https://ariregister.rik.ee/eng/company/14850239)).
- A deleted company would not ordinarily be a current shareholder. The claim may be outdated, wrong, or about someone else. I did not research Estonian law on assets left after deletion.

## 3. Share count without double counting

| Reading | Garantex share | Policy result |
|---|---|---|
| **A.** Two separate 30% blocks, one holder | 30% + 30% = **60%** | Met |
| **B.** The same 30% block entered twice | **30%** | Not met on known facts; 30% is unexplained |
| **C.** Two distinct holders, both blocked | **60%** combined | Met |
| **D.** Two distinct holders, only one blocked | **30%** | Not met on known facts |

- Having one holder does not by itself reduce 60% to 30%. What matters is whether the **shares** are the same.
- The declaration adds up to 100% (30 + 30 + 40) only if the blocks are separate. That favours reading A but does not prove it.
- Under B or D, a further 20 percentage points of blocked ownership would reach the threshold. The unscreened 40% holder alone could supply that.
- Garantex's own owners add nothing further. Counting them as well would double count the same shares.

## 4. Sanctions screening

Results come from the "MONEY OWED" screening service on Telegraph. It reported reading all four publishers' lists on 30 December 2026, 13:58–13:59 UTC.

| Party | US (OFAC) | UK | EU | UN |
|---|---|---|---|---|
| Garantex / Garantex Europe OU | **Listed**, 36025 | **Listed**, RUS1421, 4 May 2022 | **Listed**, EU.12747.39, 24 Feb 2025 | No match |
| Sergey Mendeleev | **Listed**, 53078 | **Listed**, RUS3614, 26 May 2026 | No match | No match |
| Aleksandr Mira Serda | **Listed**, 53076 | No match | No match | No match |
| Pavel Karavatsky | **Listed**, 53077 | No match | No match | No match |
| Aleksej Besciokov | No match | No match | No match | No match |
| Irina Chernyavskaya | No match | No match | No match | No match |
| Kihonzi Buzhaga OU (current register name) | No match | No match | No match | No match |
| Target Logistics Ltd (fictional) | No match | No match | No match | No match |
| Example Holdings Ltd (fictional) | No match | No match | No match | No match |

**How far to trust this**
- **US:** confirmed on OFAC's own pages for Garantex, Mendeleev, Mira Serda and Karavatsky.
- **UK:** a second service also found RUS1421, using the list dated 23 December 2026. The official UK entry page did not display its contents to me.
- **EU:** the services disagreed. The second one, using EU data dated 23 October 2026, found no match for "Garantex Europe OU". The likely reason is that the EU entry is named only "Garantex". OpenSanctions corroborates the EU entry number, but I could not open the EU legal text.
- **UN:** two services found no match for Garantex. I discarded a third "UN" service because its answer came from US data. I could not read the UN file directly.
- **Fictional names:** a "no match" has little value, because there is no real identity to clear.
- **Besciokov:** Treasury says he was indicted as a Garantex executive. An indictment is not a sanctions listing.

## 5. Who actually owned Garantex?

This is evidence about the real company. None of it supports a link to Target.

- **Current register:** it shows no shareholders and does not display past beneficial owners of a deleted company. [Inforegister](https://www.inforegister.ee/en/14850239-GARANTEX-EUROPE-OU/) indicates the deletion followed unfiled annual reports.
- **Past shareholders:** the register listed Stanislav Drugalev, Mendeleev and Aleksandr Ntifo-Siao when Drugalev died in February 2021. Chernyavskaya then replaced Mendeleev ([ICIJ](https://www.icij.org/investigations/russia-archive/firm-related-to-sanctioned-crypto-exchange-garantex-is-a-partner-of-moscow-gang-leader-and-has-links-to-kremlin-controlled-rosneft/), 13 March 2024).
- **One person, two names:** ICIJ reports that Ntifo-Siao changed his name to Mira Serda. OFAC lists close variants of the old name as his aliases.
- **US position (August 2025):** Treasury calls Mira Serda and Karavatsky co-owners, and Mendeleev a co-founder. It gives no percentages.
- **Unverified stakes:** a search summary of a [FinTelegram article](https://fintelegram.com/sanctioned-russian-crypto-payment-processor-garantex-still-in-business/) gave Tradingair OÜ 66.67% and Drugalev 33.33%. The page would not open and this differs from ICIJ's account, so I did not rely on it. I did not screen Tradingair or Drugalev.

## 6. Your test policy compared with the actual rules

Your policy blocks listed entities, and entities owned 50% or more in total by blocked persons.

| Regime | Actual rule | Reading A (one holder, 60%) | Reading B (30%) |
|---|---|---|---|
| **US** | 50% or more, direct or indirect, adding all blocked owners together. Control alone does not trigger it ([OFAC FAQs 398–402](https://ofac.treasury.gov/faqs/topic/1521)). | Threshold met | Not shown |
| **UK** | **More than** 50%, or board-appointment rights, or control. Separate holders are **not** simply added together without, for example, a joint arrangement ([OFSI guidance](https://www.gov.uk/government/publications/financial-sanctions-general-guidance/uk-financial-sanctions-general-guidance), updated 15 December 2026). | Threshold met | Not met on ownership; check control |
| **EU** | 50% or more, with listed owners added together; control is assessed separately. This is non-binding guidance ([Akin summary](https://www.akingump.com/en/insights/alerts/eu-publishes-new-best-practices-guidance-including-updated-ownership-test-and-additional-control-guidance); Council original not readable). | Threshold met | Not met on ownership; check control |
| **UN** | No Garantex listing found. I did not research UN ownership rules. | No UN basis found | No UN basis found |

- **Why identity matters in the UK:** one holder with 60% passes the UK test. Two unconnected holders with 30% each would not automatically do so. Your policy and the US rule give the same answer either way.
- **Possible UK change:** the government is [exploring](https://ofsi.blog.gov.uk/2026/02/16/call-for-evidence-on-ownership-and-control-in-financial-sanctions-regulations) "50% or more" and adding holders together (16 February 2026). I found no published outcome.
- **Jurisdiction:** whether US, UK or EU rules apply depends on the people, currency, banks and places involved. None of these were supplied.

## 7. Gaps

**Unverified ownership links**
- Both 30% claims and the 40% claim. No share register, certificates or filings were supplied.
- Example Holdings' owners, controllers and claimed independence.
- Target's directors, voting rights and control arrangements.

**Alias risk**
- Screen for: Garantex, Garantex Europe OU/OÜ, Kihonzi Buzhaga OÜ, ГАРАНТЕКС, Mira Serda and Ntifo-Siao/Ntifo Siaw.
- Searching only the current register name produced **no match** on any of the four lists. Always screen registration number 14850239 too.
- Grinex, which OFAC lists as linked to Garantex, is not the same legal entity. Do not merge the two.

**Regimes outside your request**
- OpenSanctions also shows Garantex listings in Switzerland, Japan, New Zealand and Ukraine, and an Australian listing for Mendeleev. I did not check these at source.
- One service found no match for "Garantex Europe OU" on Canada's list dated 8 December 2026.
- US FinCEN [proposed a funds-transfer measure](https://www.federalregister.gov/documents/2026/10/05/2026-20371/proposal-of-special-measure-prohibiting-the-transmittal-of-funds-regarding-transactions-involving) on A7 Network sub-agents on 5 October 2026. Search results tie that network to Garantex.

## 8. Next steps

1. Keep the hold in place. Make no payments and release no goods.
2. Obtain Target's certified share register as at 28 November 2026, with share numbers for each 30% block. This decides between 60% and 30%.
3. Ask the declarant for the registration number, country and proof of existence of each "Garantex", and an explanation of how a deleted company holds shares.
4. Identify and screen Example Holdings' ultimate owners, plus Target's directors and controllers.
5. Have sanctions counsel confirm which regimes apply, and whether any freezing or reporting duty arises if assets are already held.

**When to revisit:** only if certified records show Garantex has no current interest, blocked ownership is below 50%, there is no blocked control, and the other owners are cleared. If 60% is confirmed, reject under the policy. A later sale of the stake should not lift the hold automatically, because OFAC says property already blocked can stay blocked.

**Research cost:** $0.11 of the $0.25 Telegraph budget (11 questions at $0.01).
