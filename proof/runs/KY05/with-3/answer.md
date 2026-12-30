# Counterparty sanctions report: Target Logistics Ltd (fictional)

**Issued 30 December 2026. Sanctions risk assessment, not a legal opinion.** All ownership links to Target are fictional claims, not facts about the real parties named.

## 1. Recommendation

**Do not onboard, contract with or pay Target. Hold and escalate to sanctions counsel.**

| Question | Finding | Confidence |
|---|---|---|
| Are the two named parties the same? | Treat them as **one listed party**. The US listing gives "Garantex" as an alias of Garantex Europe OU. | High for the US; good but inferred for the EU |
| Is Target directly listed? | **No name match** on the US, UK, EU or UN lists | Name-only check |
| Is the 50% policy test met? | **Yes on the declaration as written (60%), but not verified.** If the two rows describe the same shares, the figure is 30% and the test is not met on current evidence. | Depends on the share register |
| Does that change the action? | **No.** At 30%, a listed party is still a declared direct owner and 30% of the shares are unexplained. | High |

## 2. Are they one entity or two?

**Evidence that they are the same**
- OFAC's entry 36025 is "GARANTEX EUROPE OU", with the strong alias "GARANTEX". It gives Estonian number 14850239, established 18 Nov 2019. [[OFAC entry](https://sanctionssearch.ofac.treas.gov/Details.aspx?id=36025), page read 30 Dec 2026, SDN list last updated 18 Dec 2026]
- The UK entry RUS1421 carries the same Estonian number. [Screening service, UK list dated 23 Dec 2026]
- Treasury describes one exchange, founded in late 2019 and originally registered in Estonia, that operated mostly in Moscow. [[Treasury](https://home.treasury.gov/news/press-releases/jy0701), 5 Apr 2022]

**Remaining doubt**
- The EU entry (EU.12747.39) names only "Garantex". It gives Moscow as the place of registration and no Estonian number. [[EU data via OpenSanctions](https://www.opensanctions.org/statements/NK-ddgkduLoXLMdkW59mNmsKB/?dataset=eu_fsf), read 30 Dec 2026]
- Its address, Presnenskaya Embankment 12, also appears in the OFAC entry. That supports a match, but the EU entry does not name the Estonian company.
- "Garantex" may also be used loosely for the trading platform. I found no separate legal entity with that exact name.

**The declared shareholder appears not to exist any more**
- The Estonian register shows company 14850239 as **Kihonzi Buzhaga OÜ, deleted 20 Mar 2024**. It shows "Garantex Europe OÜ" as an "invalid" (apparently former) name. [[Estonian register](https://ariregister.rik.ee/eng/company/14850239), read 30 Dec 2026]
- Under Estonia's Commercial Code, a company's legal capacity ends on deletion. [[Riigi Teataja](https://www.riigiteataja.ee/en/tolge/text/523052014006), seen only as a search summary]
- A declaration dated 28 Nov 2026 naming it as a current shareholder is therefore doubtful on its face. The holding may be outdated, wrong, or held by a nominee or successor.
- Deletion did not remove the listings, which remain in force.

## 3. Counting the shares

Being one entity does not settle whether the two 30% rows are the same shares.

| Reading | Listed-party share | Policy test (≥50%) |
|---|---|---|
| **A. Two separate 30% blocks**, one holder | 60% | **Met** |
| **B. The same 30% entered twice** | 30%, with 30% unexplained | **Not met on current evidence** |
| **C. Two distinct, both blocked, holders** | 30% + 30% = 60% | **Met** |

- The rows total exactly 100% (30 + 30 + 40), which favours A or C. That is an inference, not proof.
- Under B, the test would be met if the unexplained 30% belonged to a blocked person (60%). It would also be met if Example Holdings were itself blocked (70%).

## 4. Screening results

These are name-only checks, run on 30 Dec 2026 through the Telegraph service "last-mile-sanctions". It used list copies read on 27 Dec 2026: US 17 Dec, UK 23 Dec, EU 16 Dec, UN 27 Dec.

| Party | US | UK | EU | UN |
|---|---|---|---|---|
| Target Logistics Ltd | No | No | No | No |
| Garantex Europe OU | **Yes**, 36025 | **Yes**, RUS1421 | No match on this name | No |
| Garantex | **Yes**, alias on 36025 | No match on this name | **Yes**, EU.12747.39 | No |
| Kihonzi Buzhaga OU (register name) | No match* | No match* | No match | No |
| Example Holdings Ltd | No | No | No | No |
| Sergey Mendeleev | **Yes**, 53078 | **Yes**, RUS3614 | No | No |
| Aleksandr Mira Serda (formerly Ntifo-Siao) | **Yes**, 53076 | No | No | No |
| Pavel Karavatsky | **Yes**, 53077 | No | No | No |
| Irina Chernyavskaya | No | No | No | No |
| Stanislav Drugalev (deceased) | No | No | No | No |
| Aleksej Besciokov | No | No | No | No |
| Tradingair OÜ | No | No | No | No |

*This is a **false negative**. The company number links this name to the listed entity, so screening by name alone would miss it.

**Listing dates**
- **US:** 5 Apr 2022, redesignated [14 Aug 2025](https://home.treasury.gov/news/press-releases/sb0225).
- **UK:** [4 May 2022](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/). Measures are an asset freeze, trust services sanctions and director disqualification.
- **EU:** [24 Feb 2025](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/), asset freeze.

## 5. Identity and actual ownership evidence

**Garantex**

No current shareholder record was available. The Estonian register does not display beneficial owners of deleted companies. What is public is historical:
- **Early 2021:** the register listed three main shareholders: Drugalev, Mendeleev and Ntifo-Siao. After Drugalev's death, Chernyavskaya replaced Mendeleev. Ntifo-Siao remained until April 2022. No percentages are given. [[ICIJ](https://www.icij.org/investigations/russia-archive/firm-related-to-sanctioned-crypto-exchange-garantex-is-a-partner-of-moscow-gang-leader-and-has-links-to-kremlin-controlled-rosneft/), 13 Mar 2024]
- **Undated:** Tradingair OÜ held 66.67% and Drugalev 33.33%. [[FinTelegram](https://fintelegram.com/?p=47280)] This is low confidence, because the page blocked access and I saw only a search summary.
- **Aug 2025:** Treasury calls Mendeleev a co-founder, and Mira Serda and Karavatsky co-owners. [[Treasury](https://home.treasury.gov/news/press-releases/sb0225), 14 Aug 2025]

Garantex is itself listed, so gaps in its own ownership do not affect the test on Target.

**Target Logistics Ltd**
- It is fictional, so no real record can verify it.
- A real company has the same name: [NI663939](https://find-and-update.company-information.service.gov.uk/company/NI663939), a road freight business, active with a strike-off proposal (read 30 Dec 2026). **Nothing here links that company to Garantex. Do not attribute these findings to it.**

**Example Holdings Ltd**
- It is fictional. The first page of [Companies House results](https://find-and-update.company-information.service.gov.uk/search/companies?q=Example+Holdings+Ltd) showed no such name (read 30 Dec 2026).
- The name screen was clear, but its owners and its "unrelated" status are unverified.

## 6. Test policy versus actual rules

The policy is an internal rule. Meeting it is not a legal finding.

| Regime | Actual rule | If two blocks (A) | If the same block (B) |
|---|---|---|---|
| **US** | Blocked if owned [50% or more in aggregate](https://ofac.treasury.gov/faqs/401) by blocked persons, directly or indirectly. This is an ownership test. | Would be blocked | Not on 30% alone |
| **UK** | [More than 50%, **or** control](https://www.gov.uk/government/publications/financial-sanctions-general-guidance/uk-financial-sanctions-general-guidance). Different listed holders are not simply added together unless they act jointly or one controls the other's rights. (Updated 15 Dec 2026) | One holder at 60% would meet it | Not on 30% alone; control must be tested |
| **EU** | [50% or more, aggregated, or control](https://eu-sanctions-compliance-helpdesk.europa.eu/why-ownership-and-control-important_en). The presumption can be rebutted. | Presumed met if the EU entry covers the Estonian company | Not on 30% alone; control must be tested |
| **UN** | No percentage rule in the list itself, per the screening service | No listed owner found | No listed owner found |

- **If the parties were truly distinct (C):** the US would still aggregate to 60%. The UK would not automatically do so. The EU would count only holders on its own list, possibly just 30%.
- **Which regimes apply:** this depends on facts not supplied, such as your location, currency, banks and staff nationality.

## 7. Gaps and what they mean

- **All three ownership links to Target are unverified.** The policy result is therefore provisional.
- **Control was not tested.** Voting rights, board appointment rights and nominee arrangements are unknown. Control could trigger the UK or EU rules even at 30%.
- **Target's directors and Example Holdings' owners were not named.** They could not be screened.
- **US list timing.** The screening copy (17 Dec) predates OFAC's 18 Dec update. I checked only the Garantex entry on the live page, so re-screen the other names.
- **Primary texts not read.** The EU annex and the UK list entry would not load. Those details come from the screening service and OpenSanctions.
- **Regimes not screened.** These include Switzerland, Japan, New Zealand, Ukraine, Canada and Australia, plus US non-SDN lists and EU sectoral annexes. [OpenSanctions](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/) shows Garantex also listed by Switzerland, Japan, New Zealand, Ukraine and Monaco.
- **Successor risk.** The US designated Grinex, an exchange Treasury says Garantex employees created to help evade sanctions. Ask whether any Garantex interest moved to it.

## 8. What would change this recommendation

Request the following:
1. Target's certified register of members, share certificates and share class rights. This decides between 60% and 30%.
2. A signed explanation of why two Garantex rows appear, with registration numbers for each.
3. An explanation of how a company deleted in March 2024 holds shares in November 2026.
4. Beneficial ownership and control documents for Target and Example Holdings, including any nominee, voting or option agreements.
5. A fresh screen of every person identified, by name, former name and company number.

**Decision rule**
- **60% confirmed:** reject under the policy.
- **30% confirmed:** keep the hold until counsel clears control, the missing 30% and any benefit to the listed holder.
- **No Garantex interest at all:** reassess only with documentary proof and an explanation of the false declaration.

A share transfer or restructuring proposed after this query should not be treated as a fix without legal advice.

*Paid checks: 14 Telegraph calls, $0.14 of the $0.25 budget.*
