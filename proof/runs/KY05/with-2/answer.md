# Counterparty sanctions assessment: Target Logistics Ltd (fictional)

**Report date:** 30 December 2026. **Declaration assessed:** 28 November 2026. This is a due-diligence recommendation, not a legal opinion. Every ownership link to Target is a fictional claim, not a fact about any real party.

## 1. Recommendation

**Do not onboard, contract with or pay Target Logistics Ltd. Hold and escalate to sanctions counsel.**

| Question | Finding | Confidence |
|---|---|---|
| Are "Garantex Europe OU" and "Garantex" the same entity? | Treat as **one listed party**. OFAC lists both names in one entry, and I found no separate company called "Garantex". | High for US and UK, moderate to high for EU |
| Is Target itself listed? | No name match on the US, UK, EU or UN lists | Moderate (name-only check) |
| Is the 50% limb of the test policy met? | **Yes at 60%, if the two 30% lines are different shares. Not shown at 30%, if they are the same shares declared twice.** | The declaration does not say which |
| Is the counterparty cleared? | **No, on either reading** | High |

The same entity can hold two separate share blocks. Finding one entity therefore does not by itself reduce 60% to 30%. Only the share register can settle that.

## 2. Are the two named parties one entity?

**Evidence that they are the same**
- **US:** OFAC entry 36025 is "GARANTEX EUROPE OU", with "GARANTEX" as a strong alias. It gives Estonian registration number 14850239, issued 18 November 2019, and addresses in Tallinn, Moscow and St Petersburg. [OFAC entry](https://sanctionssearch.ofac.treas.gov/Details.aspx?id=36025), SDN list updated 18 December 2026, read 30 December 2026.
- **US Treasury** uses "Garantex" as shorthand for Garantex Europe OU. It says the exchange was originally registered in Estonia but operates mainly from Moscow and St Petersburg. [Treasury release](https://home.treasury.gov/news/press-releases/sb0225), action dated 14 August 2025.
- **UK:** Entry RUS1421 has the same registration number. OpenSanctions shows "GARANTEX" as an alias in the UK data. [OpenSanctions](https://www.opensanctions.org/statements/NK-XQyqxmZPMezqQiDeHoGQjf/?offset=0), read 30 December 2026.
- **EU:** Entry EU.12747.39 is named only "Garantex". OpenSanctions links it to the same entity and shows both Moscow and Tallinn addresses. I could not open the Official Journal text, so this link rests on a secondary source.

**A serious problem with the declaration**
- The Estonian register shows company 14850239 as **Kihonzi Buzhaga OÜ**, with "Garantex Europe OÜ" as an earlier, no longer valid name.
- Its status is **deleted on 20 March 2024**, about 32 months before the declaration. [Estonian Business Register](https://ariregister.rik.ee/eng/company/14850239), read 30 December 2026.
- A deleted company being declared as a current shareholder is a major red flag. The declaration may be wrong or outdated, or may refer to someone else.
- Deletion does not remove the sanctions listings, which remain in place.

## 3. Identity and ownership evidence

| Party | Identity evidence | Ownership evidence |
|---|---|---|
| Target Logistics Ltd | Fictional, with no company number supplied. A real company with the same name exists (NI663939), as do dissolved ones. **None should be linked to this case.** [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=target+logistics+ltd), read 30 December 2026 | Declaration only |
| Garantex Europe OU / Garantex | See section 2. No match in the global LEI register, which is not evidence of non-existence | See below |
| Example Holdings Ltd | Fictional. No such name on the first page of [Companies House results](https://find-and-update.company-information.service.gov.uk/search/companies?q=example+holdings+ltd), read 30 December 2026 | Owners and controllers unknown. "Unrelated" is unverified |

**Real ownership of Garantex (background only)**
- Treasury (August 2025) calls Aleksandr Mira Serda and Pavel Karavatsky co-owners and Sergey Mendeleev a co-founder. It gives no percentages.
- ICIJ says the Estonian register once listed Stanislav Drugalev, Mendeleev and Aleksandr Ntifo-Siao as main shareholders. After Drugalev died in 2021, Irina Chernyavskaya replaced Mendeleev. ICIJ describes her as Karavatsky's partner. [ICIJ](https://www.icij.org/investigations/russia-archive/firm-related-to-sanctioned-crypto-exchange-garantex-is-a-partner-of-moscow-gang-leader-and-has-links-to-kremlin-controlled-rosneft/), 13 March 2024.
- FinTelegram reports direct holders as Tradingair OÜ (66.67%) and Drugalev (33.33%). I saw this only in a search summary because [the page](https://fintelegram.com/sanctioned-russian-crypto-payment-processor-garantex-still-in-business/) was blocked. Treat it as unverified.
- The register does not show the beneficial-owner history of deleted companies.

None of these sources supports a real Garantex stake in Target.

## 4. Sanctions screening

Screened through Last Mile Sanctions Screening (via Telegraph) on 30 December 2026, using list copies read on 27 December. List dates: US 17 December, UK 23 December, EU 16 December and UN 27 December 2026.

| Name | US (OFAC SDN) | UK | EU | UN |
|---|---|---|---|---|
| Garantex Europe OU / Garantex | **Listed**, 36025 | **Listed**, RUS1421: asset freeze, trust services, director disqualification | **Listed**, EU.12747.39: asset freeze | No match |
| Sergey Mendeleev (born 2 Nov 1976) | **Listed**, 53078 | **Listed**, RUS3614 | No match | No match |
| Aleksandr Mira Serda, also known as Ntifo-Siao (born 31 May 1984) | **Listed**, 53076 | No match | No match | No match |
| Pavel Karavatsky (born 25 Jan 1983) | **Listed**, 53077 | No match | No match | No match |
| Irina Chernyavskaya | No match | No match | No match | No match |
| Stanislav Drugalev (reported deceased) | No match | No match | No match | No match |
| Aleksej Besciokov (Garantex executive, per Treasury) | No match | No match | No match | No match |
| Tradingair OÜ | No match | No match | No match | No match |
| Target Logistics Ltd | No match | No match | No match | No match |
| Example Holdings Ltd | No match | No match | No match | No match |

**Listing dates**
- **US:** 5 April 2022, redesignated 14 August 2025.
- **UK:** Reported as 4 May 2022. This comes from search summaries, and I did not confirm it on the official entry.
- **EU:** 24 February 2025, in the [16th package](https://www.trmlabs.com/resources/blog/eu-includes-crypto-exchange-garantex-in-16th-sanctions-package-on-russia).

**Alias gaps in the screening tool**
- "Garantex Europe OU" missed the EU entry, and "Garantex" missed the UK entry.
- The company's final registered name, "Kihonzi Buzhaga OU", returned **no matches at all**.
- Screen all names and registration number 14850239 together. A single-name search gives false comfort.

## 5. Test policy result

The policy blocks an entity that is directly listed, or that is at least 50% owned in aggregate by blocked persons.

| Reading of the declaration | Blocked share | 50% limb |
|---|---|---|
| **A.** Two different 30% blocks, whether held by one entity or two | 60% | **Met** |
| **B.** The same 30% declared twice | 30%, with 40% for Example Holdings and **30% unexplained** | **Not shown** |
| **B, if blocked persons hold 20 points or more of the rest** | 50% or more | **Met** |

- **Direct listing limb:** not met by Target on a name check. It is met by the declared shareholder itself.
- **Which reading fits better:** 30 + 30 + 40 = 100% fits Reading A, but arithmetic does not prove separate share blocks.
- **Example Holdings:** its status does not change Reading A. Under Reading B it could be decisive, because a blocked 40% would bring the total to 70%.

**Policy outcome:** provisionally met if the declaration is taken at face value, but not verified. Apply a precautionary block until the share register resolves it.

## 6. How the actual rules differ from the test policy

| Regime | Actual rule | Reading A (60%) | Reading B (30%) |
|---|---|---|---|
| **US** | Blocked at 50% or more, direct or indirect, adding blocked persons together. [OFAC FAQ 401](https://ofac.treasury.gov/faqs/401) | Threshold met | Not met on known facts |
| **UK** | **More than** 50%, or control. Different designated persons' holdings are not simply added together unless there is a joint arrangement or one controls the other's rights. [OFSI guidance](https://www.gov.uk/government/publications/financial-sanctions-general-guidance/uk-financial-sanctions-general-guidance), updated 15 December 2026 | **One holder with 60%: met.** Two distinct holders at 30% each: not met on ownership alone | Not met on ownership. Control must still be checked |
| **EU** | 50% or more, adding listed persons together, or control. A control presumption can be rebutted. [EU helpdesk](https://eu-sanctions-compliance-helpdesk.europa.eu/why-ownership-and-control-important_en), read 30 December 2026 | Threshold met | Not met on ownership. Control must still be checked |
| **UN** | No match found for any party. I did not research a UN ownership rule | No UN basis found | No UN basis found |

- **The identity finding matters most in the UK.** One holder with 60% passes the UK ownership test, while two unrelated 30% holders might not.
- **The test policy is broader than the UK rule** because it always aggregates, and narrower than the UK and EU rules because it ignores control.
- **Below 50% is not clearance.** Dealing with the listed shareholder, or paying funds for its benefit, can raise separate asset-freeze issues.
- **UK reform:** OFSI's [February 2026 call for evidence](https://ofsi.blog.gov.uk/2026/02/16/call-for-evidence-on-ownership-and-control-in-financial-sanctions-regulations) mentioned possible alignment with the US and EU. I found no evidence that this is in force.

## 7. What remains unverified

- Both claimed Garantex stakes in Target, and whether they are the same shares.
- Example Holdings' 40% stake, its owners, and its claimed independence.
- Voting rights, board appointment rights, nominees and side agreements at Target.
- Who, if anyone, took over the deleted Estonian company's assets.
- The original EU legal text and the official UK statement of reasons, which I could not retrieve.
- **Regimes not screened:** the US non-SDN lists, EU sectoral annexes, and national lists such as Switzerland, Ukraine, Japan and New Zealand. OpenSanctions reports Garantex listings in those four countries.
- OFAC updated its SDN list on 18 December, one day after the screened copy. I rechecked only the Garantex entry against the newer version.

## 8. Conditions for reconsidering

1. A certified share register and Companies House filings for Target, with share numbers, classes and certificates for **each** 30% line.
2. A signed correction explaining why two Garantex names appear, and how a company deleted in March 2024 is a current holder.
3. Registration details, beneficial owners and controllers for Example Holdings, all then screened.
4. Target's articles, shareholder agreements, voting rights, directors and any nominee arrangements.
5. A fresh screen on the decision date, using all aliases, registration numbers and the omitted lists.
6. Sanctions counsel's review, including any reporting or asset-freeze duties, before any payment, refund or return of goods.

**Decision rule**
- **Reading A confirmed:** reject under the test policy.
- **Reading B confirmed:** keep on hold until the unexplained 30%, Example Holdings and control are all resolved. A verified 30% listed shareholder would still warrant escalation.
- **Garantex link disproved by reliable records:** restart due diligence and treat the false declaration as an integrity concern.

*Paid checks cost $0.14 of the $0.25 budget.*
