import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { company } from '../src/services/company.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const lei = (name: string, o: { id?: string; country?: string; region?: string; status?: string; number?: string; created?: string | null; old?: string } = {}) => ({
  id: o.id ?? 'W38RGI023J3WT1HWRP32',
  attributes: { entity: { legalName: { name }, otherNames: o.old ? [{ name: o.old, type: 'PREVIOUS_LEGAL_NAME' }] : [], status: o.status ?? 'ACTIVE', registeredAs: o.number ?? 'HRB 6684', jurisdiction: o.region ?? o.country ?? 'DE', creationDate: o.created === undefined ? '1996-08-27T22:00:00Z' : o.created, legalAddress: { addressLines: ['Main St 1'], city: 'Town', postalCode: '1000', country: o.country ?? 'DE' } } },
});
/** The global register: answers by the country asked for. */
const gleif = (rows: any[]) => (_: unknown, url: string) => {
  const p = new URL(url).searchParams, c = p.get('filter[entity.legalAddress.country]'), id = p.get('filter[lei]'), n = p.get('filter[entity.registeredAs]');
  return { data: rows.filter((r) => (!c || r.attributes.entity.legalAddress.country === c) && (!id || r.id === id) && (!n || r.attributes.entity.registeredAs === n)) };
};
const AU = { country: 'AU', number: '112 073 480', created: '2005-01-17T13:00:00Z' };

test('a company is found by name with its number, status, address and start date', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Siemens Aktiengesellschaft'), lei('Siemens Energy AG', { id: 'X' })]) });
  const r = await company.run({ company: 'Siemens AG', jurisdiction: 'Germany' });
  assert.equal(r.fields.legal_name, 'Siemens Aktiengesellschaft');
  assert.equal(r.fields.registration_id, 'HRB 6684');
  assert.equal(r.fields.lei, 'W38RGI023J3WT1HWRP32');
  assert.equal(r.fields.active, true);
  assert.equal(r.fields.jurisdiction, 'Germany');
  assert.equal(r.fields.incorporated, '1996-08-28', 'the register writes local midnight in UTC');
  assert.match(r.fields.registered_address as string, /Main St 1/);
  assert.match(r.answer, /^Yes, Siemens Aktiengesellschaft is active/);
});

test('a short name finds the one company it clearly means, and says so', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Metcash Trading Limited', { ...AU, id: 'B', number: '000 031 569' }), lei('METCASH LIMITED', AU), lei('Metcash Seychelles Ltd', { country: 'SC' })]) });
  const r = await company.run({ company: 'Metcash', jurisdiction: 'Australia' });
  assert.equal(r.fields.legal_name, 'METCASH LIMITED');
  assert.equal(r.fields.active, true);
  forgetAll(); t.mock.restoreAll();
  stubFetch(t, { 'api.gleif.org': gleif([lei('Woolworths Management Pty Limited', { ...AU, id: 'B' }), lei('WOOLWORTHS GROUP LIMITED', AU)]) });
  const w = await company.run({ company: 'Woolworths', jurisdiction: 'AU' });
  assert.equal(w.fields.legal_name, 'WOOLWORTHS GROUP LIMITED');
  assert.match(w.answer, /closest/i);
});

test('a name that only shares a word is offered as a hint, never as the answer', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('CHEVRON EQUIPMENT PTY LTD', { ...AU, id: 'A' }), lei('CHEVRON GLASS PTY. LTD.', { ...AU, id: 'B' }), lei('The Trustee for MA Bundamba Chevron Trust', { ...AU, id: 'C' })]) });
  const r = await company.run({ company: 'Chevron', jurisdiction: 'Australia' });
  assert.equal(r.fields.found, false);
  assert.ok(!('active' in r.fields) && !('legal_name' in r.fields));
  assert.ok((r.fields.similar as any[]).some((s) => s.legal_name === 'CHEVRON EQUIPMENT PTY LTD'));
  assert.match(r.answer, /does not (show|mean|prove)/i);
});

test('a company known only elsewhere is reported as elsewhere', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('VINARCHY UK LIMITED', { country: 'GB', number: '00137407' })]) });
  const r = await company.run({ company: 'Vinarchy', jurisdiction: 'Australia' });
  assert.equal(r.fields.found, false);
  assert.ok(!('active' in r.fields));
  assert.match(r.answer, /VINARCHY UK LIMITED \(United Kingdom\)/);
});

test('the legal name in brackets, a former name, an LEI and a company number all work', async (t) => {
  const payward = lei('PAYWARD, INC.', { country: 'US', region: 'US-DE', number: '5017249' });
  stubFetch(t, { 'api.gleif.org': gleif([payward, lei('EQUINOR UK LIMITED', { country: 'GB', number: '01285743', id: '2138003P2JOM6VGOHX27', old: 'STATOIL (U.K.) LIMITED' })]) });
  const r = await company.run({ company: 'Kraken (Payward, Inc.)', jurisdiction: 'United States' });
  assert.equal(r.fields.legal_name, 'PAYWARD, INC.');
  assert.match(r.fields.jurisdiction as string, /Delaware/);
  const old = await company.run({ company: 'Statoil (UK) Limited', jurisdiction: 'UK' });
  assert.equal(old.fields.legal_name, 'EQUINOR UK LIMITED');
  assert.match(old.answer, /former|previous/i);
  assert.equal((await company.run({ company: '2138003P2JOM6VGOHX27', jurisdiction: 'UK' })).fields.legal_name, 'EQUINOR UK LIMITED');
  assert.equal((await company.run({ company: '01285743', jurisdiction: 'England and Wales' })).fields.legal_name, 'EQUINOR UK LIMITED');
});

test('a dissolved company is not active', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Old Co GmbH', { status: 'INACTIVE' })]) });
  const r = await company.run({ company: 'Old Co GmbH', jurisdiction: 'DE' });
  assert.equal(r.fields.active, false);
  assert.match(r.answer, /^No, Old Co GmbH is not active/);
});

const norway = (o: Record<string, unknown> = {}) => ({ navn: 'EQUINOR ASA', organisasjonsnummer: '923609016', stiftelsesdato: '1972-09-18', registreringsdatoEnhetsregisteret: '1995-03-12', konkurs: false, underAvvikling: false, underTvangsavviklingEllerTvangsopplosning: false, forretningsadresse: { adresse: ['Forusbeen 50'], postnummer: '4035', poststed: 'STAVANGER', land: 'Norge' }, historiskeNavn: [{ navn: 'STATOIL ASA' }], ...o });

test("Norway's own register is used, and a bankrupt company is not active", async (t) => {
  stubFetch(t, { 'enheter/923609016': norway(), 'enheter?': { _embedded: { enheter: [norway({ navn: 'EQUINOR ENERGY AS', organisasjonsnummer: '990888213' }), norway()] } } });
  const r = await company.run({ company: 'Equinor ASA', jurisdiction: 'Norway' });
  assert.deepEqual([r.fields.registration_id, r.fields.active, r.fields.incorporated], ['923609016', true, '1972-09-18']);
  assert.match(r.sources[0].name, /Br.nn.ysund/);
  assert.equal((await company.run({ company: '923 609 016', jurisdiction: 'NO' })).fields.legal_name, 'EQUINOR ASA');
  forgetAll(); t.mock.restoreAll();
  stubFetch(t, { 'enheter?': { _embedded: { enheter: [norway({ konkurs: true, konkursdato: '2026-01-02' })] } } });
  const b = await company.run({ company: 'Equinor ASA', jurisdiction: 'Norway' });
  assert.equal(b.fields.active, false);
  assert.match(b.answer, /bankrupt/i);
});

test('France, Czechia, Finland and Ireland use their own registers', async (t) => {
  stubFetch(t, {
    'recherche-entreprises': { results: [{ siren: '552032534', nom_complet: 'DANONE', nom_raison_sociale: 'DANONE', etat_administratif: 'A', date_creation: '1955-01-01', date_fermeture: null, siege: { adresse: '59-61 RUE LA FAYETTE 75009 PARIS' } }] },
    'ares.gov.cz': { ekonomickeSubjekty: [{ ico: '00177041', obchodniJmeno: 'Škoda Auto a.s.', datumVzniku: '1990-11-20', sidlo: { textovaAdresa: 'tř. Václava Klementa 869, Mladá Boleslav' } }] },
    'avoindata.prh.fi': { companies: [{ businessId: { value: '0350979-3' }, names: [{ name: 'Suunnittelutalo S Anttila Oy', type: '1' }], tradeRegisterStatus: '4', endDate: '2007-11-30', registrationDate: '1980-01-01', companySituations: [], addresses: [{ type: 1, street: 'Katu', buildingNumber: '7', postCode: '02610', postOffices: [{ city: 'ESPOO', languageCode: '1' }] }] }] },
    'opendata.cro.ie': { result: { records: [{ company_num: 249885, company_name: 'RYANAIR HOLDINGS PUBLIC LIMITED COMPANY', company_status: 'Normal ', company_reg_date: '1996-06-05T00:00:00', comp_dissolved_date: null, company_address_1: 'RYANAIR DUBLIN OFFICE', company_address_2: 'SWORDS' }] } },
  });
  const fr = await company.run({ company: 'Danone', jurisdiction: 'France' });
  assert.deepEqual([fr.fields.registration_id, fr.fields.active], ['552032534', true]);
  const cz = await company.run({ company: 'Skoda Auto a.s.', jurisdiction: 'Czech Republic' });
  assert.deepEqual([cz.fields.registration_id, cz.fields.active, cz.fields.incorporated], ['00177041', true, '1990-11-20']);
  const fi = await company.run({ company: 'Suunnittelutalo S Anttila Oy', jurisdiction: 'Finland' });
  assert.deepEqual([fi.fields.registration_id, fi.fields.active, fi.fields.ended], ['0350979-3', false, '2007-11-30']);
  const ie = await company.run({ company: 'Ryanair Holdings plc', jurisdiction: 'Ireland' });
  assert.deepEqual([ie.fields.registration_id, ie.fields.active, ie.fields.incorporated], ['249885', true, '1996-06-05']);
});

test('when a national register is down the global one answers and says so', async (t) => {
  stubFetch(t, { 'data.brreg.no': 'down', 'api.gleif.org': gleif([lei('EQUINOR ASA', { country: 'NO', number: '923609016' })]) });
  const r = await company.run({ company: 'Equinor ASA', jurisdiction: 'Norway' });
  assert.equal(r.fields.active, true);
  assert.ok(r.limits!.some((l) => /could not be reached/i.test(l)));
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { http: 'down' });
  await assert.rejects(company.run({ company: 'Equinor ASA', jurisdiction: 'Norway' }), SourcesDown);
});

test('several companies with the same name are counted, not hidden', async (t) => {
  const row = (siren: string, etat: string) => ({ siren, nom_complet: 'CAMAIEU', nom_raison_sociale: 'CAMAIEU', etat_administratif: etat, date_creation: '2008-08-01', siege: { adresse: 'x' } });
  stubFetch(t, { 'recherche-entreprises': { results: [row('1', 'C'), row('2', 'A'), row('3', 'A')] } });
  const r = await company.run({ company: 'Camaieu', jurisdiction: 'France' });
  assert.equal(r.fields.same_name_count, 3);
  assert.match(r.answer, /share|same name/i);
});

test('a place we cannot read still searches everywhere, and empty names are refused', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Siemens Aktiengesellschaft')]) });
  assert.equal((await company.run({ company: 'Siemens AG', jurisdiction: 'Bavariaish' })).fields.active, true);
  assert.equal((await company.run({ company: 'Siemens AG' })).fields.active, true);
  await assert.rejects(company.run({ company: '???', jurisdiction: 'Germany' }), BadInput);
});

test('a former name is quoted exactly, because another company may have used a similar one', async (t) => {
  stubFetch(t, { 'brreg.no': { _embedded: { enheter: [] } }, 'api.gleif.org': gleif([lei('LOGNA AS', { country: 'NO', number: '996 761 134', old: 'STATOIL AS' })]) });
  const r = await company.run({ company: 'Statoil', jurisdiction: 'Norway' });
  assert.equal(r.fields.former_name, 'STATOIL AS');
  assert.match(r.answer, /formerly STATOIL AS/);
  assert.match(r.answer, /another company may have used/i);
});

test('countries that take "the" get it', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('TESCO PLC', { country: 'GB', number: '00445790' })]) });
  assert.match((await company.run({ company: 'Tesco plc', jurisdiction: 'UK' })).answer, / in the United Kingdom/);
});

test('a legal form written with spaces is still a legal form', async (t) => {
  const asked: string[] = [];
  stubFetch(t, { 'ares.gov.cz': (body: any) => { asked.push(body.obchodniJmeno); return { ekonomickeSubjekty: [{ ico: '03592880', obchodniJmeno: 'ČEZ ESCO, a.s.', datumVzniku: '2014-01-01' }, { ico: '45274649', obchodniJmeno: 'ČEZ, a. s.', datumVzniku: '1992-05-06' }] }; } });
  const r = await company.run({ company: 'CEZ a.s.', jurisdiction: 'CZ' });
  assert.equal(r.fields.registration_id, '45274649');
  await company.run({ company: 'ČEZ, a. s.', jurisdiction: 'CZ' });
  assert.deepEqual(asked, ['CEZ', 'ČEZ']);
});

test('a company in liquidation is not called active, and a stale entry is called stale', async (t) => {
  const events = (type: string, status = 'IN_PROGRESS') => [{ events: [{ type, status, effectiveDate: '2024-07-29T00:00:00Z' }] }];
  const make = (name: string, extra: object, reg: object = {}) => { const x: any = lei(name, { country: 'GB', number: name }); Object.assign(x.attributes.entity, extra); x.attributes.registration = { status: 'ISSUED', ...reg }; return x; };
  stubFetch(t, { 'api.gleif.org': gleif([make('THOMAS COOK GROUP PLC', { eventGroups: events('LIQUIDATION') }, { status: 'LAPSED', nextRenewalDate: '2020-10-25T00:00:00Z' }), make('RISING PLC', { eventGroups: events('LIQUIDATION', 'WITHDRAWN_CANCELLED') }), make('TRADING ON PLC', { eventGroups: events('INSOLVENCY') })]) });
  const r = await company.run({ company: 'Thomas Cook Group plc', jurisdiction: 'United Kingdom' });
  assert.equal(r.fields.active, false);
  assert.match(r.answer, /^No, THOMAS COOK GROUP PLC is not active \(in liquidation since 2024-07-29\)/);
  assert.match(r.answer, /was due for renewal on 2020-10-25 and was not renewed/);
  assert.equal((await company.run({ company: 'Rising plc', jurisdiction: 'UK' })).fields.active, true);
  const i = await company.run({ company: 'Trading On plc', jurisdiction: 'UK' });
  assert.equal(i.fields.active, true);
  assert.match(i.answer, /insolvency proceedings/);
});
