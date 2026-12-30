# Purchase Order Check

Verifies US federal and Australian Government purchase orders by number against the public contract registers. For a private order, checks the order record you send against the number, vendor, amount, limit and its own arithmetic, and says plainly when there is nothing to check against.

An agent can check a purchase order against the public contract register, or check a private order's own record for the wrong vendor, a broken limit or a wrong sum.

| | |
| --- | --- |
| Task type | `PURCHASE_ORDER_VERIFY_GENERAL` |
| On Telegraph | `last-mile-purchase-order`, registration [7842](https://eth-sepolia.blockscout.com/tx/0x9b5e0adaaa2b93114f34fc5b64ec4079efcc3580dcf612d7bed886908cc13865), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/purchase-order.yaml> |
| Code | [src/services/purchase-order.ts](../../src/services/purchase-order.ts) |
| Missions | business-commerce |

## Try it

Directly, without a key:

```sh
curl 'https://last-mile-services.vercel.app/v1/purchase-order?po_number=SPE4A624P1234&vendor=Dutch+Valley+Supply+Co'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-purchase-order",
  "endpoint": "/purchase-order",
  "method": "GET",
  "payload": {
    "po_number": "SPE4A624P1234",
    "vendor": "Dutch Valley Supply Co"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `po_number` | yes | Purchase order or contract number, such as SPE4A624P1234, CN4100000 or PO-2231. |
| `vendor` | yes | Vendor the order was placed with. |
| `amount` | no | Amount you expect on the order, such as 42000 USD. |
| `record` | no | The order itself, as text, JSON or a table. Needed for private orders. |
| `limit` | no | Budget or approval limit the order must stay within. |

## A real answer

Asked on 2026-12-30: `{"po_number":"SPE4A624P1234","vendor":"Dutch Valley Supply Co"}`

> Yes, order SPE4A624P1234 is verified. USAspending.gov, the US federal spending record, records a purchase order placed with DUTCH VALLEY SUPPLY CO. by the Defense Logistics Agency on 2023-10-13 for 0.00 USD. Zero means that no money is committed to it now, even if it was when the order was placed.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with the US government's separate procurement feed (FPDS), and answers fixed by hand. Half of the answers came within 1.2 s; the slowest took 3.2 s. Every question and answer is in [the test record](../../evidence/2026-12-30-purchase-order.json).

3 of 3 questions with no valid answer were refused:

- `{"po_number":"PO-2231","vendor":"Acme"}`: "No, PO-2231 with Acme could not be verified. Private purchase orders are in no public register and no order record was sent. This does not show that the order is fake. Send the order itself as "record" (text, JSON or a table) to check its vendor, amount and …"
- `{"po_number":"the order","vendor":"Acme"}`: ""the order" does not contain a purchase order number. Send something like PO-2231."
- `{"po_number":"PO-2231"}`: "Missing 'vendor': Vendor the order was placed with."

## What it does not do

- Only US federal and Australian Government orders can be looked up by number.
- US defence orders appear up to 90 days late.
- What is sent is never logged.

## Sources and their terms

USAspending.gov (US government data, public domain); AusTender (Australian government, its copyright notice applies).

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
