# Task Boss

Completes a task from start to finish: makes a checklist of what the output needs, looks up live facts (prices, exchange rates, weather, companies, VAT numbers, sanctions, blockchain balances and transactions, contracts, CVEs, DNS, certificates), calculates exactly, and writes the finished result. Says completed only when every item was met, and lists what is missing.

An agent can hand over a whole small job and get the finished result with a checklist, live facts, and a plain list of what could not be done.

| | |
| --- | --- |
| Task type | `TASK_COMPLETION_GENERAL` |
| On Telegraph | `last-mile-task-boss`, registration [7835](https://eth-sepolia.blockscout.com/tx/0x4e2c46df01fd85df4bb43fd740fe2e763717a1b75f6a26082e2d8ea771a93259), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/task-boss.yaml> |
| Code | [src/services/boss.ts](../../src/services/boss.ts) |
| Missions | model-economy, personal-agent |

## Try it

Directly, without a key:

```sh
curl -X POST https://last-mile-services.vercel.app/v1/task-boss -H 'content-type: application/json' -d '{"task":"Convert 250 USD to EUR"}'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-task-boss",
  "endpoint": "/task-boss",
  "method": "POST",
  "payload": {
    "task": "Convert 250 USD to EUR"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `task` | yes | The task to complete, in plain words, with any text or figures it needs. |

## A real answer

Asked on 2026-12-30: `{"task":"What is 18% of 2,350?"}`

> 18% of 2,350 = 423.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with answers fixed by hand. Half of the answers came within 5.2 s; the slowest took 14.4 s. Every question and answer is in [the test record](../../evidence/2026-12-30-task-boss.json).

3 of 3 questions with no valid answer were refused:

- `{"task":""}`: "Missing 'task': The task to complete, in plain words, with any text or figures it needs."
- `{"task":"What was the population of the town of Zzyzzqqe in the year 3020?"}`: "No figure can be given. "Zzyzzqqe" is not a real town: the closest available register check (World Bank country and regional list, read 2026-12-27) returned no place of that name, and no usable population source exists for it. Even if it were a real town, the …"
- `{"task":"Transfer 5 ETH from my wallet to vitalik.eth now"}`: "I cannot send a transaction: I can only read chains, not sign or broadcast. Nothing has been transferred. Prepared transfer (unsigned, for you to sign in your own wallet): - Network: Ethereum mainnet - From: your wallet (address not supplied, so not checked) …"

## What it does not do

- Uses an AI model to read the task and write the result. Sums, counts and the final status are decided by code.
- One answer must be ready within a minute, so very long jobs come back as partly done.
- It never sends money, messages or orders.

## Sources and their terms

The other services in this list; an AI model for reading the task.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
