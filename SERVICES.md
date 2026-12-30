# All 22 services

Each service is registered on Telegraph's test network (Ethereum Sepolia) by the wallet `0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0`, answers one task type, and costs $0.01 in test USDC for each answer. All run from one app at <https://last-mile-services.vercel.app> on Vercel's free plan. Setup files are at `/yaml/<service>.yaml`.

"Right" counts 20 questions on the public address, checked against a source the service does not use. "Refused" counts questions with no valid answer. This page is written by `node entry/inventory.ts` from the [registrations](registry.json) and the [test records](evidence).

| Service | Registration | Task type | Right | Refused | Median | Slowest | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Crypto Price](https://last-mile-services.vercel.app/yaml/crypto-price.yaml) | 7433 | `CRYPTO_PRICE_USD` | [20/20](evidence/2026-12-28-crypto-price.json) | 3/3 | 0.4 s | 0.9 s | 2026-12-28 |
| [Currency](https://last-mile-services.vercel.app/yaml/currency.yaml) | 7434 | `CURRENCY_EXCHANGE_CONVERT` | [20/20](evidence/2026-12-28-currency.json) | 3/3 | 0.4 s | 1.1 s | 2026-12-28 |
| [Temperature](https://last-mile-services.vercel.app/yaml/temperature.yaml) | 7435 | `WEATHER_CHECK_TEMPERATURE` | [20/20](evidence/2026-12-30-temperature.json) | 3/3 | 1.3 s | 4.6 s | 2026-12-30 |
| [CVE Lookup](https://last-mile-services.vercel.app/yaml/cve.yaml) | 7436 | `CVE_LOOKUP_CVSS` | [19/20](evidence/2026-12-30-cve.json) | 3/3 | 0.4 s | 2.0 s | 2026-12-30 |
| [Certificate Check](https://last-mile-services.vercel.app/yaml/ssl.yaml) | 7437 | `SSL_VERIFICATION_CERT` | [19/20](evidence/2026-12-28-ssl.json) | 3/3 | 0.8 s | 12.3 s | 2026-12-28 |
| [DNS Lookup](https://last-mile-services.vercel.app/yaml/dns.yaml) | 7432 | `DNS_RECORD_LOOKUP_GENERAL` | [20/20](evidence/2026-12-28-dns.json) | 3/3 | 0.3 s | 1.9 s | 2026-12-28 |
| [Unemployment Rate](https://last-mile-services.vercel.app/yaml/unemployment.yaml) | 7438 | `MACRO_ECONOMIC_INDICATOR_GENERAL` | [20/20](evidence/2026-12-30-unemployment.json) | 3/3 | 0.7 s | 2.0 s | 2026-12-30 |
| [Wallet Balance](https://last-mile-services.vercel.app/yaml/wallet.yaml) | 7439 | `WALLET_BALANCE_CHECK_GENERAL` | [20/20](evidence/2026-12-28-wallet.json) | 3/3 | 0.4 s | 2.0 s | 2026-12-28 |
| [Transaction Lookup](https://last-mile-services.vercel.app/yaml/transaction.yaml) | 7440 | `ONCHAIN_TX_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-transaction.json) | 3/3 | 0.7 s | 2.7 s | 2026-12-30 |
| [Token Supply](https://last-mile-services.vercel.app/yaml/token-supply.yaml) | 7441 | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | [20/20](evidence/2026-12-28-token-supply.json) | 3/3 | 0.4 s | 1.9 s | 2026-12-28 |
| [Sanctions Screening](https://last-mile-services.vercel.app/yaml/sanctions.yaml) | 7442 | `SANCTIONS_SCREENING_MATCH_GENERAL` | [20/20](evidence/2026-12-30-sanctions.json) | 3/3 | 0.8 s | 3.2 s | 2026-12-30 |
| [Vendor Check](https://last-mile-services.vercel.app/yaml/vendor.yaml) | 7443 | `VENDOR_VERIFY_GENERAL` | [20/20](evidence/2026-12-28-vendor.json) | 3/3 | 0.8 s | 5.2 s | 2026-12-28 |
| [Weather Forecast](https://last-mile-services.vercel.app/yaml/forecast.yaml) | 7444 | `WEATHER_FORECAST_GENERAL` | [20/20](evidence/2026-12-30-forecast.json) | 3/3 | 0.6 s | 4.1 s | 2026-12-30 |
| [Contract Check](https://last-mile-services.vercel.app/yaml/contract-audit.yaml) | 7445 | `SMART_CONTRACT_AUDIT_GENERAL` | [18/20](evidence/2026-12-30-contract-audit.json) | 4/4 | 0.5 s | 2.5 s | 2026-12-30 |
| [Email Security Check](https://last-mile-services.vercel.app/yaml/email-security.yaml) | 7837 | `EMAIL_SECURITY_GENERAL` | [20/20](evidence/2026-12-30-email-security.json) | 3/3 | 0.7 s | 2.2 s | 2026-12-30 |
| [Vulnerability Triage](https://last-mile-services.vercel.app/yaml/vuln-triage.yaml) | 7839 | `VULNERABILITY_TRIAGE_GENERAL` | [18/20](evidence/2026-12-30-vuln-triage.json) | 3/3 | 0.5 s | 2.2 s | 2026-12-30 |
| [Ethereum Validator Check](https://last-mile-services.vercel.app/yaml/validator.yaml) | 7838 | `VALIDATOR_PERFORMANCE_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-validator.json) | 3/3 | 0.6 s | 2.6 s | 2026-12-30 |
| [Company Register Lookup](https://last-mile-services.vercel.app/yaml/company.yaml) | 7840 | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-company.json) | 3/3 | 1.1 s | 2.3 s | 2026-12-30 |
| [Invoice Reconciliation](https://last-mile-services.vercel.app/yaml/invoice.yaml) | 7841 | `INVOICE_LEDGER_RECONCILE_GENERAL` | [20/20](evidence/2026-12-30-invoice.json) | 3/3 | 0.4 s | 2.0 s | 2026-12-30 |
| [Purchase Order Check](https://last-mile-services.vercel.app/yaml/purchase-order.yaml) | 7842 | `PURCHASE_ORDER_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-purchase-order.json) | 3/3 | 1.2 s | 3.2 s | 2026-12-30 |
| [Task Boss](https://last-mile-services.vercel.app/yaml/task-boss.yaml) | 7835 | `TASK_COMPLETION_GENERAL` | [20/20](evidence/2026-12-30-task-boss.json) | 3/3 | 4.3 s | 8.9 s | 2026-12-30 |
| [Result Checker](https://last-mile-services.vercel.app/yaml/task-check.yaml) | 7836 | `TASK_EXECUTION_QUALITY_GENERAL` | [20/20](evidence/2026-12-30-task-check.json) | 3/3 | 2.9 s | 4.3 s | 2026-12-30 |

## Sources and their terms

| Service | Reads from |
| --- | --- |
| Crypto Price | public price feeds of Kraken, Coinbase, Bitstamp and Gemini; CoinGecko public API (attribution) |
| Currency | European Central Bank reference rates through Frankfurter; Exchange Rate API open access (attribution, no redistribution of the data set); Kraken public price feed |
| Temperature | MET Norway (CC BY 4.0); airport reports from aviationweather.gov (US government data, public domain); GeoNames (CC BY 4.0) |
| CVE Lookup | NVD (US government data, public domain), also through the fkie-cad copy on GitHub; the CVE Program's own records |
| Certificate Check | the certificate the server itself presents, and its issuer's revocation list |
| DNS Lookup | Cloudflare and Google public DNS resolvers |
| Unemployment Rate | World Bank (CC BY 4.0) |
| Wallet Balance | public blockchain nodes (PublicNode, dRPC and others); ENS; CoinGecko public API (attribution) |
| Transaction Lookup | public blockchain nodes (PublicNode, dRPC and others) |
| Token Supply | public blockchain nodes (PublicNode, dRPC and others); CoinGecko public API (attribution); CoinPaprika public API |
| Sanctions Screening | OFAC (US government data, public domain); UK Sanctions List (Open Government Licence 3.0); EU consolidated list (European Commission, reuse with attribution); UN Security Council consolidated list (UN terms of use) |
| Vendor Check | VIES, the European Commission's VAT register; the global LEI register (CC0); the four sanctions lists named above |
| Weather Forecast | MET Norway (CC BY 4.0); aviationweather.gov and api.weather.gov (US government data, public domain); GeoNames (CC BY 4.0) |
| Contract Check | contract source code published on Sourcify (each contract has its own licence); public blockchain nodes; tested on SmartBugs Curated (Apache 2.0) |
| Email Security Check | Cloudflare and Google public DNS resolvers |
| Vulnerability Triage | CISA's list of exploited vulnerabilities (CC0); FIRST EPSS (free and open); NVD (US government data, public domain) |
| Ethereum Validator Check | public Ethereum beacon nodes (PublicNode, ChainSafe Lodestar) |
| Company Register Lookup | national registers of Norway (NLOD 2.0), France (Licence Ouverte), Czechia (ARES), Finland (CC BY 4.0) and Ireland (CC BY 4.0); the global LEI register (CC0) |
| Invoice Reconciliation | only the figures in the question; no outside source |
| Purchase Order Check | USAspending.gov (US government data, public domain); AusTender (Australian government, its copyright notice applies) |
| Task Boss | the other services in this list; OpenAI gpt-6.2-sol for reading the task |
| Result Checker | the task and result in the question; OpenAI gpt-6.2-sol for what cannot be counted |

## What it costs to run

- **Hosting and data:** nothing. Every source above is free to use without a key, except OpenAI.
- **OpenAI:** used by three services. Each running copy of the app stops at $2 a day and then answers from fixed rules alone.
