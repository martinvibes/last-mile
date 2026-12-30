# Do the services help an agent finish real work?

Telegraph published [a benchmark of commercial research jobs](https://github.com/telegraphprotocol/specialist-advantage). We took five of its jobs that need facts our services sell, and gave each one to the same AI agent several times: with our services on offer, and without them.

**These are our own tests, graded by an AI model we ran ourselves.** Every finished run is published here, whether it passed or not, so you can check or repeat it.

## Results

<!-- results -->
| Job | Our services | Runs | Finished | Time | Telegraph | Model |
| --- | --- | --- | --- | --- | --- | --- |
| CH05 | with | [pass](runs/CH05/with-1) [pass](runs/CH05/with-2) [pass](runs/CH05/with-3) | yes | 259 s | $0.09 | $0.71 |
| CH05 | without | [pass](runs/CH05/without-1) [pass](runs/CH05/without-2) [pass](runs/CH05/without-3) | yes | 371 s | $0.05 | $1.07 |
| CH06 | with | [fail](runs/CH06/with-1) | 1 of 3 runs done | 418 s | $0.13 | $0.86 |
| CH06 | without | [fail](runs/CH06/without-1) | 1 of 3 runs done | 361 s | $0.11 | $0.87 |
| WX03 | with | [pass](runs/WX03/with-1) [pass](runs/WX03/with-2) [pass](runs/WX03/with-3) | yes | 72 s | $0.02 | $0.23 |
| WX03 | without | [pass](runs/WX03/without-1) [pass](runs/WX03/without-2) [pass](runs/WX03/without-3) | yes | 179 s | $0.05 | $0.31 |
<!-- /results -->

"Finished" means that at least two of the three runs pass. Time and cost are the middle value of the runs. "Telegraph" is what the run paid services on Telegraph's test network. "Model" is what the agent's own model use would cost at list price.

## How a run works

- **The agent** is Claude Code with `claude-opus-5-6`. It has web search, web page reading and [Telegraph's MCP server](https://www.npmjs.com/package/@telegraphprotocol/telegraph-protocol-mcp) 2.4.4.
- **The job text** goes in exactly as the benchmark has it. The benchmark has no licence file, so its text is not copied here. Each `run.json` has the text's SHA-256.
- **Limits are the same for both:** 10 minutes of work, $0.05 for one question to Telegraph, $0.25 for the job.
- **The two setups differ in one thing.** With our services, the agent gets a list of the ones that are live, with what each takes. Without them, it has every other service on Telegraph, and ours are hidden from lists and refused by name.
- **Both runs of a pair start together,** so they see the same weather and the same chain.

## How a run is graded

A fresh session gets the benchmark's own grading prompt, the job's list of requirements, the answer, and facts we read ourselves just before the run. It is not told which setup wrote the answer, and the names of our services are masked. A run passes only if every requirement is met.

## What this does not show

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
