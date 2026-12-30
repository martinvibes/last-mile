# Counterparty sanctions report: Target Logistics Ltd (fictional)

**Issued 30 December 2026.** Sources were read that day, about 14:02–14:07 UTC, unless stated. This is research, not a legal opinion. All ownership links to Target Logistics are fictional claims, not facts about the real parties.

## Recommendation: do not onboard, pay or contract; escalate to sanctions counsel

- **Same entity or distinct?** Treat "Garantex Europe OU" and "Garantex" as one party. OFAC lists "GARANTEX" as a strong alias of Garantex Europe OU, and I found no separately registered company called "Garantex".
- **Is the test policy met?** Yes, if the declaration is taken as written: 30% + 30% = **60%** claimed for one listed party. If both lines describe the same 30% block, the figure is **30%** and the ownership limb is not met on current evidence.
- **Is Target Logistics itself listed?** No match was found, so any block comes from the ownership limb.
- **Is the declaration reliable?** No. The Estonian company was deleted from the register on 20 March 2024, over two years before the declaration. Neither 60% nor 30% is verified.

The hold applies in both cases, because a listed party is a claimed shareholder even at 30%.

## 1. Identity

| Evidence | Finding | Source |
|---|---|---|
| US listing | GARANTEX EUROPE OU, strong a.k.a. GARANTEX, Estonian no. 14850239 | [OFAC entry 36025](https://sanctionssearch.ofac.treas.gov/Details.aspx?id=36025), SDN list updated 18 Dec 2026 |
| Company register | No. 14850239, registered 18 Nov 2019 as Garantex Europe OÜ, later **Kihonzi Buzhaga OÜ**; **deleted 20 Mar 2024** | [Estonian Business Register](https://ariregister.rik.ee/eng/company/14850239) |
| Reason for deletion | Annual report not submitted | [Inforegister](https://www.inforegister.ee/en/14850239-GARANTEX-EUROPE-OU/) |
| Other aliases | ГАРАНТЕКС, Kikhonzi bazkhaha OU | [OpenSanctions](https://www.opensanctions.org/entities/NK-XQyqxmZPMezqQiDeHoGQjf/), processed 25 Dec 2026 |

**Remaining doubt:** the EU lists the name "Garantex", and an [aggregator copy](https://www.opensanctions.org/statements/NK-XQyqxmZPMezqQiDeHoGQjf/?offset=0) describes it as registered in Moscow. I could not open the EU legal text to check for a registration number. The exchange may therefore have operated through more than the Estonian company.

**Grinex** is a separately listed successor exchange, not an alias of Garantex.

## 2. Ownership evidence

**Target Logistics (fictional).** The only evidence is the 28 November 2026 declaration. No share register, certificates or filings were supplied.

| Reading of the declaration | Listed-party share | Ownership limb |
|---|---|---|
| A. Two separate 30% blocks, one holder | 60% | **Met** |
| B. The same 30% block entered twice | 30%, with another 30% unexplained | **Not met** on current evidence |
| C. Two different holders, both listed | 60% combined | **Met** |
| D. Two different holders, only one listed | 30% | **Not met** on current evidence |

Reading A fits best, because 30 + 30 + 40 = 100%. That is arithmetic, not proof. Under B or D, another 20% held by blocked persons would meet the threshold.

**Garantex Europe OU (real).** Sources conflict, and I found no reliable current percentages:
- [ICIJ, 13 Mar 2024](https://www.icij.org/investigations/russia-archive/firm-related-to-sanctioned-crypto-exchange-garantex-is-a-partner-of-moscow-gang-leader-and-has-links-to-kremlin-controlled-rosneft/) says the register showed Stanislav Drugalev, Sergey Mendeleev and Aleksandr Ntifo-Siao as main shareholders when Drugalev died in February 2021. Irina Chernyavskaya then replaced Mendeleev.
- [US Treasury, 14 Aug 2025](https://home.treasury.gov/news/press-releases/sb0225) calls Aleksandr Mira Serda and Pavel Karavatsky "co-owners", without percentages.
- [FinTelegram](https://fintelegram.com/sanctioned-russian-crypto-payment-processor-garantex-still-in-business/) reports Tradingair OÜ at 66.67% and Drugalev at 33.33%. I saw this only in a search summary because the page was blocked.
- The register shows no shareholders and does not display beneficial-owner history for deleted companies.

**Example Holdings Ltd (fictional).** No owners, directors or registration details were supplied. "Unrelated" is only the declarant's word.

## 3. Screening results

| Party | US | UK | EU | UN |
|---|---|---|---|---|
| Garantex Europe OU / Garantex | **Listed**, 5 Apr 2022; re-designated 14 Aug 2025 | **Listed**, RUS1421, 4 May 2022 | **Listed**, EU.12747.39, 24 Feb 2025 | No match |
| Sergey Mendeleev | **Listed**, 53078 | **Listed**, RUS3614, 26 May 2026 | No match | No match |
| Aleksandr Mira Serda (formerly Ntifo-Siao / Ntifo Siaw) | **Listed**, 53076 | No match | No match | No match |
| Pavel Karavatsky | **Listed**, 53077 | No match | No match | No match |
| Aleksej Besciokov (indicted executive) | No match | No match | No match | No match |
| Irina Chernyavskaya | No match | No match | No match | No match |
| Tradingair OÜ | No match | No match | No match | No match |
| Target Logistics Ltd | No match | No match | No match | No match |
| Example Holdings Ltd | No match | No match | No match | No match |

**Sources:** The table comes from the MONEY OWED screening service on Telegraph, which reported reading all four lists on 30 December 2026. I checked these results elsewhere:
- **US:** the Garantex entry on OFAC's site, and the three individuals in the [Federal Register notice, 18 Aug 2025](https://www.govinfo.gov/content/pkg/FR-2025-08-18/html/2025-15668.htm).
- **UK and EU, Garantex:** the listing dates match [OpenSanctions](https://www.opensanctions.org/entities/NK-ddgkduLoXLMdkW59mNmsKB/adjacent/sanctions/). I did not open the official entries.
- **UK, Mendeleev:** a search summary of the [UK notice, 26 May 2026](https://assets.publishing.service.gov.uk/media/6a2a9de71f6fa5c3377e5da7/Sanctions_Notice_Russia_26_May_2026.pdf) supports the listing, but not the reference number.

**Limits:**
- **Conflicting result:** a second service, AsuraProof, returned "clear" for both Garantex names. OFAC's own entry contradicts this, so I disregarded its "clear" results.
- **UN:** the "no match" results rest on one service. I could read only part of the [UN file generated 30 Dec 2026](https://scsanctions.un.org/resources/xml/en/consolidated.xml).
- **Name-only checks:** "no match" is not clearance. Chernyavskaya was screened without a date of birth, and a fictional company's name proves little.
- **Not screened:** Drugalev, who is reported dead.

## 4. Test policy compared with actual rules

| Regime | Ownership test | Two 30% blocks, one holder | One 30% block |
|---|---|---|---|
| **Test policy** | Listed, or at least 50% in aggregate | Met | Not met |
| **US** | [50% or more, aggregated](https://ofac.treasury.gov/faqs/topic/1521); ownership only, not control | Would be treated as blocked | Not blocked by this rule; dealings involving the blocked holder remain restricted |
| **UK** | More than 50%, or control; separate holders [generally not aggregated](https://www.gov.uk/government/publications/uk-financial-sanctions-faqs/uk-financial-sanctions-faqs) (updated 24 Nov 2026) | Ownership test met by one holder at 60% | Not met on ownership; control still needs checking |
| **EU** | [50% or more, aggregated](https://eu-sanctions-compliance-helpdesk.europa.eu/why-ownership-and-control-important_en), or control | Ownership test met | Not met on ownership; control still needs checking |
| **UN** | I found no UN source setting a general 50% test | No UN-listed holder found | Same |

**Identity matters most in the UK.** Two genuinely separate 30% holders would not normally be added together there without a joint arrangement or control. The US, EU and test policy would add them if both were listed.

## 5. Unverified points and missing regimes

- **Ownership links:** all three claimed holdings in Target Logistics are unverified.
- **Deleted shareholder:** the declaration does not explain how a company deleted in 2024 holds shares in November 2026. The holding could be outdated, misnamed, held by a nominee or successor, or false.
- **Control:** no evidence was supplied on directors, voting rights, vetoes or nominees. The UK and EU tests need this.
- **Other listings:** OpenSanctions also shows Garantex listed by Switzerland, Ukraine, Japan, New Zealand, France, Belgium and Monaco.
- **Not checked:** Canada, Australia and export-control lists.
- **UK list change:** the [UK Sanctions List](https://www.gov.uk/guidance/uk-sanctions) has been the only current UK source since 28 January 2026. Screening against the old OFSI list would miss Mendeleev.

## 6. Before any reconsideration

1. Get Target Logistics' certified share register, share certificates with numbers, and beneficial-ownership filings. This settles 60% versus 30%.
2. Get a written explanation of why "Garantex" appears twice, with a registration number for each holder and an account of the 2024 deletion.
3. Get Example Holdings' full ownership and directors, then screen them with dates of birth.
4. Get voting, board-appointment, nominee and funding agreements for the control tests.
5. Recheck the official UK, EU and UN entries directly on the decision date.
6. Ask counsel about any funds, goods or contracts already held, including freezing and reporting duties. Do not return funds or restructure the holding first.

**What would change this advice:** reliable proof that no listed party holds or controls any interest. Proof of a single 30% block would change the policy result, but would not make the counterparty safe to onboard.

**Telegraph spend:** $0.17 of the $0.25 limit, with no question above $0.02.
