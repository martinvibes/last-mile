# Company Register Lookup

Says whether a company is active, with its registered legal name, number, address and start date. Reads the national registers of Norway, France, Czechia, Finland and Ireland, and the global LEI register for every other country. Finds companies by legal name, company number or LEI, and by a former or trading name where the register records one.

An agent can settle which legal company it is dealing with: registered name, number, address, start date and whether it is still active.

| | |
| --- | --- |
| Task type | `CORPORATE_REGISTRY_LOOKUP_GENERAL` |
| On Telegraph | `last-mile-company`, registration [7840](https://eth-sepolia.blockscout.com/tx/0x5ac40c9214a336e735d161de314c9c65bf5c66ba88a8a4bbc8fa95fe8089931c), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/company.yaml> |
| Code | [src/services/company.ts](../../src/services/company.ts) |
| Missions | business-commerce, legal, institutional-markets, commodities, asset-management |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/company?company=Equinor+ASA&jurisdiction=Norway'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-company",
  "endpoint": "/company",
  "method": "GET",
  "payload": {
    "company": "Equinor ASA",
    "jurisdiction": "Norway"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `company` | yes | Company name, company number or LEI, such as Equinor ASA. |
| `jurisdiction` | no | Country, US state or Canadian province of registration, such as Norway or Delaware. |

## A real answer

Asked on 2026-12-30: `{"company":"Metcash","jurisdiction":"Australia"}`

> METCASH LIMITED was last listed as active in the global LEI register, but its entry was due for renewal on 2019-11-21 and was not renewed, so it may have closed or merged since. Its registration number is 112 073 480 in Australia, its registered address is 1 Thomas Holt Drive, 2113 Macquarie Park, AU.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with Companies House (UK), the Australian Business Register, the global LEI register for national answers, and answers fixed by hand. Half of the answers came within 1.2 s; the slowest took 3.0 s. Every question and answer is in [the test record](../../evidence/2026-12-30-company.json).

3 of 3 questions with no valid answer were refused:

- `{"company":"Zxqv Blorptech Nonesuch Ltd","jurisdiction":"Germany"}`: "No company called Zxqv Blorptech Nonesuch Ltd was found in Germany in the global LEI register. This does not show that it does not exist, because that register lists only companies that hold an LEI."
- `{"company":"???","jurisdiction":"Norway"}`: """ is not a company name. Send something like Equinor ASA."
- `{"jurisdiction":"Norway"}`: "Missing 'company': Company name, company number or LEI, such as Equinor ASA."

## What it does not do

- National registers of Norway, France, Czechia, Finland and Ireland. Elsewhere the global LEI register is used, which lacks most small companies.
- Several companies can share a name. The answer then lists them and picks none.

## Sources and their terms

National registers of Norway (NLOD 2.0), France (Licence Ouverte), Czechia (ARES), Finland (CC BY 4.0) and Ireland (CC BY 4.0); the global LEI register (CC0).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
