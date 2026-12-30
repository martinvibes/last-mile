# Contract Check

Checks a smart contract. Send Solidity source, EVM bytecode, or a contract address and chain: it names known faults with function, line, SWC number and fix, and says who can mint, freeze, pause or upgrade. For Solana tokens it reads the mint and freeze authority. Questions about contract faults in general are explained in words. An automated check, not a full audit.

An agent can learn who can mint, freeze, pause or upgrade a token, and which known faults its code has, with function and line, before money goes in.

| | |
| --- | --- |
| Task type | `SMART_CONTRACT_AUDIT_GENERAL` |
| On Telegraph | `last-mile-contract-audit`, registration [7445](https://eth-sepolia.blockscout.com/tx/0x23ab8c3c645440bfad9a9045f3cfbb71146bb2f2141a0b4d7cb9b7d4ccf3fd28), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/contract-audit.yaml> |
| Code | [src/services/audit.ts](../../src/services/audit.ts) |
| Missions | web3-defi, exchange |

## Try it

Directly, without a key:

```sh
curl -X POST https://last-mile-services.vercel.app/v1/contract-audit -H 'content-type: application/json' -d '{"contract":"0xdAC17F958D2ee523a2206206994597C13D831ec7","chain":"Ethereum"}'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-contract-audit",
  "endpoint": "/contract-audit",
  "method": "POST",
  "payload": {
    "contract": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    "chain": "Ethereum"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `question` | no | The user's whole request, copied word for word, with any code or contract address in it. Always send this, also when the other inputs are filled. |
| `source` | no | The source code or bytecode to check, exactly as written, with its line breaks. Use this when the question includes code. |
| `contract` | no | The contract or token address, with its chain if known: "0x… on Base". Use this when the question names a deployed contract. A well-known contract name or token symbol also works. |
| `chain` | no | Chain name, if it is not already part of contract. |

## A real answer

Asked on 2026-12-30: `{"source":"\n\n\n\n\n\n\npragma solidity ^0.4.0;\n\ncontract SimpleSuicide {\n\n  function sudicideAnyone() {\n    selfdestruct(msg.sender);\n  }\n\n}"}`

> The code has a critical fault: sudicideAnyone() at line 13 calls selfdestruct(msg.sender) with no access check, so any caller can destroy the contract immediately and receive its entire balance. Require an owner or authorized role before self-destruction, for example by checking msg.sender against a stored owner set at deployment. The Solidity ^0.4.0 pragma at line 8 is outdated, but this contract performs no arithmetic or complex logic where a compiler defect can actually manifest, so that is general advice rather than a concrete fault here. This is an automated check, not a full audit by a person.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**18 of 20 right** on the public address, compared with SmartBugs Curated (faults labelled by researchers, contracts kept aside while the rules were written) and GoPlus token security. Half of the answers came within 8.5 s; the slowest took 42.4 s. Every question and answer is in [the test record](../../evidence/2026-12-30-contract-audit.json).

Counted as wrong:

- `{"source":"\n\n\n\n\n\npragma solidity ^0.4.25;\n\ncontract DosNumber {\n\n    uint numElements = 0;\n    uint[] array;\n\n    function insertNnumbers(uint value,uint numbers) public {\n\n\n\n        for(uint …`
- `{"contract":"0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48","chain":"Ethereum"}`

One labelled denial-of-service loop was not found. For USDC the comparison source says no new tokens can be made; the service says they can, because the contract has a minter role.

4 of 4 questions with no valid answer were refused:

- `{"contract":"0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045","chain":"Ethereum"}`: "There is no contract at 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 on Ethereum, so nothing was checked. It may be an ordinary wallet, or a contract on another chain."
- `{"source":"def add(a, b):\n    return a + b"}`: "This is not Solidity code. The fixed rules here cover Solidity only, so it was not checked and nothing is claimed about it."
- `{"contract":"0x123"}`: "0x123 is not a complete address, so nothing was checked. To have a contract checked, send its Solidity source, or its full address and chain."
- `{"question":"Audit my staking contract for vulnerabilities"}`: "The request holds no Solidity code, no contract address and no contract name known here, so nothing was checked. To have a contract checked, send its Solidity source, or its full address and chain."

## What it does not do

- An automated check, not a full audit by a person. It cannot see mistakes in the business logic.
- On 71 public test contracts kept aside while the rules were written, it pointed at the right place for 60 of 71 labelled faults.
- Only published source code can be read line by line. Otherwise it reads the bytecode and says so.

## Sources and their terms

Contract source code published on Sourcify (each contract has its own licence); public blockchain nodes; tested on SmartBugs Curated (Apache 2.0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
