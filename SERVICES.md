# All 22 services

Each service is registered on Telegraph's test network (Ethereum Sepolia) by the wallet `0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0`, answers one task type, and costs $0.01 in test USDC for each answer. All run from one app at <https://last-mile-services.vercel.app> on Vercel's free plan. Setup files are at `/yaml/<service>.yaml`.

"Right" counts 20 questions on the public address, checked against another public source or answers fixed by hand; each service's page names it. "Refused" counts questions with no valid answer. This page is written by `node entry/inventory.ts` from the [registrations](registry.json) and the [test records](evidence).

| Service | Registration | Task type | Right | Refused | Median | Slowest | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Crypto Price](services/crypto-price) | [7433](https://eth-sepolia.blockscout.com/tx/0x8bff80232e5077147cd5be510c7c021a77178578cbbdec13bdc7ec75d5b00900) | `CRYPTO_PRICE_USD` | [20/20](evidence/2026-12-30-crypto-price.json) | 3/3 | 0.6 s | 0.9 s | 2026-12-30 |
| [Currency](services/currency) | [7434](https://eth-sepolia.blockscout.com/tx/0xf2ea08cd2c6cc35003f6bb2a37c79f29ef2e7e8708c4f5b0b64901b0c3582bf3) | `CURRENCY_EXCHANGE_CONVERT` | [20/20](evidence/2026-12-30-currency.json) | 3/3 | 0.4 s | 1.1 s | 2026-12-30 |
| [Temperature](services/temperature) | [7435](https://eth-sepolia.blockscout.com/tx/0xb8b56cc2524f58a372e3cb8aa4c5de0009972061d194c0c793b91450a12d6bea) | `WEATHER_CHECK_TEMPERATURE` | [20/20](evidence/2026-12-30-temperature.json) | 3/3 | 1.3 s | 4.6 s | 2026-12-30 |
| [CVE Lookup](services/cve) | [7436](https://eth-sepolia.blockscout.com/tx/0xfc90e8afeea03ca1bfdbea852930fd9ad6dd41faba019e0bab9d1c29aae4d5d2) | `CVE_LOOKUP_CVSS` | [19/20](evidence/2026-12-30-cve.json) | 3/3 | 0.5 s | 2.4 s | 2026-12-30 |
| [Certificate Check](services/ssl) | [7437](https://eth-sepolia.blockscout.com/tx/0x9db77593880ddfb9161013fdb831a467bf1791028184991aa67e5c7cbf75508e) | `SSL_VERIFICATION_CERT` | [20/20](evidence/2026-12-30-ssl.json) | 3/3 | 0.5 s | 5.6 s | 2026-12-30 |
| [DNS Lookup](services/dns) | [7432](https://eth-sepolia.blockscout.com/tx/0x942c069a148542d9c339b5c8e8c0b4cbd3abef70d7264b50fca28b5829f9eff5) | `DNS_RECORD_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-dns.json) | 3/3 | 0.5 s | 0.9 s | 2026-12-30 |
| [Unemployment Rate](services/unemployment) | [7438](https://eth-sepolia.blockscout.com/tx/0x7f0323dc9f0ffe6d545df967535c541b80fcd1da81cd812ef9b4087797ec7e02) | `MACRO_ECONOMIC_INDICATOR_GENERAL` | [20/20](evidence/2026-12-30-unemployment.json) | 3/3 | 0.3 s | 1.7 s | 2026-12-30 |
| [Wallet Balance](services/wallet) | [7439](https://eth-sepolia.blockscout.com/tx/0x429ae4e1b60c2584f19c8048f74f47e1e67c4612fb9410af38a21a9cbc8bf03d) | `WALLET_BALANCE_CHECK_GENERAL` | [20/20](evidence/2026-12-30-wallet.json) | 3/3 | 0.4 s | 1.3 s | 2026-12-30 |
| [Transaction Lookup](services/transaction) | [7440](https://eth-sepolia.blockscout.com/tx/0x62f84bb402995b379e3850b32385a6b38b763c4fefa2f87b61d5fb3cdee98e5b) | `ONCHAIN_TX_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-transaction.json) | 3/3 | 0.5 s | 2.0 s | 2026-12-30 |
| [Token Supply](services/token-supply) | [7441](https://eth-sepolia.blockscout.com/tx/0xe3e12f0f29fd406679aa350bf20153f732d31751d7a6d8bcfcb145c57aad7566) | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-token-supply.json) | 3/3 | 0.5 s | 0.9 s | 2026-12-30 |
| [Sanctions Screening](services/sanctions) | [7442](https://eth-sepolia.blockscout.com/tx/0x77882e0875a4593cd0287bb2890cee2df548c9b66d7d19d2a399bcd7484e6270) | `SANCTIONS_SCREENING_MATCH_GENERAL` | [20/20](evidence/2026-12-30-sanctions.json) | 3/3 | 0.5 s | 4.0 s | 2026-12-30 |
| [Vendor Check](services/vendor) | [7443](https://eth-sepolia.blockscout.com/tx/0xe7485f4ec51fa3c62d2fd5e253ff098912e21688a8155b5479d0edb31e1e846d) | `VENDOR_VERIFY_GENERAL` | [19/20](evidence/2026-12-30-vendor.json) | 3/3 | 3.9 s | 10.7 s | 2026-12-30 |
| [Weather Forecast](services/forecast) | [7444](https://eth-sepolia.blockscout.com/tx/0x96ae824d58cf208ba5d7129043ccdad88f9048a6bd60fdcc3c45a95cfa4c80e8) | `WEATHER_FORECAST_GENERAL` | [20/20](evidence/2026-12-30-forecast.json) | 3/3 | 0.6 s | 4.1 s | 2026-12-30 |
| [Contract Check](services/contract-audit) | [7445](https://eth-sepolia.blockscout.com/tx/0x23ab8c3c645440bfad9a9045f3cfbb71146bb2f2141a0b4d7cb9b7d4ccf3fd28) | `SMART_CONTRACT_AUDIT_GENERAL` | [18/20](evidence/2026-12-30-contract-audit.json) | 4/4 | 8.5 s | 42.4 s | 2026-12-30 |
| [Email Security Check](services/email-security) | [7837](https://eth-sepolia.blockscout.com/tx/0xaf474fb9b65fdcd1f2bed1b426545a45110dfaa39692d6461c348d963c99f0ea) | `EMAIL_SECURITY_GENERAL` | [20/20](evidence/2026-12-30-email-security.json) | 3/3 | 0.7 s | 2.2 s | 2026-12-30 |
| [Vulnerability Triage](services/vuln-triage) | [7839](https://eth-sepolia.blockscout.com/tx/0x4e84581a9f82d198b54f13d7c34573b7b1c556e311b0615b89da3b68e7115898) | `VULNERABILITY_TRIAGE_GENERAL` | [18/20](evidence/2026-12-30-vuln-triage.json) | 3/3 | 0.6 s | 2.9 s | 2026-12-30 |
| [Ethereum Validator Check](services/validator) | [7838](https://eth-sepolia.blockscout.com/tx/0xcd6ad88b3f618915c07d96be68aa94024deb331c27a6b230c5c7ffe492da9a8b) | `VALIDATOR_PERFORMANCE_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-validator.json) | 3/3 | 0.6 s | 2.6 s | 2026-12-30 |
| [Company Register Lookup](services/company) | [7840](https://eth-sepolia.blockscout.com/tx/0x5ac40c9214a336e735d161de314c9c65bf5c66ba88a8a4bbc8fa95fe8089931c) | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-company.json) | 3/3 | 1.4 s | 3.0 s | 2026-12-30 |
| [Invoice Reconciliation](services/invoice) | [7841](https://eth-sepolia.blockscout.com/tx/0x9f6b9830aab3e3f74104275f578d601441d3af887e0fd8628e43bf64a906a35c) | `INVOICE_LEDGER_RECONCILE_GENERAL` | [20/20](evidence/2026-12-30-invoice.json) | 3/3 | 0.5 s | 2.4 s | 2026-12-30 |
| [Purchase Order Check](services/purchase-order) | [7842](https://eth-sepolia.blockscout.com/tx/0x9b5e0adaaa2b93114f34fc5b64ec4079efcc3580dcf612d7bed886908cc13865) | `PURCHASE_ORDER_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-purchase-order.json) | 3/3 | 1.2 s | 3.2 s | 2026-12-30 |
| [Task Boss](services/task-boss) | [7835](https://eth-sepolia.blockscout.com/tx/0x4e2c46df01fd85df4bb43fd740fe2e763717a1b75f6a26082e2d8ea771a93259) | `TASK_COMPLETION_GENERAL` | [20/20](evidence/2026-12-30-task-boss.json) | 3/3 | 5.2 s | 14.4 s | 2026-12-30 |
| [Result Checker](services/task-check) | [7836](https://eth-sepolia.blockscout.com/tx/0x8e0162de7b63fe41fe95d0f9b87141709187364640de202543cb66d7034a8e32) | `TASK_EXECUTION_QUALITY_GENERAL` | [20/20](evidence/2026-12-30-task-check.json) | 3/3 | 3.1 s | 8.3 s | 2026-12-30 |

## Under load and over time

- **Load:** 300 of 300 questions to 18 services answered, 20 at the same time, on 2026-12-30. Half came within 0.5 s and 95% within 2.3 s. These count answers, not whether they were right. The three services that can use a paid AI model were left out. [Records](evidence/load)
- **Uptime:** every service is asked its example question every 10 minutes, the two AI services once an hour. 503 of 510 questions answered in 25 rounds from 2026-12-30 12:14 to 2026-12-30 17:05 UTC. [Record](evidence/uptime.jsonl)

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
| Vulnerability Triage | CISA's list of exploited vulnerabilities (CC0); FIRST EPSS (free and open); NVD (US government data, public domain); OSV for GitHub advisory numbers (CC BY 4.0) |
| Ethereum Validator Check | public Ethereum beacon nodes (PublicNode, ChainSafe Lodestar) |
| Company Register Lookup | national registers of Norway (NLOD 2.0), France (Licence Ouverte), Czechia (ARES), Finland (CC BY 4.0) and Ireland (CC BY 4.0); the global LEI register (CC0) |
| Invoice Reconciliation | only the figures in the question; no outside source |
| Purchase Order Check | USAspending.gov (US government data, public domain); AusTender (Australian government, its copyright notice applies) |
| Task Boss | the other services in this list; an AI model for reading the task |
| Result Checker | the task and result in the question; an AI model for what cannot be counted |

## What it costs to run

- **Hosting and data:** nothing. Every source above is free to use without a key. The AI model is the one exception.
- **AI model:** used by three services: OpenAI gpt-6.2-sol while that account has credit, and otherwise DeepSeek V4.1 Flash on Vercel's free monthly allowance, limited to hosts that do not train on what they are sent. Each running copy of the app stops at $2 a day and then answers from fixed rules alone.
