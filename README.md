# Last Mile

Last Mile is a set of small answer services for [Telegraph](https://telegraphprotocol.com), the marketplace where AI agents buy facts. Each service answers one kind of question from live public sources, says where the answer came from and when it was read, and says so plainly when it cannot answer.

- **Live:** <https://last-mile-services.vercel.app>
- **Try one:** <https://last-mile-services.vercel.app/v1/company?company=Equinor%20ASA&jurisdiction=Norway>
- **All services with an example for each:** <https://last-mile-services.vercel.app/health>
- **Each service on one page,** with a request to copy, a real answer and its limits: [services](services)
- **What each reads from, on what terms, and what it costs to run:** [SERVICES.md](SERVICES.md)
- **Whole jobs done by an AI agent with and without these services:** three of five finished with them, two without. Every run is published, also the failed ones: [proof](proof)

## What it answers, and how well

Every service with a score below was asked 20 questions on its public address. Each answer was compared with what the last column names: another public source, or answers fixed by hand beforehand. Three more questions per service have no valid answer, and pass only if the service says so. The bar to go live is 17 of 20 and 3 of 3.

<!-- services -->
| Service | Telegraph task type | Right | Compared with |
| --- | --- | --- | --- |
| [Crypto Price](services/crypto-price) | `CRYPTO_PRICE_USD` | [20/20](evidence/2026-12-30-crypto-price.json) | CoinGecko |
| [Currency](services/currency) | `CURRENCY_EXCHANGE_CONVERT` | [20/20](evidence/2026-12-30-currency.json) | Fawazahmed0 currency-api (daily rates) |
| [Temperature](services/temperature) | `WEATHER_CHECK_TEMPERATURE` | [20/20](evidence/2026-12-30-temperature.json) | Open-Meteo |
| [CVE Lookup](services/cve) | `CVE_LOOKUP_CVSS` | [19/20](evidence/2026-12-30-cve.json) | Shodan CVEDB |
| [Certificate Check](services/ssl) | `SSL_VERIFICATION_CERT` | [20/20](evidence/2026-12-30-ssl.json) | Curl on this computer |
| [DNS Lookup](services/dns) | `DNS_RECORD_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-dns.json) | Quad9 through dig |
| [Unemployment Rate](services/unemployment) | `MACRO_ECONOMIC_INDICATOR_GENERAL` | [20/20](evidence/2026-12-30-unemployment.json) | World Bank's live service |
| [Wallet Balance](services/wallet) | `WALLET_BALANCE_CHECK_GENERAL` | [20/20](evidence/2026-12-30-wallet.json) | Other public nodes at the same block (Tenderly, BNB Chain, PublicNode), Jupiter for Solana, and blockchain.info |
| [Transaction Lookup](services/transaction) | `ONCHAIN_TX_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-transaction.json) | Other public nodes (Tenderly, BNB Chain, PublicNode) |
| [Token Supply](services/token-supply) | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-token-supply.json) | Other public nodes at the same block (Tenderly, BNB Chain, PublicNode, Tatum); CoinPaprika for coins without a contract, or CoinGecko when the service used CoinPaprika |
| [Sanctions Screening](services/sanctions) | `SANCTIONS_SCREENING_MATCH_GENERAL` | [20/20](evidence/2026-12-30-sanctions.json) | Answers fixed by hand, and OFAC's own live search page for each US match |
| [Vendor Check](services/vendor) | `VENDOR_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-vendor.json) | The Commission's separate SOAP service |
| [Weather Forecast](services/forecast) | `WEATHER_FORECAST_GENERAL` | [20/20](evidence/2026-12-30-forecast.json) | Open-Meteo hourly forecast |
| [Contract Check](services/contract-audit) | `SMART_CONTRACT_AUDIT_GENERAL` | [18/20](evidence/2026-12-30-contract-audit.json) | SmartBugs Curated (faults labelled by researchers, contracts kept aside while the rules were written) and GoPlus token security |
| [Email Security Check](services/email-security) | `EMAIL_SECURITY_GENERAL` | [20/20](evidence/2026-12-30-email-security.json) | Quad9 through dig |
| [Vulnerability Triage](services/vuln-triage) | `VULNERABILITY_TRIAGE_GENERAL` | [18/20](evidence/2026-12-30-vuln-triage.json) | Shodan CVEDB |
| [Ethereum Validator Check](services/validator) | `VALIDATOR_PERFORMANCE_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-validator.json) | QuickNode's public beacon node |
| [Company Register Lookup](services/company) | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-company.json) | Companies House (UK), the Australian Business Register, the global LEI register for national answers, and answers fixed by hand |
| [Invoice Reconciliation](services/invoice) | `INVOICE_LEDGER_RECONCILE_GENERAL` | [20/20](evidence/2026-12-30-invoice.json) | Answers worked out by hand |
| [Purchase Order Check](services/purchase-order) | `PURCHASE_ORDER_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-purchase-order.json) | The US government's separate procurement feed (FPDS), and answers fixed by hand |
| [Task Boss](services/task-boss) | `TASK_COMPLETION_GENERAL` | [20/20](evidence/2026-12-30-task-boss.json) | Answers fixed by hand |
| [Result Checker](services/task-check) | `TASK_EXECUTION_QUALITY_GENERAL` | [20/20](evidence/2026-12-30-task-check.json) | Verdicts fixed by hand |
<!-- /services -->

Every question, answer and comparison is in [evidence](evidence), including the misses. Some misses are the comparison source's own error or time-out. They are counted as misses anyway.

## An answer

```json
{
 "legal_name": "THOMAS COOK GROUP PLC",
 "registration_id": "06091951",
 "active": false,
 "register_status": "in liquidation since 2024-07-29",
 "jurisdiction": "United Kingdom",
 "answer": "No, THOMAS COOK GROUP PLC is not active (in liquidation since 2024-07-29) according to the global LEI register. ... Its entry was due for renewal on 2020-10-25 and was not renewed, so later changes may be missing.",
 "sources": [{ "name": "GLEIF global LEI register", "url": "https://search.gleif.org", "read_at": "..." }],
 "limits": ["The global LEI register lists only companies that hold a Legal Entity Identifier, so most small companies are missing from it."]
}
```

## Rules every service follows

- **No invented values.** A field that could not be read is left out, and the answer says why.
- **Every fact has a source and a time.** Blockchain facts also carry the block or slot.
- **Two sources where possible.** A price, for example, is given only when independent sources agree.
- **Fixed rules, not a language model,** in 19 of the 22 services. The same question gives the same answer.
- **The three services that use a language model (OpenAI's gpt-6.2-sol) do not give it the last word.** The Contract Check runs its fixed rules first. The model then reads the code beside their results, and whatever it sets aside is still listed. The Task Boss may say "completed" only when each item on its checklist traces to a lookup that really succeeded. The Result Checker cannot pass a result that code has measured as a miss.

## Known limits

- The contract check is automated. On 71 labelled faults it had never seen, it found 60 at the right place. It is not a full audit.
- Free registers cover some countries better than others. The company service reads national registers for Norway, France, Czechia, Finland and Ireland, and the global LEI register elsewhere.
- Germany confirms that a VAT number is valid but not who holds it. The vendor service says so instead of guessing.

## Run it

Needs Node 22.18 or later.

```bash
npm install
npm test                                              # no network needed
npm run dev                                           # http://127.0.0.1:8787
node scripts/accept.ts dns http://127.0.0.1:8787      # 20 questions against another source
```

The Task Boss, Result Checker and Contract Check also use `OPENAI_API_KEY`. Without it the first two still answer sums, single lookups and anything that can be counted, the Contract Check gives the results of its fixed rules, and each says what it left out.

| Folder | What is in it |
| --- | --- |
| [src/services](src/services) | One file for each service |
| [src/kit](src/kit) | Shared parts: fetching, names, money, chains, DNS |
| [public/yaml](public/yaml) | The setup file Telegraph reads for each service |
| [cases](cases) | The questions used for testing |
| [evidence](evidence) | The results, one file for each service and day |
| [services](services) | A page for each service |
| [proof](proof) | An AI agent doing whole jobs with and without the services |
| [entry](entry) | What builds the pages and the hackathon entry from the records |

## Credits

The contract check was tested on [SmartBugs Curated](https://github.com/smartbugs/smartbugs-curated) (Apache 2.0). Place names come from [GeoNames](https://www.geonames.org) (CC BY 4.0). Weather comes from [MET Norway](https://api.met.no) (CC BY 4.0) and [aviationweather.gov](https://aviationweather.gov). Unemployment figures come from the [World Bank](https://data.worldbank.org) (CC BY 4.0). Some exchange rates come from [Rates By Exchange Rate API](https://www.exchangerate-api.com).
