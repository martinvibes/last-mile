# Invoice Reconciliation

Compares an invoice with ledger entries using exact decimal arithmetic. Says whether they reconcile, by how much they differ and the likely reason, and checks the invoice's own sums, duplicate postings, payments, credit notes and currencies. Can also match lines against a purchase order and goods receipt.

An agent can find why an invoice and a ledger disagree, to the cent, and name the likely cause, such as two swapped digits or a double posting.

| | |
| --- | --- |
| Task type | `INVOICE_LEDGER_RECONCILE_GENERAL` |
| On Telegraph | `last-mile-invoice`, registration [7841](https://eth-sepolia.blockscout.com/tx/0x9f6b9830aab3e3f74104275f578d601441d3af887e0fd8628e43bf64a906a35c), Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <https://last-mile-services.vercel.app/yaml/invoice.yaml> |
| Code | [src/services/invoice.ts](../../src/services/invoice.ts) |
| Missions | business-commerce |

## Try it

Directly, without a key:

```sh
curl -X POST https://last-mile-services.vercel.app/v1/invoice -H 'content-type: application/json' -d '{"invoice":"INV-1001, total $1,250.00","ledger":"INV-1001 posted $1,205.00; INV-1002 posted $300.00"}'
```

Through Telegraph's MCP server, with the tool `telegraph_ask_miner`:

```json
{
  "miner": "last-mile-invoice",
  "endpoint": "/invoice",
  "method": "POST",
  "payload": {
    "invoice": "INV-1001, total $1,250.00",
    "ledger": "INV-1001 posted $1,205.00; INV-1002 posted $300.00"
  }
}
```

| Input | Needed | What it is |
| --- | --- | --- |
| `invoice` | yes | The invoice with its amounts, as text or JSON, such as "INV-1001, total $1,250.00". |
| `ledger` | yes | The ledger entries with their amounts, as text, JSON or a table with a header row. |
| `purchase_order` | no | The purchase order lines, for a three-way match. |
| `receipt` | no | The goods received, for a three-way match. |
| `tolerance` | no | The largest difference to accept, as an amount in the same currency or a percentage of the invoice, such as 1%. Zero when left out. |

## A real answer

Asked on 2026-12-30: `{"invoice":"INV-1001 dated 2026-03-01, PO-2231, total $1,250.00, net 30","ledger":"INV-1001 posted $1,250.00 on 3 March 2026"}`

> Yes, invoice INV-1001 reconciles. The invoice comes to $1,250.00 and the ledger shows $1,250.00: no difference.

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**20 of 20 right** on the public address, compared with answers worked out by hand. Half of the answers came within 0.5 s; the slowest took 2.4 s. Every question and answer is in [the test record](../../evidence/2026-12-30-invoice.json).

3 of 3 questions with no valid answer were refused:

- `{"invoice":"INV-8841","ledger":"AP ledger 2026-Q3"}`: "Invoice INV-8841 cannot be reconciled from this request. No amount was given for the invoice or the ledger, so there are no two figures to compare. Send the invoice total or its lines, and the ledger entries with their amounts, as text, JSON or a table."
- `{"invoice":"INV-8841 total $500.00","ledger":"Accounts payable"}`: "Invoice INV-8841 cannot be reconciled from this request. No amount was given for the ledger, so there are no two figures to compare. Send the invoice total or its lines, and the ledger entries with their amounts, as text, JSON or a table."
- `{"invoice":"INV-1 $5.00"}`: "Missing 'ledger': The ledger entries with their amounts, as text, JSON or a table with a header row."

## What it does not do

- Compares only the figures sent. It does not open an accounting system or check that the invoice is genuine.
- What is sent is never logged.

## Sources and their terms

Only the figures in the question; no outside source.

This page is written by `node entry/inventory.ts` from the registration, the code and the test record.
