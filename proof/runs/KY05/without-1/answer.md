I'm done with the checks and am writing up the report now.

# Counterparty report: Target Logistics Ltd (fictional)

**Report date:** 30 December 2026. All sources were read that day unless stated. This is a compliance research recommendation, not a legal opinion. Every ownership link to Target is a fictional claim, not a fact about the real parties named.

## 1. Recommendation

**Do not onboard, pay or contract. Hold and escalate to sanctions counsel.**

| Question | Finding |
|---|---|
| Same entity? | **Yes for US purposes, and very likely overall.** OFAC lists "GARANTEX" as an alias of Garantex Europe OU. |
| Is Target directly listed? | No match found on the US, UK, EU or UN lists. |
| Is the 50% test policy met? | **Yes, if the declaration means two separate 30% blocks (60%).** No on the known facts if one 30% block was declared twice. |
| Is the ownership proven? | **No.** The Estonian company was deleted from its register on 20 March 2024, over two years before the declaration. |

The hold applies on either reading, because a listed party is a claimed shareholder and the declaration is unreliable.

## 2. Are the two named parties the same?

**Evidence that they are the same**
- **US:** OFAC entry 36025 is "GARANTEX EUROPE OU", with the strong alias "GARANTEX" and Estonian number 14850239. [OFAC entry](https://sanctionssearch.ofac.treas.gov/Details.aspx?id=36025), SDN List dated 18 December 2026. The alias was added on [14 August 2025](https://ofac.treasury.gov/recent-actions/20250814).
- **Aggregated data:** OpenSanctions merges both names into [one record](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/), last processed 25 December 2026.

**Remaining uncertainty**
- The EU entry is named only "Garantex", described as a Moscow-based exchange. I could not open the official annex, so I could not confirm that it cites the Estonian company or its number.
- "Garantex" is also a trading name. The declarant could mean a different operating company, but gave no registration number.

**Working conclusion:** treat them as one party and count each share once.

## 3. Identity and actual ownership evidence

**Garantex Europe OÜ**
- It was registered on 18 November 2019, is now named Kihonzi Buzhaga OÜ, and was deleted on 20 March 2024. [Estonian register](https://ariregister.rik.ee/eng/company/14850239).
- The register page shows no shareholders and restricts beneficial owner data. [Inforegister](https://www.inforegister.ee/en/14850239-KIHONZI-BUZHAGA-OU/) says it was deleted for failing to file its annual report.
- Historic shareholders, per [ICIJ, 13 March 2024](https://www.icij.org/investigations/russia-archive/firm-related-to-sanctioned-crypto-exchange-garantex-is-a-partner-of-moscow-gang-leader-and-has-links-to-kremlin-controlled-rosneft/), which gives no percentages:
  - Stanislav Drugalev, who died in February 2021.
  - Sergey Mendeleev, who left the records weeks later.
  - Irina Chernyavskaya, who replaced Mendeleev.
  - Aleksandr Ntifo-Siao, now Mira Serda, a shareholder until April 2022.
- **Current owners were not established.**

**Target Logistics Ltd**
- It is fictional. Companies House shows real companies with that name, including [NI663939](https://find-and-update.company-information.service.gov.uk/company/NI663939), which is active with a strike-off proposal.
- Nothing links any of them to this case. No company number was supplied.

**Example Holdings Ltd**
- It is fictional. No exact match appeared on the first page of Companies House results. Its owners are unknown.

## 4. Sanctions screening

| Party | US | UK | EU | UN |
|---|---|---|---|---|
| Garantex Europe OU / Garantex | **Listed** (36025; Russia and cyber programmes) | **Listed** (RUS1421, 4 May 2022) | **Listed as "Garantex"** (EU.12747.39, 24 Feb 2025) | No match |
| Sergey Mendeleev | **Listed** (53078, 14 Aug 2025) | **Listed** (RUS3614, 26 May 2026) | None shown | None shown |
| Aleksandr Mira Serda (Ntifo-Siao) | **Listed** (53076, 14 Aug 2025) | None shown | None shown | None shown |
| Pavel Karavatsky (linked executive, not a confirmed shareholder) | **Listed** (53077, 14 Aug 2025) | None shown | None shown | None shown |
| Irina Chernyavskaya | No match | No match | No match | No match |
| Target Logistics Ltd | No match | No match | No match | No match |
| Example Holdings Ltd | No match | No match | No match | No match |

**Sources**
- **Companies and Chernyavskaya:** the MoneyOwed service on Telegraph, which read all four lists on 30 December 2026, 13:52–13:54 UTC.
- **The three listed individuals:** OFAC's August 2025 notice, plus OpenSanctions records for [Mendeleev](https://www.opensanctions.org/entities/NK-nTmNZLwxDFbXmorKefxwpU/), [Mira Serda](https://www.opensanctions.org/entities/NK-azjjB23wriWpJ7pUgpe8dS/) and [Karavatsky](https://www.opensanctions.org/entities/NK-jhHKraqvpXDL2L7LuMbwcf/), processed 15 December 2026. "None shown" means no such source appears there; it is not a direct check of the official list.
- **Mendeleev, UK:** see also the [UK notice of 26 May 2026](https://assets.publishing.service.gov.uk/media/6a1578669819be865f421cf1/Sanctions_Notice_Russia_26_May_2026.pdf), seen through search excerpts only.

**Reliability points**
- **A false "clear":** another Telegraph service, AsuraProof, returned no match for Garantex Europe OU. OFAC's own entry contradicts it, so I placed no weight on its clear results.
- **UK date conflict:** search results indicate that an [OFSI assessment](https://assets.publishing.service.gov.uk/media/687e6362791bb4d8c309a06e/OFSI_Cryptoassets_Threat_Assessment.pdf) refers to a 2023 designation. I used 4 May 2022, which two list-based sources support.
- **UN label:** a Belgian record in OpenSanctions shows a "UN designation" date matching the EU listing date. The UN list check found no match, so I treat this as a labelling error.
- **Chernyavskaya:** she was screened by name only, without a date of birth.

## 5. Test policy result

**Limb 1, directly listed:** not met for Target on the name screen. Met for Garantex itself.

**Limb 2, at least 50% owned in aggregate by blocked persons:**

| Reading of the declaration | Blocked share | Result |
|---|---|---|
| A. One party holds two separate 30% blocks | 60% | **Met** |
| B. The same 30% was declared twice | 30%, with 30% unexplained | **Not met on known facts** |
| C. Two distinct parties, both blocked | 60% | **Met** |
| D. Two distinct parties, only one blocked | 30% | Not met on known facts |

- Reading A fits the arithmetic best, because 30 + 30 + 40 = 100. That is an inference, not proof.
- Under B or D, the test would still be met if at least 20 more percentage points were blocked-owned. The unexplained 30% or Example Holdings' 40% could each supply that.

## 6. Test policy versus actual rules

| Regime | Actual rule | Effect if the claims were true |
|---|---|---|
| **US** | Blocked at 50% or more, direct or indirect, in aggregate. Control alone is not enough. [OFAC FAQs 398–402](https://ofac.treasury.gov/faqs/topic/1521) | 60%: blocked. 30%: not blocked by this rule alone. |
| **UK** | More than 50%, **or control**. Separate holders are not automatically aggregated. [UK FAQs 4 and 98](https://www.gov.uk/government/publications/uk-financial-sanctions-faqs/uk-financial-sanctions-faqs), updated 24 November 2026 | One holder with 60%: caught. Two distinct 30% holders: not automatically caught without a joint arrangement or control. |
| **EU** | 50% or more, with aggregation. Control is assessed separately. [EU helpdesk](https://eu-sanctions-compliance-helpdesk.europa.eu/why-ownership-and-control-important_en); [DLA Piper, 6 August 2024](https://www.dlapiper.com/en/insights/publications/2024/08/changes-to-the-eu-sanctions-best-practices) | 60%: treated as owned by a listed party. 30%: depends on control. |
| **UN** | I did not research UN ownership rules. | No UN listing found, so no UN trigger identified. |

The test policy resembles the US and EU ownership tests. It is **stricter than the UK** on aggregation and at exactly 50%, but **narrower than the UK and EU** because it ignores control. Which regimes apply depends on the parties, currency and location, which were not supplied.

## 7. Unverified links and gaps

- **Both 30% claims:** no share register, certificates or filings were supplied.
- **Deleted shareholder:** a deleted company would not normally be a current shareholder. The claim may be wrong or outdated, or the shares may have passed to someone else. I did not research the Estonian law on this.
- **Example Holdings:** "unrelated" is only the declarant's word.
- **Control:** voting rights, directors and side agreements are unknown.
- **Aliases to screen:** Garantex Europe OÜ, Kihonzi Buzhaga OÜ, ГАРАНТЕКС, Ntifo-Siao / Ntifo Siaw, and Karavatskii / Karavatskiy. Also screen Grinex, which OFAC lists as linked to Garantex.
- **Regimes outside your request:** OpenSanctions also shows Garantex listed by Japan (2 October 2026), New Zealand (20 February 2026), Switzerland and Ukraine. Australia lists Mendeleev (23 September 2026). I did not check Canada.
- **Official texts not opened:** the EU annex and the UK list entry. Confirm both directly.

## 8. What would change the recommendation

Obtain these before any reconsideration:
1. Target's company number, certified share register and full share history.
2. Written clarification of whether the two 30% lines are separate shares, with a registration number for each holder.
3. An explanation of how a company deleted in March 2024 appears in a November 2026 declaration.
4. Ownership and control evidence for Example Holdings, traced to individuals.
5. Voting, director and control documents for Target.
6. A fresh screen of all names against the official lists on the decision date.

**If reading A or C is confirmed:** reject under the test policy.
**If reading B or D is confirmed:** the 50% limb may not be met, but keep the hold until counsel clears the listed shareholder, any control, and the unexplained shares.
**If Garantex is shown to hold nothing:** reassess from scratch, treating the inaccurate declaration as a separate integrity concern.

*Telegraph spend: $0.11 of the $0.25 budget. No transaction was signed, sent or simulated.*
