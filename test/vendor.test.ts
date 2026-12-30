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
  assert.match(r.answer, /^Yes, IE6388047V is a valid VAT number, registered to GOOGLE IRELAND LIMITED, 3RD FLOOR.*DUBLIN 4, which matches Google Ireland Ltd\./);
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
  assert.match(r.answer, /^No, IE6388047X is not a valid VAT number, according to Ireland's VAT register\./);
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
  assert.match(r.answer, /^Yes, DE129274202 is a valid VAT number in the EU's VAT register\. Germany does not publish who holds it, so ask Siemens AG to confirm that the number is theirs\./);
  assert.match(r.answer, /Siemens Aktiengesellschaft/);
});

test('the company register entry is only used when the name is really the same', async (t) => {
  stubFetch(t, { 'ec.europa.eu': vies({}), 'api.gleif.org': gleif(lei('Zorblax Healthineers AG'), lei('Verein von Belegschaftsaktionären in der Zorblax AG, e.V.')) });
  assert.ok(!('company_register' in (await vendor.run({ vendor: 'Zorblax AG', vat_number: 'DE129274202' })).fields));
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

const both = (rows: any[]) => (_: unknown, url: string) => { const id = new URL(url).searchParams.get('filter[lei]'); return { data: rows.filter((r) => !id || r.id === id) }; };

test('of several companies with one name the right one is found, and the others are not hidden', async (t) => {
  stubFetch(t, { 'api.gleif.org': both([lei('Siemens', 'ZA', 'ZA'), lei('Siemens Aktiengesellschaft')]) });
  for (const name of ['Siemens AG', 'Siemens Aktiengesellschaft']) assert.equal((await vendor.run({ vendor: name })).fields.company_register && ((await vendor.run({ vendor: name })).fields.company_register as any).legal_name, 'Siemens Aktiengesellschaft', name);
  forgetAll(); t.mock.restoreAll();
  stubFetch(t, { 'api.gleif.org': both([lei('Amazon Limited Company', 'SA', 'SA'), lei('AMAZON.COM, INC.', 'ZXTILKJKG63JELOEG630', 'US')]) });
  const r = await vendor.run({ vendor: 'Amazon' });
  assert.equal((r.fields.company_register as any).legal_name, 'AMAZON.COM, INC.');
  assert.match(r.answer, /"Amazon" is the short name/);
  forgetAll(); t.mock.restoreAll();
  stubFetch(t, { 'api.gleif.org': both([lei('Zorblax Ltd', 'A', 'GB'), lei('Zorblax GmbH', 'B', 'DE')]) });
  const z = await vendor.run({ vendor: 'Zorblax' });
  assert.match(z.answer, /2 companies .*share the name/);
});

test('a company that has closed is said to have closed', async (t) => {
  const gone = lei('Zorblax GmbH'); gone.attributes.entity.status = 'INACTIVE';
  stubFetch(t, { 'api.gleif.org': both([gone]) });
  const r = await vendor.run({ vendor: 'Zorblax GmbH' });
  assert.match(r.answer, /not active/i);
  assert.equal((r.fields.company_register as any).active, false);
});

test('a VAT number that cannot be read does not stop the rest of the check', async (t) => {
  stubFetch(t, { 'api.gleif.org': both([lei('Zorblax GmbH')]) });
  for (const vat_number of ['not available', '6388047V', '12-3456789']) {
    const r = await vendor.run({ vendor: 'Zorblax GmbH', vat_number });
    assert.ok(!('valid' in r.fields) && !('vat_number' in r.fields));
    assert.match(r.answer, new RegExp(`"${vat_number}" is not a VAT number with a country code`));
    assert.equal((r.fields.company_register as any).legal_name, 'Zorblax GmbH');
  }
  await assert.rejects(vendor.run({ vat_number: 'hello' }), BadInput);
});

test('a VAT register that never answers does not use up the whole wait', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  stubFetch(t, { 'ec.europa.eu': 'hang', 'api.gleif.org': both([lei('Zorblax GmbH')]) });
  const wait = vendor.run({ vendor: 'Zorblax GmbH', vat_number: 'DE129274202' });
  for (let i = 0; i < 40; i++) { await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(300); }
  const r = await Promise.race([wait, new Promise<null>((ok) => setImmediate(() => ok(null)))]);
  assert.ok(r, 'no answer after 12 seconds');
  assert.match(r.answer, /does not mean the number is invalid/);
});

// India's GST numbers carry their state, the holder's tax number and a check character.
const indian = (name: string, number: string) => ({ id: '984500Q579A83C702C21', attributes: { lei: '984500Q579A83C702C21', entity: { legalName: { name }, status: 'ACTIVE', registeredAs: number, jurisdiction: 'IN', legalAddress: { addressLines: ['G T ROAD'], city: 'KHURJA', postalCode: '203131', country: 'IN' } }, registration: { status: 'ISSUED' } } });

test('an Indian GST number with a wrong check character is invalid, with or without a name', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif() });
  for (const q of [{ vat_number: '09ADBFS0463K1Z4' }, { vendor: 'S K Industries', vat_number: 'GSTIN: 09 ADBFS0463K 1Z4' }] as Record<string, string>[]) {
    const r = await vendor.run(q);
    assert.equal(r.fields.valid, false);
    assert.equal(r.fields.vat_number, '09ADBFS0463K1Z4');
    assert.match(r.answer, /^09ADBFS0463K1Z4 is not a valid Indian GST number: its last character is a check character, and for this number it would be X, not 4\./);
  }
});

test('an Indian GST number that the LEI register lists is given with its holder', async (t) => {
  stubFetch(t, { 'api.gleif.org': (_: unknown, url: string) => (decodeURIComponent(url).includes('registeredAs]=09ADBFS0463K1ZX') ? gleif(indian('S. K. INDUSTRIES', '09ADBFS0463K1ZX')) : gleif()) });
  const r = await vendor.run({ vendor: 'S K Industries', vat_number: '09adbfs0463k1zx' });
  assert.equal(r.fields.valid, true);
  assert.equal(r.fields.registered_name, 'S. K. INDUSTRIES');
  assert.equal(r.fields.name_matches, true);
  assert.match(r.answer, /^09ADBFS0463K1ZX is an Indian GST number from Uttar Pradesh, and the global LEI register lists it for S\. K\. INDUSTRIES, .*KHURJA/);
  const other = await vendor.run({ vendor: 'Acme Widgets', vat_number: '09ADBFS0463K1ZX' });
  assert.equal(other.fields.name_matches, false);
  assert.match(other.answer, /lists it for S\. K\. INDUSTRIES, not for Acme Widgets/);
});

test('an Indian GST number that only fits its check character is not called registered', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Any Trader', vat_number: '27AAPFU0939F1ZV' });
  assert.equal(r.fields.valid, undefined);
  assert.equal(r.fields.vat_number, '27AAPFU0939F1ZV');
  assert.match(r.answer, /^27AAPFU0939F1ZV is a well-formed Indian GST number from Maharashtra/);
  assert.match(r.answer, /whether it is registered, and to whom, was not checked/);
  assert.match(r.answer, /services\.gst\.gov\.in/);
});

test('a sanctions match names every list that has the company, also under its shorter name', async (t) => {
  stubFetch(t, { 'ec.europa.eu': google, 'api.gleif.org': gleif() });
  const r = await vendor.run({ vendor: 'Garantex Europe OU' });
  assert.match(r.answer, /close to GARANTEX EUROPE OU on the US, UK, EU lists/);
  assert.ok((r.fields.sanctions_matches as any[]).some((m) => m.reference === 'EU.12747.39'));
});
