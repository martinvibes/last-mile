# CVE Lookup

CVSS v3 base score (or v4 where there is no v3), severity, description and references for a CVE id, from the US National Vulnerability Database and checked against CVE.org.

A security agent can read how serious a known weakness is, from the official database, and see when the maker of the software scored it differently.

| | |
| --- | --- |
| Task type | `CVE_LOOKUP_CVSS` |
| On Telegraph | `last-mile-cve`, registration [7436](https://eth-sepolia.blockscout.com/tx/0xfc90e8afeea03ca1bfdbea852930fd9ad6dd41faba019e0bab9d1c29aae4d5d2), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/cve.yaml> |
| Code | [src/services/cve.ts](../../src/services/cve.ts) |
| Missions | model-economy |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/cve?cve_id=CVE-2021-44228'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-cve",
  "endpoint": "/cve",
  "method": "GET",
  "payload": {
    "cve_id": "CVE-2021-44228"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `cve_id` | yes | CVE id, such as CVE-2021-44228. |

## A real answer

Asked on 2026-12-30: `{"cve_id":"CVE-2021-44228"}`

> The CVSS v3.1 base score of CVE-2021-44228 is 10 (critical), scored by NVD. Apache Log4j2 2.0-beta9 through 2.15.0 (excluding security releases 2.12.2, 2.12.3, and 2.3.1) JNDI features used in configuration, log messages, and parameters do not protect against attacker controlled LDAP and other JNDI related endpoints. An attacker who can control log messages or log message parameters can execute arbitrary code loaded from LDAP servers when message lookup substitution is…

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**19 of 20 right** on the public address, compared with Shodan CVEDB. Half of the answers came within 0.5 s; the slowest took 2.4 s. Every question and answer is in [the test record](../../evidence/2026-12-30-cve.json).

Counted as wrong:

- `{"cve_id":"CVE-2020-1472"}`

For CVE-2020-1472 the comparison source holds the software maker's score, 5.5. The service gives the US database's own score, 10, and names the maker's 5.5 in the same answer.

3 of 3 questions with no valid answer were refused:

- `{"cve_id":"CVE-2099-99999"}`: "CVE-2099-99999 was not found at CVE.org, so it has no score. NVD could not be reached just now, so this comes from CVE.org alone."
- `{"cve_id":"the logging flaw"}`: ""the logging flaw" does not contain a CVE id. Send something like CVE-2021-44228."
- `{"cve_id":"CVE-2023-9999999"}`: "CVE-2023-9999999 was not found in the NVD or at CVE.org, so it has no score."

## What it does not do

- CVSS version 4 is used only where no version 3 score exists, and the answer names the version.
- CVE numbers only; other kinds of advisory number are refused.

## Sources and their terms

NVD (US government data, public domain), also through the fkie-cad copy on GitHub; the CVE Program's own records.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
