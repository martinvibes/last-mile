import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readVat, vendor } from '../src/services/vendor.ts';
import { BadInput } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const vies = (o: Record<string, unknown>) => ({ isValid: true, requestDate: '2026-12-27T22:21:59.627Z', userError: 'VALID', name: '---', address: '---', ...o });
const lei = (name: string, id = 'W38RGI023J3WT1HWRP32', country = 'DE') => ({ id, attributes: { lei: id, entity: { legalName: { name }, status: 'ACTIVE', registeredAs: 'HRB 6684', legalAddress: { addressLines: ['Main St 1'], city: 'München', postalCode: '80333', country } }, registration: { status: 'ISSUED' } } });
const gleif = (...rows: unknown[]) => ({ data: rows });
const google = vies({ name: 'GOOGLE IRELAND LIMITED', address: '3RD FLOOR, GORDON HOUSE, BARROW STREET, DUBLIN 4' });

test('a VAT number is read in the ways people write it', () => {
  for (const s of ['IE6388047V', 'ie 6388047v', 'IE-6388047-V', 'VAT IE 6388047V', 'VAT No: IE6388047V']) assert.deepEqual(readVat(s), { country: 'IE', number: '6388047V' }, s);
  assert.deepEqual(readVat('GR094019245'), { country: 'EL', number: '094019245' });
  assert.deepEqual(readVat('ATU 12345678'), { country: 'AT', number: 'U12345678' });
  assert.throws(() => readVat('6388047V'), BadInput);
  assert.throws(() => readVat('hello'), BadInput);
});

test('a valid number with the right name is confirmed with its registered name and address', async (t) => {
  stubFetch(t, { 'ec.europa.eu': google, 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Google Ireland Ltd', vat_number: 'IE6388047V' });
  assert.equal(r.fields.valid, true);
  assert.equal(r.fields.name_matches, true);
  assert.equal(r.fields.registered_name, 'GOOGLE IRELAND LIMITED');
  assert.match(r.fields.registered_address as string, /BARROW STREET/);
  assert.equal(r.fields.vat_number, 'IE6388047V');
  assert.match(r.answer, /valid/i);
});

test("a valid number that belongs to someone else is not passed off as the vendor's", async (t) => {
  stubFetch(t, { 'ec.europa.eu': google, 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Acme Widgets Ltd', vat_number: 'IE6388047V' });
  assert.equal(r.fields.valid, true);
  assert.equal(r.fields.name_matches, false);
  assert.match(r.answer, /registered to GOOGLE IRELAND LIMITED, not to Acme Widgets Ltd/i);
});

test('an invalid number is invalid', async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({ isValid: false, userError: 'INVALID' }), 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Google Ireland Ltd', vat_number: 'IE6388047X' });
  assert.equal(r.fields.valid, false);
  assert.ok(!('registered_name' in r.fields));
  assert.match(r.answer, /not valid/i);
});

test("a national register that is down is never reported as an invalid number", async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({ isValid: false, userError: 'MS_UNAVAILABLE' }), 'api.gleif.org': gleif(lei('Siemens Aktiengesellschaft')) });
  const r = await vendor.run({ vendor: 'Siemens AG', vat_number: 'DE129274202' });
  assert.ok(!('valid' in r.fields));
  assert.match(r.answer, /could not be checked|not answering/i);
  assert.match(r.answer, /does not mean/i);
  assert.equal((r.fields.company_register as any).legal_name, 'Siemens Aktiengesellschaft');
});

test('a German number whose check digit is wrong is invalid even when the register is down', async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({ isValid: false, userError: 'MS_UNAVAILABLE' }), 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Siemens AG', vat_number: 'DE129274203' });
  assert.equal(r.fields.valid, false);
  assert.match(r.answer, /check digit/i);
});

test('a country that gives no name is said to give no name, and the name is not guessed', async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({}), 'api.gleif.org': gleif(lei('Siemens Aktiengesellschaft')) });
  const r = await vendor.run({ vendor: 'Siemens AG', vat_number: 'DE129274202' });
  assert.equal(r.fields.valid, true);
  assert.ok(!('registered_name' in r.fields) && !('name_matches' in r.fields));
  assert.match(r.answer, /does not (give|publish)/i);
  assert.match(r.answer, /Siemens Aktiengesellschaft/);
});

test('the company register entry is only used when the name is really the same', async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({}), 'api.gleif.org': gleif(lei('Siemens Healthineers AG'), lei('Verein von Belegschaftsaktionären in der Siemens AG, e.V.')) });
  assert.ok(!('company_register' in (await vendor.run({ vendor: 'Siemens AG', vat_number: 'DE129274202' })).fields));
});

test('British and unknown countries are said to be outside this register', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Tesco PLC', vat_number: 'GB220430231' });
  assert.ok(!('valid' in r.fields));
  assert.match(r.answer, /EU/);
  assert.match(r.answer, /gov\.uk/);
});

test('a listed vendor is flagged, and an ordinary one is reported clear', async (t) => {
  stubFetch(t, { '/IT/vat/': vies({ name: 'ROSNEFT ITALIA SRL' }), '/IE/vat/': google, 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Rosneft', vat_number: 'IT00905811006' });
  assert.equal(r.fields.sanctions_possible_match, true);
  assert.match(r.answer, /possible sanctions match/i);
  const ok = await vendor.run({ vendor: 'Google Ireland Ltd', vat_number: 'IE6388047V' });
  assert.equal(ok.fields.sanctions_possible_match, false);
});

test('a vendor without a VAT number is looked up by name, and nothing at all is refused', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif(lei('SAP SE'), lei('SAP Fioneer GmbH')) });
  const r = await vendor.run({ vendor: 'SAP' });
  assert.ok(!('valid' in r.fields));
  assert.equal((r.fields.company_register as any).legal_name, 'SAP SE');
  await assert.rejects(vendor.run({}), BadInput);
});
