import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { purchaseOrder } from '../src/services/purchase-order.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const us = (...rows: object[]) => ({ results: rows.map((r) => ({ 'Award ID': 'SPE4A624P1234', 'Recipient Name': 'DUTCH VALLEY SUPPLY CO.', 'Award Amount': 1250.5, 'Start Date': '2023-10-13', 'End Date': '2024-08-28', 'Awarding Agency': 'Department of Defense', 'Awarding Sub Agency': 'Defense Logistics Agency', Description: 'CAP,LAVATORY', 'Contract Award Type': 'PURCHASE ORDER', 'Base Obligation Date': '2023-10-13', generated_internal_id: 'CONT_AWD_SPE4A624P1234_9700_-NONE-_-NONE-', ...r })) });
const au = { releases: [{ parties: [{ name: 'BLUE ENVIRONMENT PTY LTD', roles: ['supplier'] }, { name: 'Department of Climate Change', roles: ['procuringEntity'] }], contracts: [{ id: 'CN4100000', description: 'Consultancy services', dateSigned: '2024-10-04T01:47:48Z', period: { startDate: '2024-09-26T14:00:00Z', endDate: '2024-12-15T13:00:00Z' }, value: { currency: 'AUD', amount: '55621.50' }, status: 'active' }] }] };
const run = (o: Record<string, unknown>) => purchaseOrder.run(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])));

test('a US government order is verified from the public spending record', async (t) => {
  const calls = stubFetch(t, { 'usaspending.gov': us({}) });
  const r = await run({ po_number: 'SPE4A6-24-P-1234', vendor: 'Dutch Valley Supply Company' });
  assert.equal(r.fields.verified, true);
  assert.equal(r.fields.po_number, 'SPE4A624P1234');
  assert.equal(r.fields.vendor, 'DUTCH VALLEY SUPPLY CO.');
  assert.equal(r.fields.amount, 1250.5);
  assert.equal(r.fields.currency, 'USD');
  assert.match(r.answer, /^Yes, .*Defense Logistics Agency/);
  assert.match(r.sources[0].url, /usaspending\.gov\/award\//);
  assert.equal(calls.length, 1);
});

test('the right number with the wrong vendor or amount is not verified, and the record is shown', async (t) => {
  stubFetch(t, { 'usaspending.gov': us({}) });
  const r = await run({ po_number: 'SPE4A624P1234', vendor: 'Acme Ltd' });
  assert.equal(r.fields.verified, false);
  assert.equal(r.fields.vendor, 'DUTCH VALLEY SUPPLY CO.');
  assert.match(r.answer, /^No, .*not Acme Ltd/);
  const a = await run({ po_number: 'SPE4A624P1234', vendor: 'Dutch Valley Supply Co', amount: '$9,000' });
  assert.equal(a.fields.verified, false);
  assert.match(a.answer, /1,250\.50 .*9,000\.00/);
});

test('an Australian contract notice is verified from AusTender', async (t) => {
  stubFetch(t, { 'tenders.gov.au': au });
  const r = await run({ po_number: 'CN4100000', vendor: 'Blue Environment' });
  assert.equal(r.fields.verified, true);
  assert.equal(r.fields.amount, 55621.5);
  assert.equal(r.fields.currency, 'AUD');
  assert.match(r.answer, /BLUE ENVIRONMENT PTY LTD/);
});

test('a public number that is not on record is not verified, and an outage is not a "no"', async (t) => {
  stubFetch(t, { 'tenders.gov.au': 400, 'usaspending.gov': us() });
  for (const po of ['CN9999999', 'W912DY99F0042']) {
    const r = await run({ po_number: po, vendor: 'Acme' });
    assert.equal(r.fields.verified, false);
    assert.equal(r.fields.status, 'not found');
    assert.match(r.answer, new RegExp(po));
  }
  forgetAll(); t.mock.restoreAll();
  stubFetch(t, { 'usaspending.gov': 'down' });
  await assert.rejects(run({ po_number: 'W912DY24F0042', vendor: 'Acme' }), SourcesDown);
});

test('a private order known only by its number is unverified, without calling it fake', async (t) => {
  const calls = stubFetch(t, {});
  const r = await run({ po_number: 'PO-2231', vendor: 'Acme' });
  assert.equal(r.fields.verified, false);
  assert.match(r.fields.status as string, /unverified/);
  assert.match(r.answer, /does not show that the order is fake/);
  assert.match(r.answer, /record/);
  assert.ok(!('amount' in r.fields));
  assert.equal(calls.length, 0);
});

test('an order record sent with the request is checked against the number, vendor, amount and limit', async (t) => {
  stubFetch(t, {});
  const record = { po_number: 'PO-2231', supplier: 'Acme Corp', status: 'Approved', currency: 'USD', lines: [{ item: 'Desk', qty: 10, unit_price: 4200 }], total: 42000 };
  const r = await run({ po_number: 'PO-2231', vendor: 'Acme', amount: '42000', limit: '50000', record });
  assert.equal(r.fields.verified, true);
  assert.equal(r.fields.status, 'approved');
  assert.equal(r.fields.amount, 42000);
  assert.equal(r.fields.within_limit, true);
  assert.match(r.answer, /^Yes, /);
  assert.ok(r.limits!.some((l) => /genuine/.test(l)));
  const over = await run({ po_number: 'PO-2231', vendor: 'Acme', limit: '40000', record });
  assert.equal(over.fields.within_limit, false);
  assert.match(over.answer, /over the limit of 40,000\.00/);
  for (const [change, says] of [[{ po_number: 'PO-2213' }, /PO-2213/], [{ supplier: 'Apex Ltd' }, /Apex Ltd/], [{ total: 41000 }, /42,000\.00, not .*41,000\.00/], [{ status: 'cancelled' }, /cancelled/]] as const) {
    const bad = await run({ po_number: 'PO-2231', vendor: 'Acme', record: { ...record, ...change } });
    assert.equal(bad.fields.verified, false, JSON.stringify(change));
    assert.match(bad.answer, says);
  }
});

test('a record in words, or a list of orders, is read too', async (t) => {
  stubFetch(t, {});
  const r = await run({ po_number: 'PO-2231', vendor: 'Acme', record: 'PO-2230 Beta Ltd $900.00 approved; PO-2231 Acme Corp $42,000.00 pending approval; PO-2232 Gamma $10.00 cancelled' });
  assert.equal(r.fields.verified, true, r.answer);
  assert.equal(r.fields.amount, 42000);
  assert.equal(r.fields.status, 'pending');
  const l = await run({ po_number: '2232', vendor: 'Gamma', record: [{ po: 'PO-2231', vendor: 'Acme', amount: 5 }, { po: 'PO-2232', vendor: 'Gamma GmbH', amount: 10, status: 'open' }] });
  assert.equal(l.fields.verified, true, l.answer);
  assert.equal(l.fields.amount, 10);
});

test('a question in the number field gives up its number and amount', async (t) => {
  stubFetch(t, {});
  const r = await run({ po_number: 'Does PO-2231 exist for vendor Acme at $42,000?', vendor: 'Acme', record: 'PO-2231, Acme, $40,000.00' });
  assert.equal(r.fields.po_number, 'PO-2231');
  assert.equal(r.fields.verified, false);
  assert.match(r.answer, /40,000\.00.*42,000\.00/);
  await assert.rejects(run({ po_number: 'the order', vendor: 'Acme' }), BadInput);
});

test('a record for another vendor does not verify, whoever else it mentions', async () => {
  for (const record of [
    'PO-2231\nVendor: Apex Tools Ltd\nShip to: Acme Corp\nTotal: $1,250.00',
    'PO-2231, supplier: Apex Tools Ltd, bill to: Acme Corp, total $1,250.00',
    'PO-2231 issued by Acme Corp to Apex Tools Ltd for $1,250.00',
    'Purchase order PO-2231 from Acme Corp, placed with Apex Tools Ltd, $1,250.00',
  ]) {
    const r = await run({ po_number: 'PO-2231', vendor: 'Acme Corp', record });
    assert.equal(r.fields.verified, false, `${record}: ${r.answer}`);
    assert.equal(r.fields.vendor, 'Apex Tools Ltd', record);
    const right = await run({ po_number: 'PO-2231', vendor: 'Apex Tools', record });
    assert.equal(right.fields.verified, true, `${record}: ${right.answer}`);
  }
});

test('a record that says there is no such order does not verify it', async () => {
  for (const record of ['No purchase order PO-2231 exists for Acme.', 'PO-2231 was not found in our system for Acme', 'We have no record of PO-2231 with Acme', 'PO-2231 for Acme does not exist']) {
    const r = await run({ po_number: 'PO-2231', vendor: 'Acme', record });
    assert.equal(r.fields.verified, false, `${record}: ${r.answer}`);
    assert.match(r.answer, /says .*(?:no such order|not on record)/i);
  }
});

test('a number written with its label twice is the same number', async () => {
  for (const record of ['PO: PO-1001, Acme Corp, $500.00, approved', 'PO# PO-1001 vendor Acme Corp $500.00', 'P.O. No. PO1001 Acme Corp $500.00', 'Purchase Order Number: PO-1001\nVendor: Acme Corp']) {
    const r = await run({ po_number: 'PO-1001', vendor: 'Acme Corp', record });
    assert.equal(r.fields.verified, true, `${record}: ${r.answer}`);
  }
});

test('an order with shipping, or with dashes between its parts, has nothing wrong with it', async () => {
  const r = await run({ po_number: 'PO-7', vendor: 'Acme Corp', record: 'PO-7 Acme Corp. Subtotal $1,000.00, shipping $50.00, tax $80.00, total $1,130.00' });
  assert.equal(r.fields.verified, true, r.answer);
  assert.equal(r.fields.amount, 1130);
  const d = await run({ po_number: 'PO-7', vendor: 'Acme Corp', record: 'PO-7 - Acme Corp - $1,250.00', amount: '$1,250.00' });
  assert.equal(d.fields.verified, true, d.answer);
  assert.equal(d.fields.amount, 1250);
});

test('"The" in front of a vendor, and goods not yet received, change nothing', async () => {
  for (const [vendor, record] of [['The Acme Company', 'PO-2231, Acme, $42,000.00, approved'], ['Acme Ltd', { po_number: 'PO-2231', vendor: 'The Acme Company Ltd', total: 500 }]] as const)
    assert.equal((await run({ po_number: 'PO-2231', vendor, record })).fields.verified, true, vendor);
  assert.notEqual((await run({ po_number: 'PO-2231', vendor: 'Acme', record: 'PO-2231 Acme Corp $500.00. Delivery not received yet.' })).fields.status, 'closed');
});
