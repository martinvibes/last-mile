# Certificate Check

Connects to a host, reads its TLS certificate and says whether it is valid now: trusted chain, matching name, dates, and whether the issuer has revoked it.

An agent can check that a site's certificate is genuine, current and not withdrawn before it sends anything there.

| | |
| --- | --- |
| Task type | `SSL_VERIFICATION_CERT` |
| On Telegraph | `last-mile-ssl`, registration [7437](https://eth-sepolia.blockscout.com/tx/0x9db77593880ddfb9161013fdb831a467bf1791028184991aa67e5c7cbf75508e), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/ssl.yaml> |
| Code | [src/services/ssl.ts](../../src/services/ssl.ts) |
| Missions | model-economy, consumer-platform |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/ssl?host=github.com'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-ssl",
  "endpoint": "/ssl",
  "method": "GET",
  "payload": {
    "host": "github.com"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `host` | yes | Host name or https address, such as example.com or example.com:8443. |

## A real answer

Asked on 2026-12-30: `{"host":"google.com"}`

> Yes, the certificate for google.com is valid. It was issued by Google Trust Services WR2 and runs until 2027-02-22, 53 days from now.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with curl on this computer. Half of the answers came within 0.5 s; the slowest took 5.6 s. Every question and answer is in [the test record](../../evidence/2026-12-30-ssl.json).

3 of 3 questions with no valid answer were refused:

- `{"host":"127.0.0.1"}`: "127.0.0.1 does not point to a public address, so it was not contacted."
- `{"host":"no-such-host-7731.example.com"}`: "no-such-host-7731.example.com does not exist or has no address, so there is no certificate to check."
- `{"host":"localtest.me"}`: "localtest.me does not point to a public address, so it was not contacted."

## What it does not do

- Checks the chain against Mozilla's list of authorities, the name, the dates and withdrawal. It does not judge the site itself.
- Private and local addresses are refused.

## Sources and their terms

The certificate the server itself presents, and its issuer's revocation list.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
