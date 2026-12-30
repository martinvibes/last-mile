# Do the services help an agent finish real work?

Telegraph published [a benchmark of commercial research jobs](https://github.com/telegraphprotocol/specialist-advantage). We took five of its jobs that need facts our services sell, and gave each one to the same AI agent, three times with our services on offer and three times without them. CH06 has had one run of each so far.

In the benchmark's own [published results](https://github.com/telegraphprotocol/specialist-advantage/blob/main/data/case_results.csv), five AI systems, Telegraph's among them, made 18 tries at each of these jobs. None of the 90 was graded as fulfilled.

**These are our own tests, graded by an AI model we ran ourselves.** Every finished run is published here, whether it passed or not, so you can check or repeat it.

## Results

<!-- results -->
| Job | Our services | Runs | Finished | Time | Telegraph | Model |
| --- | --- | --- | --- | --- | --- | --- |
| CH04 | with | [pass](runs/CH04/with-1) [pass](runs/CH04/with-2) [pass](runs/CH04/with-3) | yes | 152 s | $0.12 | $0.58 |
| CH04 | without | [pass](runs/CH04/without-1) [fail](runs/CH04/without-2) [fail](runs/CH04/without-3) | no | 278 s | $0.08 | $0.93 |
| CH05 | with | [pass](runs/CH05/with-1) [pass](runs/CH05/with-2) [pass](runs/CH05/with-3) | yes | 259 s | $0.09 | $0.71 |
| CH05 | without | [pass](runs/CH05/without-1) [pass](runs/CH05/without-2) [pass](runs/CH05/without-3) | yes | 371 s | $0.05 | $1.07 |
| CH06 | with | [fail](runs/CH06/with-1) | 1 of 3 runs done | 418 s | $0.13 | $0.86 |
| CH06 | without | [fail](runs/CH06/without-1) | 1 of 3 runs done | 361 s | $0.11 | $0.87 |
| KY05 | with | [fail](runs/KY05/with-1) [fail](runs/KY05/with-2) [fail](runs/KY05/with-3) | no | 193 s | $0.14 | $1.00 |
| KY05 | without | [fail](runs/KY05/without-1) [fail](runs/KY05/without-2) [fail](runs/KY05/without-3) | no | 332 s | $0.11 | $0.92 |
| WX03 | with | [pass](runs/WX03/with-1) [pass](runs/WX03/with-2) [pass](runs/WX03/with-3) | yes | 72 s | $0.02 | $0.23 |
| WX03 | without | [pass](runs/WX03/without-1) [pass](runs/WX03/without-2) [pass](runs/WX03/without-3) | yes | 179 s | $0.05 | $0.31 |
<!-- /results -->

"Finished" means that at least two of the three runs pass. Time and cost are the middle value of the runs. "Telegraph" is what the run paid services on Telegraph's test network. "Model" is what the agent's own model use would cost at list price.

**In short:** with our services the agent finished three of the five jobs, and without them two. On the two jobs that both finished, it was faster with ours. Nobody finished CH06 or KY05.

## What the failures showed

- **CH04, without our services.** Two of three runs did not find who controls the token, and one of them could not read the payment or the wallet balances either. All of it was public on Solana's devnet.
- **KY05, both setups.** The job asks how four authorities treat a company owned by sanctioned people. Four of the six runs left out the UN. In all six the grader also questioned one figure: they give the EU test as "50% or more", and the benchmark expects "more than 50%". The EU [changed its guidance to "50% or more" in July 2024](https://www.skadden.com/insights/publications/2024/09/eu-updates-sanctions-best-practices), so we kept the current rule.
- **CH06, both setups.** Both reports left out how many decimals USDC has, and did not say whether "top 10 holders" counts accounts or owners.

After these runs we changed our sanctions service: it now explains the UN's position, and finds a company on every list that has it under another of its listed names. We did not repeat the KY05 runs, so the table shows the service as it was.

## How a run works

- **The agent** is Claude Code with `claude-opus-5-6`. It has web search, web page reading and [Telegraph's MCP server](https://www.npmjs.com/package/@telegraphprotocol/telegraph-protocol-mcp) 2.4.4.
- **The job text** goes in exactly as the benchmark has it. The benchmark has no licence file, so its text is not copied here. Each `run.json` has the text's SHA-256.
- **Limits are the same for both:** 10 minutes of work, $0.05 for one question to Telegraph, $0.25 for the job.
- **The two setups differ in one thing.** With our services, the agent gets a list of the ones that are live, with what each takes. Without them, it has every other service on Telegraph, and ours are hidden from lists and refused by name.
- **Both runs of a pair start together,** so they see the same weather and the same chain.

## How a run is graded

A fresh session gets the benchmark's own grading prompt, the job's list of requirements, the answer, and facts we read ourselves just before the run. It is not told which setup wrote the answer, and the names of our services are masked. A run passes only if every requirement is met.

## What this does not show

- **Our results cannot be set against the published ones.** Those systems used other models, most tries had no web tools, and Telegraph graded them. Our agent finished two of the jobs even without our services.
- **The agent has no shell or code tools.** With them it could read a blockchain by itself, and our on-chain services would help it less.
- **The list is an advantage.** The agent with our services does not have to search for them. Without the list it would have to find them the way any other buyer does.
- **Three runs are few.** Small differences in time or cost can be chance.
- **The agent and the grader are the same model.** It may share blind spots with itself.
- **We picked the jobs** because our services fit them. They say nothing about jobs we do not cover.

## What is in the folders

`runs/<job>/<setup>-<number>` has four files:

| File | What it is |
| --- | --- |
| `answer.md` | The report the agent delivered |
| `calls.jsonl` | Every question to Telegraph and its reply, with the receipts. A reply marked `withheld` came from one of our services, and the agent without them was told that no service answered |
| `run.json` | Time, cost, tools used (with the time of each step in runs made after 13:00 UTC on 30 December), instructions, and the facts we read beforehand |
| `grade.json` | The grader's verdict on each requirement |

## Run it yourself

You need a clone of the benchmark, Claude Code, and a Telegraph API key with a little test balance.

```bash
export BENCH=../specialist-advantage
node --env-file=.env proof/run.ts WX03 with 4
node proof/grade.ts WX03 with 4
node proof/table.ts
```
