import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoice } from '../src/services/invoice.ts';
import { BadInput } from '../src/kit/types.ts';

const run = async (inv: unknown, ledger: unknown, more: Record<string, unknown> = {}) => {
  const s = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  return invoice.run({ invoice: s(inv), ledger: s(ledger), ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, s(v)])) });
};
const agrees = async (inv: unknown, ledger: unknown, why = '') => { const r = await run(inv, ledger); assert.equal(r.fields.reconciled, true, `${why} ${r.answer}`); assert.equal(r.fields.discrepancy, 0); return r; };
const differs = async (inv: unknown, ledger: unknown, by: number) => { const r = await run(inv, ledger); assert.equal(r.fields.reconciled, false, r.answer); assert.equal(r.fields.discrepancy, by, r.answer); return r; };

test('the same figure on both sides reconciles', async () => {
  const r = await agrees('INV-1001 dated 2026-03-01, PO-2231, total $1,250.00, net 30', 'INV-1001 posted $1,250.00 on 3 March 2026');
  assert.match(r.answer, /^Yes, .*INV-1001.*reconciles/);
  assert.equal(typeof r.fields.explanation, 'string');
  assert.equal(r.fields.invoice_amount, 1250);
  assert.equal(r.fields.ledger_amount, 1250);
  await agrees('500', '500.00');
  await agrees('Invoice 8841: USD 4,200', { ref: '8841', amount: 4200, currency: 'USD' });
});

test('a difference is measured, and swapped digits are suggested', async () => {
  const r = await differs('Invoice INV-7 total 1,250.00 USD', 'INV-7 1,205.00 USD', 45);
  assert.match(r.answer, /^No, /);
  assert.match(r.answer, /45\.00/);
  assert.match(r.answer, /less than the invoice/);
  assert.match(r.answer, /two digits/i);
  await differs('Total: $1,150.00', 'Ledger balance $1,200.00', 50);
});

test('only the entries for this invoice count', async () => {
  await agrees('INV-8841 total $4,200.00', 'INV-8840 $900.00; INV-8841 $4,200.00; INV-8842 $1,300.00');
  await agrees('INV-8841, total $4,200.00', 'INV-8840 $900.00, INV-8841 $4,200.00, INV-8842 $1,300.00');
  await agrees('INV-8841 total $300.00', 'Posted $100.00 for INV-8841 on 01/03/2026\nPosted $200.00 for INV-8841 on 02/03/2026\nPosted $75.00 for INV-9');
});

test('lines and tax are added when there is no total, exactly', async () => {
  const r = await agrees('10 widgets @ $25.00, 2 hours of setup at $80, VAT 10%: $41.00', '$451.00');
  assert.equal(r.fields.invoice_amount, 451);
  await agrees({ number: 'A1', lines: [{ description: 'a', amount: 0.1 }, { description: 'b', amount: 0.2 }] }, [{ ref: 'A1', amount: 0.3 }]);
  await agrees({ invoice_number: 'A2', items: [{ description: 'Desk', quantity: 3, unit_price: '149.99' }], tax: '45.00', total: '494.97' }, { entries: [{ invoice: 'A2', debit: 494.97 }] });
});

test('a balanced journal counts once', async () => {
  await agrees('INV-5 total 110.00', [{ ref: 'INV-5', account: 'Office costs', debit: 100, credit: 0 }, { ref: 'INV-5', account: 'VAT', debit: 10 }, { ref: 'INV-5', account: 'Accounts payable', credit: 110 }]);
  await agrees('INV-5 total 110.00', 'INV-5: Dr Office costs 100.00, Dr VAT 10.00, Cr Accounts payable 110.00');
  const r = await run('INV-5 total 110.00', 'INV-5: Dr Office costs 100.00, Cr Accounts payable 110.00');
  assert.equal(r.fields.reconciled, true);
  assert.match(r.answer, /debits .*100\.00.* credits .*110\.00/i);
});

test('an invoice posted twice does not reconcile', async () => {
  const r = await differs('INV-9 total $700.00', 'INV-9 posted $700.00 on 2 May; INV-9 posted $700.00 on 9 May', 700);
  assert.match(r.answer, /twice/);
});

test('payments are reported apart from the posting', async () => {
  const r = await agrees('INV-3 total $500.00', 'INV-3 posted $500.00; INV-3 payment $300.00');
  assert.equal(r.fields.paid, 300);
  assert.equal(r.fields.outstanding, 200);
  const only = await differs('INV-3 total $500.00', 'INV-3 payment received $300.00', 200);
  assert.match(only.answer, /paid|payment/i);
});

test('a credit note in the ledger is taken off', async () => {
  const r = await differs('INV-4 total $500.00', 'INV-4 posted $500.00; credit note CN-1 for INV-4 $50.00', 50);
  assert.match(r.answer, /credit/i);
  await agrees({ ref: 'INV-4', total: 500 }, [{ ref: 'INV-4', type: 'invoice', amount: 450 }, { ref: 'INV-4', type: 'invoice', amount: 100 }, { ref: 'INV-4', type: 'credit note', amount: -50 }]);
});

test('different currencies are never subtracted', async () => {
  for (const inv of ['INV-2 total USD 1,000.00', 'INV-2 total $1,000.00']) {
    const r = await run(inv, 'INV-2 posted €1,000.00');
    assert.equal(r.fields.reconciled, false);
    assert.ok(!('discrepancy' in r.fields));
    assert.match(r.answer, /(USD|dollars).*EUR/);
  }
  await agrees('INV-2 total $1,000.00', 'INV-2 AUD 1,000.00', 'a dollar sign can mean any dollar');
});

test('an invoice that is missing from the ledger is named, with the entry it may be hiding under', async () => {
  const r = await differs('INV-8841 total $4,200.00', 'INV-8840 $900.00; INV-8824 $4,200.00', 4200);
  assert.match(r.answer, /INV-8841 is not in the ledger/);
  assert.match(r.answer, /INV-8824/);
});

test('without figures there is no verdict, only what is needed', async () => {
  for (const [a, b] of [['INV-8841', 'AP ledger 2026-Q3'], ['INV-8841 total $500.00', 'Accounts payable'], ['INV-8841', '$500.00']]) {
    const r = await run(a, b);
    assert.ok(!('reconciled' in r.fields), a);
    assert.ok(!('discrepancy' in r.fields));
    assert.match(r.answer, /cannot be reconciled/i);
    assert.match(r.answer, /amount/i);
  }
  await assert.rejects(run('???', '$5.00'), BadInput);
});

test("an invoice's own arithmetic is checked", async () => {
  const r = await agrees({ ref: 'INV-6', lines: [{ description: 'Chair', qty: 4, unit_price: 50, amount: 220 }], tax: 20, total: 240 }, 'INV-6 240.00');
  assert.match(r.answer, /4 × 50\.00 is 200\.00, not 220\.00/);
  const s = await agrees('Subtotal $100.00, tax $10.00, total $115.00', '$115.00');
  assert.match(s.answer, /110\.00, not .*115\.00/);
});

test('number styles from around the world', async () => {
  await agrees('Rechnung 77, Summe 1.234,56 €', '77: 1234.56 EUR');
  await agrees('Facture 12: total 1 234,50 EUR', '1.234,50 EUR');
  await agrees('INV-1 total ₹1,23,456.00', 'INV-1 INR 123456');
  await agrees('INV-1 total $42k', 'INV-1 $42,000');
  await agrees('INV-1 total ¥50000', 'INV-1 JPY 50,000');
  await differs('INV-1 total $100.00', 'INV-1 ($100.00)', 200);
});

test('a table with a header row is read by its columns', async () => {
  await agrees('INV-22 total 1,540.00', 'date,ref,description,debit,credit\n2026-04-01,INV-21,Paper,300.00,\n2026-04-02,INV-22,"Toner, black","1,540.00",\n2026-04-09,INV-23,Pens,12.00,');
  await agrees('INV-22 total 1,540.00', '| Date | Invoice | Amount |\n|---|---|---|\n| 2026-04-01 | INV-21 | 300.00 |\n| 2026-04-02 | INV-22 | 1,540.00 |');
});

test('a tolerance is used only when it is given', async () => {
  await differs('INV-1 total 100.00', 'INV-1 100.01', 0.01);
  const r = await run('INV-1 total 100.00', 'INV-1 100.01', { tolerance: '0.05' });
  assert.equal(r.fields.reconciled, true);
  assert.equal(r.fields.discrepancy, 0.01);
  assert.match(r.answer, /tolerance/);
});

test('a three-way match lists the lines that disagree', async () => {
  const r = await run(
    { number: 'INV-8841', po: 'PO-2231', lines: [{ item: 'Widget A', qty: 10, unit_price: 25 }, { item: 'Widget B', qty: 5, unit_price: 40 }, { item: 'Freight', qty: 1, unit_price: 30 }], total: 480 },
    'INV-8841 $480.00',
    { purchase_order: { number: 'PO-2231', lines: [{ item: 'Widget A', qty: 10, unit_price: 25 }, { item: 'Widget B', qty: 5, unit_price: 38 }] }, receipt: { lines: [{ item: 'Widget A', qty: 8 }, { item: 'Widget B', qty: 5 }] } },
  );
  assert.equal(r.fields.reconciled, false);
  assert.equal(r.fields.discrepancy, 0);
  const lines = r.fields.mismatched_lines as any[];
  assert.deepEqual(lines.map((l) => l.line), ['Widget A', 'Widget B', 'Freight']);
  assert.match(lines[0].problem, /10 .*8/);
  assert.match(lines[1].problem, /40\.00.*38\.00/);
  assert.match(lines[2].problem, /not on the purchase order/);
  assert.match(r.answer, /Widget A/);
  const text = await run('INV-1: 10 bolts @ $2.00 = $20.00, 4 nuts @ $1.00 = $4.00, total $24.00', '$24.00', { purchase_order: '10 bolts @ $2.00, 4 nuts @ $1.00' });
  assert.equal(text.fields.reconciled, true, text.answer);
});

test('labels are read before or after the amount, and "incl." does not end a sentence', async () => {
  await agrees('Subtotal $1,000.00\nVAT (20%) $200.00\nTotal incl. VAT $1,200.00', 'Dr Purchases 1,000.00\nDr VAT input 200.00\nCr Trade creditors 1,200.00');
  await agrees('Invoice INV-900 (GBP): 1,000.00 net + 200.00 VAT = 1,200.00 gross', 'INV-900 1,000.00 to 5000 Purchases; INV-900 200.00 to 2200 VAT');
  const r = await agrees('INV-3 $1,000.00 less deposit $200.00, amount due $800.00', 'INV-3 $1,000.00; deposit received INV-3 $200.00');
  assert.equal(r.fields.outstanding, 800);
});

test('bare whole numbers are amounts only where they can be nothing else', async () => {
  await agrees('INV-2041 for 3400', 'AP ledger shows 3400 for INV-2041');
  const r = await run('INV-2041 for 3400', 'Posted to account 2100');
  assert.ok(!('reconciled' in r.fields), r.answer);
  await agrees({ invoice_id: 'INV-1', amount: 1000 }, { 'INV-1': 1000, 'INV-2': 500 });
});

test('a whole question pasted into one field does not mix the two sides', async () => {
  const both = 'Invoice total: $12,500. Ledger entry: $12,050';
  for (const [a, b] of [[both, 'Ledger entry: $12,050'], ['Invoice total: $12,500', both], [both, both]]) {
    const r = await differs(a, b, 450);
    assert.ok(!('invoice_errors' in r.fields), r.answer);
  }
});

test('several invoices are compared one by one', async () => {
  const r = await differs('INV-1 $100.00, INV-2 $250.00, INV-3 $75.00. Total $425.00', 'INV-1 $100.00, INV-2 $205.00, INV-3 $75.00. Total $380.00', 45);
  assert.deepEqual(r.fields.mismatched_invoices, [{ invoice: 'INV-2', invoice_amount: 250, ledger_amount: 205 }]);
  assert.match(r.answer, /3 invoices do not reconcile/);
  const swapped = await run('INV-1 $100.00, INV-2 $250.00', 'INV-1 $250.00, INV-2 $100.00');
  assert.equal(swapped.fields.reconciled, false);
  assert.equal(swapped.fields.discrepancy, 0);
  assert.match((await agrees('INV-1 $100.00; INV-2 $250.00', 'INV-1 $100.00; INV-2 $250.00; INV-3 $9.00')).answer, /2 invoices reconcile/);
});

test('sound invoices written loosely raise no false alarm', async () => {
  for (const [a, b] of [
    ['INV-42: Web hosting 12 months x $30 = $360; domain $15; total $375', 'INV-42 360.00\nINV-42 15.00'],
    ['Invoice INV-100: Qty 10, Unit price $5.00, Total $50.00', 'INV-100: $50.00'],
    ['INV-5: $1,000.00 (10% discount applied: -$100.00) total $900.00', 'INV-5 $900.00'],
    ['INV-6 $1,200.00 including VAT of $200.00', 'INV-6 $1,200.00'],
    ['INV-6 $1,200.00 incl. VAT', 'INV-6 $1,200.00'],
  ]) assert.ok(!('invoice_errors' in (await agrees(a, b)).fields), a);
});

test('tax added on top is part of the invoice', async () => {
  const r = await differs('INV-12 £1,000.00 + VAT £200.00', 'INV-12 £1,000.00', 200);
  assert.match(r.answer, /equals the tax/);
});

test('several invoices against one ledger total, and lists inside an object', async () => {
  const r = await agrees('INV-001 $500, INV-002 $300', 'Total ledger $800');
  assert.match(r.answer, /one total/);
  await differs({ invoices: [{ id: 'INV-1', amount: 100 }, { id: 'INV-2', amount: 50 }] }, { entries: [{ id: 'INV-1', amount: 100 }, { id: 'INV-2', amount: 55 }] }, 5);
});
