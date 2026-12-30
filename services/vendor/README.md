# Vendor Check

Checks an EU VAT number in the European Commission's VIES register, compares the registered name with the vendor, finds the company in the global LEI register, and screens it against the US, UK, EU and UN sanctions lists. Says so when a national register is down instead of calling the number invalid.

An agent can check a new supplier before the first payment: the VAT number, the name it is registered to, the company register and four sanctions lists in one answer.

| | |
| --- | --- |
| Task type | `VENDOR_VERIFY_GENERAL` |
| On Telegraph | `last-mile-vendor`, registration [7443](https://eth-sepolia.blockscout.com/tx/0xe7485f4ec51fa3c62d2fd5e253ff098912e21688a8155b5479d0edb31e1e846d), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/vendor.yaml> |
| Code | [src/services/vendor.ts](../../src/services/vendor.ts) |
| Missions | business-commerce |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/vendor?vendor=Google+Ireland+Limited&vat_number=IE6388047V'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-vendor",
  "endpoint": "/vendor",
  "method": "GET",
  "payload": {
    "vendor": "Google Ireland Limited",
    "vat_number": "IE6388047V"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `vendor` | no | Company name, such as Google Ireland Limited. |
| `vat_number` | no | VAT number with its country code first, such as IE6388047V. A 20-character LEI also works. |

## A real answer

Asked on 2026-12-30: `{"vendor":"Google Ireland Limited","vat_number":"IE6388047V"}`

> Yes, IE6388047V is a valid VAT number, registered to GOOGLE IRELAND LIMITED, 3RD FLOOR, GORDON HOUSE, BARROW STREET, DUBLIN 4, which matches Google Ireland Limited. Companies Registration Office (Ireland) lists GOOGLE IRELAND LIMITED, number 368047, GORDON HOUSE, BARROW STREET, DUBLIN 4. No close match on the US, UK, EU or UN sanctions lists.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**19 of 20 right** on the public address, compared with the Commission's separate SOAP service. Half of the answers came within 3.9 s; the slowest took 10.7 s. Every question and answer is in [the test record](../../evidence/2026-12-30-vendor.json).

Counted as wrong:

- `{"vendor":"LEGO","vat_number":"DK47458714"}`

3 of 3 questions with no valid answer were refused:

- `{"vendor":"Google","vat_number":"6388047V"}`: ""6388047V" is not a VAT number with a country code in front, such as IE6388047V, so no VAT number was checked. The global LEI register lists GOOGLE LLC, number 3582691, C/O CORPORATION SERVICE COMPANY, 251 LITTLE FALLS DRIVE, 19808 WILMINGTON, Delaware, US. …"
- `{"vendor":"Tesco PLC","vat_number":"GB220430231"}`: "GB220430231 is not in the EU's VAT register, which covers EU countries and Northern Ireland only, so it was not checked. UK numbers can be checked at https://www.gov.uk/check-uk-vat-number. The global LEI register lists TESCO PLC, number 00445790, TESCO …"
- `{"vat_number":"hello"}`: "Send the VAT number with its two-letter country code first, such as IE6388047V."

## What it does not do

- VAT numbers of EU countries and Northern Ireland only.
- When a national register is down the answer says so. It never calls such a number invalid.
- A valid number shows that a business is registered, not that it is solvent.

## Sources and their terms

VIES, the European Commission's VAT register; the global LEI register (CC0); the four sanctions lists named above.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
