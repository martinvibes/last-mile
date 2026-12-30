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
  // The others are named with what tells them apart.
  assert.match(r.answer, /The others are 3 \(active, x\) and 1 \(not active, x\)\./);
});

test('a date the global register gives at noon stays on that day', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Rossi S.p.A.', { country: 'IT', number: 'MI-1', created: '2009-12-02T12:00:00Z' })]) });
  assert.equal((await company.run({ company: 'Rossi S.p.A.', jurisdiction: 'Italy' })).fields.incorporated, '2009-12-02');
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

// Names that look alike

const fr = (siren: string, name: string, o: object = {}) => ({ siren, nom_complet: name, nom_raison_sociale: name, etat_administratif: 'A', date_creation: '2000-01-01', siege: { adresse: 'x' }, ...o });
const ie = (num: number, name: string, status = 'Normal') => ({ company_num: num, company_name: name, company_status: status, company_reg_date: '1960-01-01T00:00:00', comp_dissolved_date: status === 'Normal' ? null : '1967-01-01T00:00:00' });
const none = { 'api.gleif.org': { data: [] } };

test('a country in the name asked for counts, and the order of words does too', async (t) => {
  stubFetch(t, { 'recherche-entreprises': { results: [fr('378006027', 'FRANCE AIR'), fr('420495178', 'SOCIETE AIR FRANCE', { categorie_entreprise: 'GE' })] }, ...none });
  const r = await company.run({ company: 'Air France', jurisdiction: 'France' });
  assert.equal(r.fields.registration_id, '420495178');
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'recherche-entreprises': { results: [fr('378006027', 'FRANCE AIR')] }, ...none });
  assert.equal((await company.run({ company: 'Air France', jurisdiction: 'France' })).fields.found, false);
});

test('of several companies with one name the largest comes first, and large ones are asked for', async (t) => {
  const calls = stubFetch(t, { 'categorie_entreprise=GE': { results: [fr('441639465', 'RENAULT', { categorie_entreprise: 'GE' })] }, 'recherche-entreprises': { results: [fr('982770919', 'RENAULT'), fr('5', 'RENAULT', { categorie_entreprise: 'PME' })] } });
  const r = await company.run({ company: 'Renault', jurisdiction: 'France' });
  assert.equal(r.fields.registration_id, '441639465');
  assert.equal(r.fields.same_name_count, 3);
  assert.match(r.answer, /largest/i);
  assert.equal(calls.length, 2);
});

test('a trading name is weaker than a legal name and is never called exact', async (t) => {
  const garage = fr('1', 'GARAGE DU PORT', { nom_complet: 'GARAGE DU PORT (PEUGEOT)', sigle: 'PEUGEOT' });
  stubFetch(t, { 'recherche-entreprises': { results: [garage, fr('2', 'AUTOMOBILES PEUGEOT', { categorie_entreprise: 'GE' })] }, ...none });
  assert.equal((await company.run({ company: 'Peugeot', jurisdiction: 'France' })).fields.legal_name, 'AUTOMOBILES PEUGEOT');
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'recherche-entreprises': { results: [garage] }, ...none });
  const r = await company.run({ company: 'Peugeot', jurisdiction: 'France' });
  assert.equal(r.fields.name_match, 'trading name');
  assert.match(r.answer, /trading name/i);
});

test('a trading name another company gave up does not make it a match', async (t) => {
  const fi = (id: string, names: object[]) => ({ businessId: { value: id }, names, tradeRegisterStatus: '1', registrationDate: '2000-01-01', companySituations: [], addresses: [] });
  stubFetch(t, { 'avoindata.prh.fi': { companies: [fi('1', [{ name: 'Vanha Oy', type: '1' }, { name: 'Nordea Pankki', type: '3', endDate: '2001-01-01' }]), fi('2858394-9', [{ name: 'Nordea Bank Abp', type: '1' }])] }, ...none });
  const r = await company.run({ company: 'Nordea', jurisdiction: 'Finland' });
  assert.equal(r.fields.legal_name, 'Nordea Bank Abp');
  const p = await company.run({ company: 'Nordea Pankki', jurisdiction: 'Finland' });
  assert.notEqual(p.fields.legal_name, 'Vanha Oy');
});

test('a dead company does not hide the live one people mean', async (t) => {
  stubFetch(t, { 'opendata.cro.ie': { result: { records: [ie(1, 'IRISH LIFE LIMITED', 'Dissolved'), ie(2, 'IRISH LIFE GROUP LIMITED')] } }, ...none });
  const r = await company.run({ company: 'Irish Life', jurisdiction: 'Ireland' });
  assert.deepEqual([r.fields.registration_id, r.fields.active], ['2', true]);
  assert.match(r.answer, /IRISH LIFE LIMITED/);
  const full = await company.run({ company: 'Irish Life Limited', jurisdiction: 'Ireland' });
  assert.deepEqual([full.fields.registration_id, full.fields.active], ['1', false]);
});

test('a dead company that only resembles the name is not reported as closed when live ones start the same way', async (t) => {
  const no = (navn: string, n: string, o: object = {}) => ({ navn, organisasjonsnummer: n, ...o });
  stubFetch(t, { 'brreg.no': { _embedded: { enheter: [no('FJORDLINE HOLDING AS', '1', { slettedato: '2010-01-01' }), no('FJORDLINE SHIPPING ASA', '2'), no('FJORDLINE CARGO AS', '3')] } }, ...none });
  const r = await company.run({ company: 'Fjordline', jurisdiction: 'Norway' });
  assert.equal(r.fields.found, false);
  assert.ok(!('active' in r.fields));
  assert.match(r.answer, /FJORDLINE SHIPPING ASA/);
});

test('a one-letter name needs the same legal form', async (t) => {
  const calls = stubFetch(t, { 'api.gleif.org': gleif([lei('X', { country: 'LU' }), lei('X S.à r.l.', { country: 'LU', id: 'Y' })]) });
  const r = await company.run({ company: 'X Corp' });
  assert.equal(r.fields.found, false);
  assert.ok(calls.every((c) => /X\+Corp/i.test(c)), 'the register is asked for the whole name, because "X" alone is too slow');
});

// Well-known names that a register does not list

test('a well-known old name leads to the company as it is now, read live from the register', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('FACEBOOK OPERATIONS, LLC', { country: 'US', id: 'A' }), lei('Meta Platforms, Inc.', { country: 'US', region: 'US-DE', number: '3835815', id: 'BQ4BKCS1HXDV9HN80Z93' })]) });
  const r = await company.run({ company: 'Facebook, Inc.', jurisdiction: 'United States' });
  assert.equal(r.fields.legal_name, 'Meta Platforms, Inc.');
  assert.equal(r.fields.name_match, 'former name');
  assert.match(r.answer, /own list/i);
  assert.equal((await company.run({ company: 'Facebook Operations LLC', jurisdiction: 'United States' })).fields.legal_name, 'FACEBOOK OPERATIONS, LLC');
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'api.gleif.org': gleif([lei('FACEBOOK IRELAND LIMITED', { country: 'IE' }), lei('Meta Platforms, Inc.', { country: 'US', id: 'BQ4BKCS1HXDV9HN80Z93' })]), 'opendata.cro.ie': { result: { records: [] } } });
  assert.notEqual((await company.run({ company: 'Facebook', jurisdiction: 'Ireland' })).fields.legal_name, 'Meta Platforms, Inc.', 'the short list is not used for another country');
});

test('a short name such as IBM leads to the full one', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('IBM CREDIT LLC', { country: 'US', id: 'A' }), lei('INTERNATIONAL BUSINESS MACHINES CORPORATION', { country: 'US', region: 'US-NY', id: 'VGRQXHF3J8VDLUA7XE92' })]) });
  const r = await company.run({ company: 'IBM' });
  assert.equal(r.fields.legal_name, 'INTERNATIONAL BUSINESS MACHINES CORPORATION');
  assert.equal(r.fields.name_match, 'short name');
});

// Entries that may be out of date

test('an entry nobody renewed opens with that, not with a plain yes', async (t) => {
  const old: any = lei('TWITTER, INC.', { country: 'US' }); old.attributes.registration = { status: 'LAPSED', nextRenewalDate: '2024-02-06T12:00:00Z' };
  const broke: any = lei('Insolvent AG', { id: 'B' }); broke.attributes.entity.eventGroups = [{ events: [{ type: 'INSOLVENCY', status: 'IN_PROGRESS', effectiveDate: '2020-08-25T00:00:00Z' }] }]; broke.attributes.registration = { status: 'ISSUED' };
  stubFetch(t, { 'api.gleif.org': gleif([old, broke]) });
  const r = await company.run({ company: 'Twitter, Inc.' });
  assert.equal(r.fields.active, true, 'this is what the register states');
  assert.match(r.answer, /^TWITTER, INC\. was last listed as active .*not renewed.*may have closed or merged/);
  assert.match(r.fields.register_status as string, /2024-02-0[67]/);
  const i = await company.run({ company: 'Insolvent AG', jurisdiction: 'Germany' });
  assert.match(i.answer.split('. ')[0], /insolvency/);
});

// Questions and slow registers

test('a question is read for the company in it', async (t) => {
  const calls = stubFetch(t, { 'api.gleif.org': gleif([lei('Wirecard AG')]) });
  for (const q of ['Is Wirecard AG still active?', 'Is Wirecard AG an active company?', 'What is the registration number of Wirecard AG?', 'Is Wirecard AG active in Germany?']) {
    assert.equal((await company.run({ company: q })).fields.legal_name, 'Wirecard AG', q);
  }
  assert.ok(calls.some((c) => c.includes('country%5D=DE')), 'the country in the question is used');
});

test('a register that never answers does not use up the whole wait', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-28T10:00:00Z') });
  stubFetch(t, { http: 'hang' });
  const done = company.run({ company: 'Norsk Hydro', jurisdiction: 'Norway' }).then(() => 'answered', (e) => e);
  let spent = 0, result: unknown;
  done.then((r) => { result = r; });
  while (result === undefined && spent < 40_000) { t.mock.timers.tick(500); spent += 500; await new Promise((ok) => setImmediate(ok)); }
  assert.ok(result instanceof SourcesDown);
  assert.ok(spent <= 18_000, `gave up after ${spent} ms`);
});

test('when a search by any name is slow, a search by legal name is tried', async (t) => {
  stubFetch(t, { 'entity.names': 503, 'entity.legalName': { data: [lei('Zorblax Aktiengesellschaft')] } });
  assert.equal((await company.run({ company: 'Zorblax AG', jurisdiction: 'Germany' })).fields.legal_name, 'Zorblax Aktiengesellschaft');
});

test('when the entry behind a well-known name cannot be read, no namesake takes its place', async (t) => {
  stubFetch(t, { 'filter%5Blei%5D': 503, 'api.gleif.org': gleif([lei('IBM SRL', { country: 'IT' })]) });
  await assert.rejects(company.run({ company: 'IBM' }), SourcesDown);
});

test('a two-letter name is searched with and without its legal form', async (t) => {
  stubFetch(t, { 'entity.names%5D=BP&': { data: [lei('BP P.L.C.', { country: 'GB', number: '00102498' })] }, 'api.gleif.org': { data: [] } });
  assert.equal((await company.run({ company: 'BP plc', jurisdiction: 'UK' })).fields.registration_id, '00102498');
});

test('a hidden address and a stand-in date are left out', async (t) => {
  stubFetch(t, { 'recherche-entreprises': { results: [fr('552120222', 'SOCIETE GENERALE', { date_creation: '1900-01-01', siege: { adresse: '[PROTÉGÉ]' } })] } });
  const r = await company.run({ company: 'Société Générale', jurisdiction: 'France' });
  assert.ok(!('registered_address' in r.fields) && !('incorporated' in r.fields));
});

test('a very short name is never answered with a longer one that starts the same way', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('X-CALIBER CAPITAL CORP.', { country: 'US' })]) });
  assert.equal((await company.run({ company: 'X Corp' })).fields.found, false);
});

test('when the national register shows only a dead near match, the global one is asked too', async (t) => {
  const old = { businessId: { value: '1' }, names: [{ name: 'Nordea Bank Finland Abp', type: '1' }], tradeRegisterStatus: '4', endDate: '2017-01-02', registrationDate: '2000-01-01', companySituations: [], addresses: [] };
  const other = { ...old, businessId: { value: '2' }, names: [{ name: 'Nordea Rahoitus Suomi Oy', type: '1' }], tradeRegisterStatus: '1', endDate: undefined };
  stubFetch(t, { 'avoindata.prh.fi': { companies: [old, other] }, 'api.gleif.org': gleif([lei('Nordea Bank Abp', { country: 'FI', number: '2858394-9' })]) });
  assert.equal((await company.run({ company: 'Nordea', jurisdiction: 'Finland' })).fields.registration_id, '2858394-9');
});

const NIKE = '787RXPR0UX0O0XUXPZ81';
test('a bare well-known name means the well-known company, not a small one that is first in the list', async (t) => {
  const rows = [lei('NIKE', { id: 'LUX', country: 'LU' }), lei('NIKE, INC.', { id: NIKE, country: 'US', region: 'US-OR', number: '060505-13' })];
  stubFetch(t, { 'api.gleif.org': gleif(rows) });
  const r = await company.run({ company: 'Nike' });
  assert.equal(r.fields.legal_name, 'NIKE, INC.', r.answer);
  assert.equal(r.fields.name_match, 'best known');
  assert.match(r.answer, /best-known company called Nike/i);
  assert.equal((await company.run({ company: 'Nike', jurisdiction: 'Luxembourg' })).fields.legal_name, 'NIKE', 'the country asked for decides');
  assert.equal((await company.run({ company: 'Nike, Inc.' })).fields.name_match, 'exact');
});

test('of two companies with one name the one with the same legal form is meant', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Zorblax', { id: 'ZA', country: 'ZA' }), lei('Zorblax Aktiengesellschaft', { id: 'DE' })]) });
  for (const name of ['Zorblax AG', 'Zorblax Aktiengesellschaft']) assert.equal((await company.run({ company: name })).fields.legal_name, 'Zorblax Aktiengesellschaft', name);
});

test('a second well-known company of the same name is mentioned', async (t) => {
  stubFetch(t, { 'api.gleif.org': gleif([lei('Siemens Aktiengesellschaft', { id: 'W38RGI023J3WT1HWRP32' })]) });
  const r = await company.run({ company: 'Siemens' });
  assert.equal(r.fields.legal_name, 'Siemens Aktiengesellschaft');
  assert.match(r.answer, /SIEMENS PLC \(United Kingdom\)/);
});

test('a legal name in another alphabet is given in English when the register has it', async (t) => {
  const samsung = lei('삼성전자(주)', { id: '9884007ER46L6N7EI764', country: 'KR' });
  (samsung.attributes.entity as any).otherNames = [{ name: 'SAMSUNG ELECTRONICS CO., LTD.', type: 'ALTERNATIVE_LANGUAGE_LEGAL_NAME' }];
  stubFetch(t, { 'api.gleif.org': gleif([samsung]) });
  const r = await company.run({ company: 'Samsung Electronics' });
  assert.equal(r.fields.legal_name, 'SAMSUNG ELECTRONICS CO., LTD.');
  assert.equal(r.fields.legal_name_original, '삼성전자(주)');
  assert.match(r.answer, /SAMSUNG ELECTRONICS CO\., LTD\. \(삼성전자\(주\)\)/);
});

test('register numbers that mix letters and digits, as in India, are looked up as numbers', async (t) => {
  const tata = lei('TATA CONSULTANCY SERVICES LIMITED', { country: 'IN', number: 'L22210MH1995PLC084781' }), sk = lei('S. K. INDUSTRIES', { country: 'IN', number: '09ADBFS0463K1ZX', id: 'SK' });
  let asked: string[] = [];
  stubFetch(t, { 'api.gleif.org': (init: unknown, url: string) => { asked.push(new URL(url).searchParams.get('filter[entity.registeredAs]') ?? ''); return gleif([tata, sk])(init, url); } });
  assert.equal((await company.run({ company: 'L22210MH1995PLC084781' })).fields.legal_name, 'TATA CONSULTANCY SERVICES LIMITED');
  assert.ok(asked.includes('L22210MH1995PLC084781'));
  assert.equal((await company.run({ company: '09adbfs0463k1zx', jurisdiction: 'India' })).fields.legal_name, 'S. K. INDUSTRIES');
  asked = [];
  await company.run({ company: 'Studio54321 Ltd' });
  assert.ok(asked.every((n) => !n), 'a name with digits in it is still a name');
});
