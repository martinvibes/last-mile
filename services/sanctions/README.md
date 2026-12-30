# Sanctions Screening

Screens a person, company, ship or crypto address against the US (OFAC), UK, EU and UN sanctions lists. Returns close matches with a score, what each listing restricts, and the date of each list. Can also add up the shares of listed owners.

An agent can screen a counterparty on four official lists at once and see the entry number, the score of the match, what the listing restricts and how old each list is.

| | |
| --- | --- |
| Task type | `SANCTIONS_SCREENING_MATCH_GENERAL` |
| On Telegraph | `last-mile-sanctions`, registration [7442](https://eth-sepolia.blockscout.com/tx/0x77882e0875a4593cd0287bb2890cee2df548c9b66d7d19d2a399bcd7484e6270), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/sanctions.yaml> |
| Code | [src/services/sanctions.ts](../../src/services/sanctions.ts) |
| Missions | stablecoin, legal, business-commerce, institutional-markets, exchange, commodities, conflict-intelligence |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/sanctions?name=Igor+Sechin'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-sanctions",
  "endpoint": "/sanctions",
  "method": "GET",
  "payload": {
    "name": "Igor Sechin"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `name` | yes | Name of the person, organisation or ship, in Latin letters, or a crypto address. |
| `owners` | no | Owners and their shares, such as "Jane Doe 30%, John Roe 25%". Used to apply the US, UK and EU ownership thresholds. |

## A real answer

Asked on 2026-12-30: `{"name":"Vladimir Putin"}`

> Yes, the name "Vladimir Putin" is on the US (entry 35096), UK (entry RUS0251) and EU (entry EU.7510.16) sanctions lists, listed as Vladimir Vladimirovich PUTIN. US OFAC Specially Designated Nationals (SDN) list: US persons may not deal with the listed party, and its assets under US control are blocked. No match by that name on the UN list. A shared name is not proof that it is the same person: compare born 07 Oct 1952, nationality Russia.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with answers fixed by hand, and OFAC's own live search page for each US match. Half of the answers came within 0.5 s; the slowest took 4.0 s. Every question and answer is in [the test record](../../evidence/2026-12-30-sanctions.json).

3 of 3 questions with no valid answer were refused:

- `{"name":"???"}`: "Send the name in Latin letters, such as Igor Sechin."
- `{"name":"Example Ltd","owners":"Jane Doe 80%, John Roe 40%"}`: "The owners' shares add up to more than 100%."
- `{"name":"Example Ltd","owners":"nobody"}`: "Give each owner with a percentage, such as "Jane Doe 30%, John Roe 25%"."

## What it does not do

- Names, and addresses the lists themselves publish. It does not follow money or find linked addresses.
- The EU list covers asset freezes, not the separate annexes on finance and trade.
- A screening aid, not legal advice. A close name is shown as a possible match for a person to decide.

## Sources and their terms

OFAC (US government data, public domain); UK Sanctions List (Open Government Licence 3.0); EU consolidated list (European Commission, reuse with attribution); UN Security Council consolidated list (UN terms of use).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
