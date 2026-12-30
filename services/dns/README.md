# DNS Lookup

Looks up A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV and PTR records for a name and says whether any exist, with their values.

An agent can find where a domain points, who receives its mail and what its owner has published, and can tell "no such record" from "the lookup failed".

| | |
| --- | --- |
| Task type | `DNS_RECORD_LOOKUP_GENERAL` |
| On Telegraph | `last-mile-dns`, registration [7432](https://eth-sepolia.blockscout.com/tx/0x942c069a148542d9c339b5c8e8c0b4cbd3abef70d7264b50fca28b5829f9eff5), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/dns.yaml> |
| Code | [src/services/dns.ts](../../src/services/dns.ts) |
| Missions | model-economy |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/dns?name=google.com&record_type=MX'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-dns",
  "endpoint": "/dns",
  "method": "GET",
  "payload": {
    "name": "google.com",
    "record_type": "MX"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `name` | yes | Domain name, such as example.com. For PTR, an IP address also works. |
| `record_type` | yes | A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV or PTR. |

## A real answer

Asked on 2026-12-30: `{"name":"google.com","record_type":"MX"}`

> Yes, google.com has 1 MX record: 10 smtp.google.com.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with Quad9 through dig. Half of the answers came within 0.5 s; the slowest took 0.9 s. Every question and answer is in [the test record](../../evidence/2026-12-30-dns.json).

3 of 3 questions with no valid answer were refused:

- `{"name":"google.com","record_type":"BANANA"}`: ""BANANA" is not a supported record type. Use one of A, NS, CNAME, SOA, PTR, MX, TXT, AAAA, SRV, CAA."
- `{"name":"two words","record_type":"A"}`: ""two words" is not a domain name. Send something like example.com."
- `{"name":"dnssec-failed.org","record_type":"A"}`: "The A records of dnssec-failed.org could not be confirmed: either the domain's name servers are failing or its DNSSEC signatures do not check out (Google Public DNS got error code 2), so this is not a yes or a no."

## What it does not do

- Reads public DNS as two large resolvers see it. Names that exist only inside a private network are not visible.

## Sources and their terms

Cloudflare and Google public DNS resolvers.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
