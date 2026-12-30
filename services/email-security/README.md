# Email Security Check

Looks up an email domain's MX, TXT, SPF, DKIM or DMARC record, says whether the DNS lookup succeeded, and judges whether forged mail in the domain's name would be stopped, with the reasons.

An agent can tell whether a forged invoice in a supplier's name would be stopped, from the domain's own published rules.

| | |
| --- | --- |
| Task type | `EMAIL_SECURITY_GENERAL` |
| On Telegraph | `last-mile-email-security`, registration [7837](https://eth-sepolia.blockscout.com/tx/0xaf474fb9b65fdcd1f2bed1b426545a45110dfaa39692d6461c348d963c99f0ea), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/email-security.yaml> |
| Code | [src/services/email.ts](../../src/services/email.ts) |
| Missions | business-commerce, model-economy |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/email-security?domain=google.com&record_type=MX'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-email-security",
  "endpoint": "/email-security",
  "method": "GET",
  "payload": {
    "domain": "google.com",
    "record_type": "MX"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `domain` | yes | Email domain, such as example.com. An email address also works. |
| `record_type` | no | MX, TXT, SPF, DKIM, DMARC, BIMI, MTA-STS, A, AAAA, CNAME, NS, SOA or CAA. MX when left out. |
| `selector` | no | DKIM selector, when you know it. The usual names are tried otherwise. |

## A real answer

Asked on 2026-12-30: `{"domain":"google.com","record_type":"MX"}`

> The MX lookup for google.com succeeded (NOERROR): 1 record, 10 smtp.google.com. Protection against forged mail is strong. DMARC tells receivers to reject mail that fails the checks; SPF ends in ~all; no DKIM key found under the usual names.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with Quad9 through dig. Half of the answers came within 0.7 s; the slowest took 2.2 s. Every question and answer is in [the test record](../../evidence/2026-12-30-email-security.json).

3 of 3 questions with no valid answer were refused:

- `{"domain":"hello","record_type":"MX"}`: ""hello" is not an email domain. Send something like example.com."
- `{"record_type":"MX"}`: "Missing 'domain': Email domain, such as example.com. An email address also works."
- `{"domain":"no-such-mail-domain-5512.com","record_type":"MX"}`: "The MX lookup for no-such-mail-domain-5512.com failed (NXDOMAIN): the name does not exist in DNS."

## What it does not do

- Reads DNS records only, not a particular message.
- DKIM keys sit under names only the owner knows, so a key can exist that is not found.

## Sources and their terms

Cloudflare and Google public DNS resolvers.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
