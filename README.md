<p align="center">
  <img src="docs/media/logo.svg" width="88" alt="Last Mile logo: a telegraph pole" />
</p>

<h1 align="center">Last Mile</h1>

<p align="center"><b>22 small services that give AI agents one checked answer at a time.</b><br/>Each answer names its source and the time it was read. If there is no true answer, the service says so.</p>

<p align="center">
  <a href="#demo-video"><img alt="Demo video, 2 minutes 43 seconds" src="https://img.shields.io/badge/demo%20video-2%3A43-f7dfab?style=flat-square&labelColor=071a1e" /></a>
  <a href="#what-it-answers-and-how-well"><img alt="434 of 440 test questions right" src="https://img.shields.io/badge/test%20questions-434%20of%20440%20right-f7dfab?style=flat-square&labelColor=071a1e" /></a>
  <a href="#what-it-answers-and-how-well"><img alt="67 of 67 impossible questions refused" src="https://img.shields.io/badge/impossible%20questions-67%20of%2067%20refused-e9efec?style=flat-square&labelColor=071a1e" /></a>
  <a href="#on-chain-proof"><img alt="Registered on Telegraph's test network, Ethereum Sepolia" src="https://img.shields.io/badge/Telegraph-Ethereum%20Sepolia-e9efec?style=flat-square&labelColor=071a1e" /></a>
  <a href="#how-telegraph-is-used"><img alt="One cent for each answer" src="https://img.shields.io/badge/price-1%20cent%20an%20answer-f7dfab?style=flat-square&labelColor=071a1e" /></a>
  <a href="#licence"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-e9efec?style=flat-square&labelColor=071a1e" /></a>
</p>

<p align="center">
  <a href="https://last-mile-services.vercel.app"><b>Live site</b></a> ·
  <a href="#demo-video"><b>Demo video</b></a> ·
  <a href="https://last-mile-services.vercel.app/docs"><b>Docs</b></a> ·
  <a href="#60-second-tour-for-judges"><b>60-second tour</b></a> ·
  <a href="#on-chain-proof"><b>On-chain proof</b></a> ·
  <a href="#does-it-help-an-agent"><b>With and without</b></a> ·
  <a href="#honest-limits"><b>Honest limits</b></a>
</p>

<p align="center">
  <a href="https://last-mile-services.vercel.app"><img src="docs/media/banner.jpg" width="100%" alt="Last Mile. The last mile between a guess and a fact." /></a>
</p>

In 1887 a wool dealer in Philadelphia sent a telegram to his agent in Kansas. One extra dot turned "bay" into "buy". The agent
bought about 300,000 pounds of wool, and the dealer lost over $20,000. The case went to
[the US Supreme Court](https://www.law.cornell.edu/supremecourt/text/154/1).

Today the agents are software, and they still act on whatever reaches them. Last Mile is where they check first.

| Who | What Last Mile checks for them |
|---|---|
| **An agent that is about to pay** | The company, its tax number, four sanctions lists, the invoice, the purchase order and the exchange rate |
| **An agent that works with blockchains** | What a wallet holds, whether a transaction went through, who can change a token, what a contract's code can do |
| **An agent that looks after a server** | Certificates, DNS records, email security, how serious a vulnerability is, and what to patch first |
| **An agent that plans something** | The temperature now, the forecast, and a country's unemployment figure |
| **An agent with a whole task** | Does a small task from checked facts, or tells whether someone else's result meets the request |

Built for the **Telegraph hackathon, Season II Part 2**, Miners track.

- Live site: https://last-mile-services.vercel.app
- Docs, with a form to run each service: https://last-mile-services.vercel.app/docs
- For programs: [openapi.json](https://last-mile-services.vercel.app/openapi.json), [llms.txt](https://last-mile-services.vercel.app/llms.txt) and [the list of services](https://last-mile-services.vercel.app/health)
- Every service on one page: [SERVICES.md](SERVICES.md), or [a folder for each](services)
- Every test question and answer: [evidence](evidence)

> The answers are real and come from live public sources. The money is test money: agents pay in test USDC on Ethereum's
> Sepolia network. On Telegraph, 21 of the 22 are active. The exchange rate service is approved there and still waits to
> be switched on. It already answers on our own address.

---

## Demo video

<p align="center">
  <a href="https://youtu.be/iXBtUwaqRT0"><img src="docs/media/film.jpg" width="100%" alt="Watch the Last Mile demo video" /></a>
</p>

**[Watch it on YouTube](https://youtu.be/iXBtUwaqRT0)**. It runs 2 minutes 43 seconds. Everything on the screen is the live site, a
real run of an AI agent, or a real transaction.

| Time | What it shows |
|---|---|
| [0:00](https://youtu.be/iXBtUwaqRT0) | The telegram of 1887 |
| [0:20](https://youtu.be/iXBtUwaqRT0?t=20) | The same problem today: an agent gets an invoice, and can only guess |
| [0:37](https://youtu.be/iXBtUwaqRT0?t=37) | Last Mile, and where each of the 22 services reads |
| [0:49](https://youtu.be/iXBtUwaqRT0?t=49) | The live site: a company under sanctions, then a question that has no answer |
| [1:11](https://youtu.be/iXBtUwaqRT0?t=71) | All 22 services, and one of them run on the page |
| [1:24](https://youtu.be/iXBtUwaqRT0?t=84) | 440 test questions, with the five misses |
| [1:33](https://youtu.be/iXBtUwaqRT0?t=93) | The docs |
| [1:43](https://youtu.be/iXBtUwaqRT0?t=103) | Telegraph, where agents find the services and pay for them |
| [1:51](https://youtu.be/iXBtUwaqRT0?t=111) | Claude checks the invoice for one cent, and decides not to pay |
| [1:59](https://youtu.be/iXBtUwaqRT0?t=119) | The receipt, and the transaction that settles a round |
| [2:09](https://youtu.be/iXBtUwaqRT0?t=129) | The same jobs with and without our services |

## The problem

Ask an AI model whether a supplier is under sanctions, and it will answer. It may even be right. But it answers from what it
once read, it can't say when that was true, and a wrong answer looks just like a right one.

Searching the web doesn't always settle it. The fact is often in a register, on a blockchain or in a list of 90,000 names, and
not in an article.

So each of our services does one lookup, at the place where the fact is kept. It returns a short answer, the source, the
time, and what it could not check. An agent can act on that, and a person can check it later.

## 60-second tour for judges

No wallet, no key and no sign-up is needed.

1. Open **[last-mile-services.vercel.app](https://last-mile-services.vercel.app)**. It has just asked whether Garantex is under sanctions.
   The answer is yes, on the US, UK and EU lists. On the right are the four lists that were read, each with its date. Type
   any other name over it and press **Ask**.
2. Press **Trick question**. It asks how warm it is in Narnia, and the service won't guess.
3. Scroll to **22 things an agent shouldn't guess**. Open any name and run its example.
4. Look at the ruler under **Tested in the open, misses included**. It has one line for each test question, and the five red
   ones are the misses. The links lead to them.
5. Open the **[docs](https://last-mile-services.vercel.app/docs)**, change a question, and press **Run**. The other tabs have the same request
   as curl, JavaScript, Python and a call through Telegraph.

Would you rather stay in the terminal?

```sh
curl 'https://last-mile-services.vercel.app/v1/sanctions?name=Garantex'
```

## See it

Every picture is the live site on 30 December 2026.

<p align="center">
  <a href="https://last-mile-services.vercel.app"><img src="docs/media/front.jpg" width="100%" alt="The front page, answering whether Garantex is under sanctions" /></a>
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/media/narnia.jpg" alt="How warm is it in Narnia? It won't guess." /><br/><sub><b>A question with no answer.</b> It says so, and names the list it looked in.</sub></td>
    <td width="50%"><img src="docs/media/wallet.jpg" alt="The wallet service, with an answer read from an Ethereum node" /><br/><sub><b>A wallet.</b> The balance comes with the block it was read at.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/tests.jpg" alt="440 test questions as lines on a ruler, five of them red" /><br/><sub><b>The tests.</b> One line for each question. The red ones were wrong.</sub></td>
    <td><img src="docs/media/docs.jpg" alt="The docs, with a request and the reply it just got" /><br/><sub><b>The docs.</b> Change the request, run it, and see the full reply.</sub></td>
  </tr>
</table>

## What it answers, and how well

We asked each service 20 questions on its public address: **434 of 440 were right**. Each answer was compared with what the last
column names, which is another public source or an answer fixed by hand beforehand. We also asked questions that have no
valid answer. **67 of 67 were refused**, with no invented value. A service goes live only with at least 17 of 20 right and
every impossible question refused.

<!-- services -->
| Service | Telegraph task type | Right | Compared with |
| --- | --- | --- | --- |
| [Crypto Price](services/crypto-price) | `CRYPTO_PRICE_USD` | [20/20](evidence/2026-12-30-crypto-price.json) | CoinGecko |
| [Currency](services/currency) | `CURRENCY_EXCHANGE_CONVERT` | [20/20](evidence/2026-12-30-currency.json) | fawazahmed0 currency-api (daily rates) |
| [Temperature](services/temperature) | `WEATHER_CHECK_TEMPERATURE` | [20/20](evidence/2026-12-30-temperature.json) | Open-Meteo |
| [CVE Lookup](services/cve) | `CVE_LOOKUP_CVSS` | [19/20](evidence/2026-12-30-cve.json) | Shodan CVEDB |
| [Certificate Check](services/ssl) | `SSL_VERIFICATION_CERT` | [20/20](evidence/2026-12-30-ssl.json) | curl, reading the same certificate |
| [DNS Lookup](services/dns) | `DNS_RECORD_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-dns.json) | Quad9 through dig |
| [Unemployment Rate](services/unemployment) | `MACRO_ECONOMIC_INDICATOR_GENERAL` | [20/20](evidence/2026-12-30-unemployment.json) | World Bank's live service |
| [Wallet Balance](services/wallet) | `WALLET_BALANCE_CHECK_GENERAL` | [20/20](evidence/2026-12-30-wallet.json) | Other public nodes at the same block (Tenderly, BNB Chain, PublicNode), Jupiter for Solana, and blockchain.info |
| [Transaction Lookup](services/transaction) | `ONCHAIN_TX_LOOKUP_GENERAL` | [20/20](evidence/2026-12-30-transaction.json) | Other public nodes (Tenderly, BNB Chain, PublicNode) |
| [Token Supply](services/token-supply) | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | [20/20](evidence/2026-12-30-token-supply.json) | Other public nodes at the same block (Tenderly, BNB Chain, PublicNode, Tatum); CoinPaprika for coins without a contract, or CoinGecko when the service used CoinPaprika |
| [Sanctions Screening](services/sanctions) | `SANCTIONS_SCREENING_MATCH_GENERAL` | [20/20](evidence/2026-12-30-sanctions.json) | Answers fixed by hand, and OFAC's own live search page for each US match |
| [Vendor Check](services/vendor) | `VENDOR_VERIFY_GENERAL` | [19/20](evidence/2026-12-30-vendor.json) | The Commission's separate SOAP service |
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

Every question, answer and comparison is in [evidence](evidence). Some misses are the comparison source's own error or
time-out. They count as misses anyway.

## An answer

This is what comes back for Garantex, shortened:

```json
{
 "name": "Garantex",
 "matched": true,
 "answer": "Yes, the name \"Garantex\" is on the US (entry 36025) and EU (entry EU.12747.39) sanctions lists, listed as GARANTEX EUROPE OU. ... A shared name is not proof that it is the same organisation: compare Business Registration Number 14850239 (Estonia) issued 18 Nov 2019.",
 "sources": [
  { "name": "US OFAC Specially Designated Nationals (SDN) list", "url": "https://sanctionslist.ofac.treas.gov", "read_at": "2026-12-27T00:00:00Z", "note": "list dated 2026-12-17" }
 ],
 "limits": ["The lists are a copy from the dates shown, so later changes are not included."]
}
```

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant Agent as AI agent
    participant Telegraph
    participant Mile as Last Mile
    participant Source as Public source
    Agent->>Telegraph: a question, for one cent
    Telegraph->>Mile: the same question
    Mile->>Source: looks the fact up
    Source-->>Mile: the value, with its date or block
    Mile-->>Telegraph: answer, sources, limits
    Telegraph-->>Agent: the answer and a receipt
    Note over Agent,Telegraph: Every three hours a round ends.<br/>One transaction on Ethereum Sepolia settles its receipts.
```

Inside, every service takes the same path:

```mermaid
flowchart LR
    Q[Question] --> C{Is it clear<br/>what is asked?}
    C -- no --> R[Says what is missing]
    C -- yes --> S[Reads the source,<br/>or two of them]
    S --> A{Is there a value,<br/>and do they agree?}
    A -- no --> N[Gives no value<br/>and says why]
    A -- yes --> F[Answer, source,<br/>time and limits]
```

- **No invented values.** A field that could not be read is left out, and the answer says why.
- **Every fact has a source and a time.** Blockchain facts also carry the block or slot.
- **Two sources where possible.** A coin price, for example, is given only when independent sources agree.
- **Fixed rules, not a language model,** in 19 of the 22 services. The same facts always give the same answer.
- **The other three use a language model, but it does not get the last word.** They run on OpenAI's gpt-6.2-sol, or on DeepSeek V4.1 Flash through Vercel's free monthly allowance when the OpenAI account is empty, and then only with hosts that do not train on what they are sent. The contract
  check runs its fixed rules first, and whatever the model sets aside is still listed. "Do a task" may say "completed" only
  when each item on its checklist traces to a lookup that worked. "Check a result" cannot pass something that code has
  measured as a miss.

## How Telegraph is used

[Telegraph](https://telegraphprotocol.com) is an open market where AI agents pay for answers. Whoever answers is called a Miner.

| Telegraph piece | What Last Mile does with it |
|---|---|
| **Miner registry** | 22 services, each registered on chain as its own Miner for its own task type. [Every registration](SERVICES.md) links to its transaction. |
| **Setup files** | Telegraph reads one YAML file for each service. We generate them from the same definitions the code runs on. [An example](https://last-mile-services.vercel.app/yaml/sanctions.yaml). |
| **Validation** | Telegraph asks a new Miner graded questions before it goes active. 21 of ours have passed and are active. |
| **Payments** | One cent in test USDC for each answer, taken from the asking agent's balance on Telegraph. The agent gets a receipt. |
| **MCP server** | This is how an agent asks. With [Telegraph's own package](https://www.npmjs.com/package/@telegraphprotocol/telegraph-protocol-mcp), Claude or any other MCP client can name one of our services, or let Telegraph's ranking choose. |

## On-chain proof

All on Ethereum's Sepolia test network:

| What | Where |
|---|---|
| Telegraph's contract | [`0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`](https://eth-sepolia.blockscout.com/address/0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b) |
| The wallet that registered our 22 services | [`0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0`](https://eth-sepolia.blockscout.com/address/0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0) |
| Each registration, with its number and transaction | [SERVICES.md](SERVICES.md) |
| The test USDC that agents pay with | [`0xcc194e1a843B658526D0D5C431f670028582Ae17`](https://eth-sepolia.blockscout.com/token/0xcc194e1a843B658526D0D5C431f670028582Ae17) |
| A round being settled, number 310 on 30 December 2026 | [`0x011c31a2…8d53c88`](https://eth-sepolia.blockscout.com/tx/0x011c31a2e433ad25b58e465e149aab23fc9a8346b6ece5e61a3c744b88d53c88) |

A paid question has no transaction of its own. Its receipt goes into the round, and the round is settled in one transaction.
The receipt in the video belongs to round 311. Telegraph paused its contract that afternoon, so round 311 was not
settled yet when we wrote this.

We made **121 paid requests** through Telegraph on 30 December 2026, to 20 of the 22 services, and kept every receipt. All of
them are our own tests, not customers: [17 single questions](evidence/mcp/2026-12-30.jsonl), [103 in the agent
comparison](proof/runs) and [the one in the video](evidence/agent/2026-12-30-garantex.json).

## Does it help an agent?

We gave the same AI agent five hard jobs from [Telegraph's own benchmark](https://github.com/telegraphprotocol/specialist-advantage). It did
each one with our services on offer, and again with every other service on Telegraph but not ours.

| Job | With Last Mile | Without | Middle time, with and without |
|---|---|---|---|
| Approve or reject a payment | **3 of 3 right** | 1 of 3 | 152 s and 278 s |
| Weather at two airports | 3 of 3 | 3 of 3 | 72 s and 179 s |
| Trace what two wallets hold | 3 of 3 | 3 of 3 | 259 s and 371 s |
| Screen a supplier and its owners | 0 of 3 | 0 of 3 | 193 s and 332 s |
| Decide whether to list a token | 0 of 1 | 0 of 1 | 418 s and 361 s |

**It finished three of the five jobs with our services, and two without them.** Three runs are few, we chose jobs that our
services fit, and the grader is an AI model that we ran ourselves without telling it which setup wrote the answer. [The full
report](proof) has every answer, every paid question and every grade, the failed ones too.

## What has been tested

| Check | Result |
|---|---|
| **Right answers**, on the public address | 434 of 440, each compared with another source or an answer fixed beforehand |
| **Questions with no valid answer** | 67 of 67 refused |
| **Many questions at once** | 300 of 300 answered, 20 at the same time. Half came within 0.5 s, 95% within 2.3 s. [Record](evidence/load) |
| **Over time** | Every service is asked its example question every 10 minutes. [Record](evidence/uptime.jsonl), and [a summary](SERVICES.md#under-load-and-over-time) |
| **Contract check** | On 71 labelled faults it had never seen, it found 60 at the right place |
| **The code** | [![Tests](https://github.com/martinvibes/last-mile/actions/workflows/tests.yml/badge.svg)](https://github.com/martinvibes/last-mile/actions/workflows/tests.yml) All tests run without a network, on GitHub after every change |

## Honest limits

- **It runs on a free plan.** One app on Vercel answers for all 22 services. If it is down, all of them are.
- **Sanctions lists are a copy.** Each answer gives the date of each list. Matching is by name, so it is a first screening and
  not legal advice.
- **The contract check is not an audit.** It is automated, and it missed 11 of those 71 faults.
- **Company registers cover some countries better than others.** National registers for Norway, France, Czechia, Finland and
  Ireland, and the global LEI register elsewhere, which leaves out most small companies.
- **Germany confirms that a VAT number is valid but not who holds it.** The vendor service says so.
- **The three services with a language model stop paying for it at $2 a day.** After that they answer from their fixed rules
  and say what they left out.
- **It is on a test network.** Nobody has paid real money for an answer yet.

Each service's own limits are on [its page](services) and in every reply.

## Use it in your agent

**Through Telegraph**, with a key from Telegraph and one cent of test USDC for each answer. For Claude Code:

```sh
claude mcp add telegraph -e TELEGRAPH_API_KEY=your-key -- npx -y @telegraphprotocol/telegraph-protocol-mcp@latest
```

Then tell the agent to use the tool `telegraph_ask_miner`:

```json
{ "miner": "last-mile-sanctions", "endpoint": "/sanctions", "method": "GET", "payload": { "name": "Garantex" } }
```

**Directly**, free and without a key, up to 600 requests a minute for most services:

```sh
curl 'https://last-mile-services.vercel.app/v1/wallet?address=vitalik.eth&token=USDC&chain=ethereum'
```

The [docs](https://last-mile-services.vercel.app/docs) have the inputs, the reply and the limits of each service.

## Run it yourself

Needs Node 22.18 or later.

```sh
npm install
npm test                                              # no network needed
npm run dev                                           # http://127.0.0.1:8787
node scripts/accept.ts dns http://127.0.0.1:8787      # 20 questions against another source
```

The three services with a language model also use `OPENAI_API_KEY`. On Vercel they fall back to the project's free AI Gateway allowance, which needs no key. Without either, "do a task" and "check a result" still answer
sums, single lookups and anything that can be counted, and the contract check gives the results of its fixed rules. Each says
what it left out.

| Folder | What is in it |
|---|---|
| [src/services](src/services) | The 22 services |
| [src/kit](src/kit) | What they share: blockchain reads, places, names, sources, limits |
| [src/front](src/front) | The front page and the docs page |
| [cases](cases) and [evidence](evidence) | The test questions, and every answer with its comparison |
| [proof](proof) | The five jobs with and without our services |
| [entry](entry) | Writes [SERVICES.md](SERVICES.md), the table above and [a page for each service](services) |
| [data](data) | Copies of public lists: airports, places, sanctions, tokens and others |
| [scripts](scripts) and [test](test) | Building, checking and deploying, and the tests |

## Credits

The contract check was tested on [SmartBugs Curated](https://github.com/smartbugs/smartbugs-curated) (Apache 2.0). Place names come from [GeoNames](https://www.geonames.org) (CC BY 4.0). Weather comes from [MET Norway](https://api.met.no) (CC BY 4.0) and [aviationweather.gov](https://aviationweather.gov). Unemployment figures come from the [World Bank](https://data.worldbank.org) (CC BY 4.0). Some exchange rates come from [Rates By Exchange Rate API](https://www.exchangerate-api.com). [SERVICES.md](SERVICES.md#sources-and-their-terms) names every source and its terms.

## Licence

The code is under the [MIT licence](LICENSE). The files in [data](data) are copies of public lists and keep the terms of their sources.
