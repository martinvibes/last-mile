# Vulnerability Triage

Gives a CVE's CVSS base score and says whether to patch now, soon or later, using CISA's Known Exploited Vulnerabilities catalogue and the EPSS chance of exploitation. Several CVE ids are ranked, worst first.

A security agent can rank a list of weaknesses by what attackers are really using, not by score alone.

| | |
| --- | --- |
| Task type | `VULNERABILITY_TRIAGE_GENERAL` |
| On Telegraph | `last-mile-vuln-triage`, registration [7839](https://eth-sepolia.blockscout.com/tx/0x4e84581a9f82d198b54f13d7c34573b7b1c556e311b0615b89da3b68e7115898), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/vuln-triage.yaml> |
| Code | [src/services/triage.ts](../../src/services/triage.ts) |
| Missions | model-economy, web3-defi |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/vuln-triage?cve_id=CVE-2021-44228'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-vuln-triage",
  "endpoint": "/vuln-triage",
  "method": "GET",
  "payload": {
    "cve_id": "CVE-2021-44228"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `cve_id` | yes | CVE id, such as CVE-2021-44228. Up to 10, separated by commas, to rank them. |

## A real answer

Asked on 2026-12-30: `{"cve_id":"CVE-2021-44228"}`

> The CVSS v3.1 base score of CVE-2021-44228 is 10 (critical), scored by NVD. It is in CISA's Known Exploited Vulnerabilities catalogue, added 2021-12-10 with a fix due by 2021-12-24, and ransomware groups have used it. EPSS puts the chance of attack in the next 30 days at over 99.9%. Priority: patch now. Apache Log4j2 2.0-beta9 through 2.15.0 (excluding security releases 2.12.2, 2.12.3, and 2.3.1) JNDI features used in configuration, log messages, and parameters do not protect against attacker controlled LDAP and other JNDI related endpoints. An attacker who…

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**18 of 20 right** on the public address, compared with Shodan CVEDB. Half of the answers came within 0.6 s; the slowest took 2.9 s. Every question and answer is in [the test record](../../evidence/2026-12-30-vuln-triage.json).

Counted as wrong:

- `{"cve_id":"CVE-2020-1472"}`
- `{"cve_id":"CVE-2018-13379"}`

Both differ from the comparison source on the score only. The service gives the US database's own score (10 and 9.8); the comparison holds the software maker's (5.5 and 9.1). The answer on known attacks is the same in both.

3 of 3 questions with no valid answer were refused:

- `{"cve_id":"the logging flaw"}`: ""the logging flaw" does not contain a CVE id. Send something like CVE-2021-44228."
- `{"cve_id":"CVE-2023-9999999"}`: "CVE-2023-9999999 was not found in the NVD or at CVE.org, so it has no score. It is not in CISA's Known Exploited Vulnerabilities catalogue (list of 2026-12-30)."
- `{}`: "Missing 'cve_id': CVE id, such as CVE-2021-44228. Up to 10, separated by commas, to rank them."

## What it does not do

- It does not know how exposed or important your own system is.

## Sources and their terms

CISA's list of exploited vulnerabilities (CC0); FIRST EPSS (free and open); NVD (US government data, public domain); OSV for GitHub advisory numbers (CC BY 4.0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
