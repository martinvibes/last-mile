import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { cve, parseCveId, pickScore } from '../src/services/cve.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const m = (source: string, score: number, version: string, sev = 'HIGH') => ({ source, type: source === 'nvd@nist.gov' ? 'Primary' : 'Secondary', cvssData: { version, baseScore: score, baseSeverity: sev, vectorString: `CVSS:${version}/AV:N` } });
const nvd = (metrics: object, extra: object = {}) => ({ totalResults: 1, vulnerabilities: [{ cve: { id: 'CVE-2021-44228', vulnStatus: 'Analyzed', published: '2021-12-10T10:15:09.143', descriptions: [{ lang: 'en', value: 'Apache Log4j2 allows remote code execution.' }], references: [{ url: 'https://logging.apache.org' }], metrics, ...extra } }] });
const org = (metrics: object[] = [], state = 'PUBLISHED') => ({ cveMetadata: { state, datePublished: '2021-12-10T00:00:00Z' }, containers: { cna: { descriptions: [{ lang: 'en', value: 'From CVE.org.' }], metrics } } });

test('ids are read in common forms', () => {
  for (const s of ['CVE-2021-44228', 'cve-2021-44228', 'CVE 2021 44228', '2021-44228', 'What is CVE-2021-44228?', 'cve_2021_44228']) assert.equal(parseCveId(s), 'CVE-2021-44228', s);
  for (const s of ['the logging flaw', 'CVE-21-1', '']) assert.throws(() => parseCveId(s), BadInput, s);
});

test("NVD's own v3.1 score wins, then its v3.0, then anyone else's v3", () => {
  assert.equal(pickScore({ cvssMetricV31: [m('vendor@x', 7, '3.1'), m('nvd@nist.gov', 10, '3.1')], cvssMetricV30: [m('nvd@nist.gov', 9, '3.0')] })?.score, 10);
  assert.equal(pickScore({ cvssMetricV31: [m('vendor@x', 7, '3.1')], cvssMetricV30: [m('nvd@nist.gov', 9, '3.0')] })?.score, 9);
  assert.equal(pickScore({ cvssMetricV31: [m('vendor@x', 7, '3.1')] })?.score, 7);
  assert.equal(pickScore({ cvssMetricV2: [m('nvd@nist.gov', 5, '2.0')] }), null);
});

test('gives the score, severity and description', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV31: [m('nvd@nist.gov', 10, '3.1', 'CRITICAL')] }), cveawg: org([{ cvssV3_1: { version: '3.1', baseScore: 10, baseSeverity: 'CRITICAL', vectorString: 'x' } }]) });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.cvss_score, 10);
  assert.equal(r.fields.severity, 'CRITICAL');
  assert.match(r.answer, /CVE-2021-44228.*10.*critical/i);
  assert.match(r.answer, /Log4j2/);
});

test("uses a daily copy of NVD when NVD itself refuses, and says so", async (t) => {
  const calls = stubFetch(t, { 'nvd.nist': 429, githubusercontent: nvd({ cvssMetricV31: [m('nvd@nist.gov', 10, '3.1', 'CRITICAL')] }).vulnerabilities[0].cve, cveawg: org() });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.cvss_score, 10);
  assert.ok(calls.some((c) => c.endsWith('/CVE-2021/CVE-2021-442xx/CVE-2021-44228.json')));
  assert.match(r.sources[0].name, /copy/);
});

test('uses CVE.org when NVD and its copy are down', async (t) => {
  stubFetch(t, { 'nvd.nist': 503, githubusercontent: 'down', cveawg: org([{ cvssV3_1: { version: '3.1', baseScore: 8.1, baseSeverity: 'HIGH', vectorString: 'x' } }]) });
  const r = await cve.run({ cve_id: 'CVE-2017-0144' });
  assert.equal(r.fields.cvss_score, 8.1);
  assert.match(r.sources[0].name, /CVE\.org/);
});

test('a flaw with only an old v2 score gets no v3 score, and says so', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV2: [m('nvd@nist.gov', 5, '2.0')] }), cveawg: org() });
  const r = await cve.run({ cve_id: 'CVE-1999-0001' });
  assert.equal('cvss_score' in r.fields, false);
  assert.equal(r.fields.cvss_v2_score, 5);
  assert.match(r.answer, /no CVSS v3/i);
});

test('a rejected flaw, and one that does not exist, are named as such', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({}, { vulnStatus: 'Rejected' }), cveawg: org([], 'REJECTED') });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.match(r.answer, /rejected/i);
  assert.equal('cvss_score' in r.fields, false);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'nvd.nist': { totalResults: 0, vulnerabilities: [] }, cveawg: 404 });
  const none = await cve.run({ cve_id: 'CVE-2099-99999' });
  assert.match(none.answer, /not found/i);
  assert.equal('cvss_score' in none.fields, false);
});

test('a missing score is not called missing while NVD is out of reach', async (t) => {
  stubFetch(t, { 'nvd.nist': 'down', githubusercontent: 'down', cveawg: org() });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal('cvss_score' in r.fields, false);
  assert.match(r.answer, /NVD could not be reached/);
});

test('every source down is an outage', async (t) => {
  stubFetch(t, { 'nvd.nist': 'down', githubusercontent: 'down', cveawg: 'down' });
  await assert.rejects(cve.run({ cve_id: 'CVE-2021-44228' }), SourcesDown);
});

test('when the CVE record gives a different score, the answer says so', async (t) => {
  const vendor = { cveMetadata: { state: 'PUBLISHED' }, containers: { cna: { providerMetadata: { shortName: 'microsoft' }, descriptions: [], metrics: [{ cvssV3_1: { version: '3.1', baseScore: 5.5, baseSeverity: 'MEDIUM' } }] } } };
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV31: [m('secure@microsoft.com', 5.5, '3.1'), m('nvd@nist.gov', 10, '3.1')] }), cveawg: vendor });
  const r = await cve.run({ cve_id: 'CVE-2020-1472' });
  assert.equal(r.fields.cvss_score, 10);
  assert.match(r.answer, /microsoft scored it 5\.5/i);
});

test('every kind of hyphen is understood in an id', () => {
  for (const s of ['CVE‑2021‑44228', 'CVE–2021–44228', 'CVE−2021−44228']) assert.equal(parseCveId(s), 'CVE-2021-44228', s);
});

test('a remembered answer keeps the time it was really read, and a missing score is asked for again soon', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T10:00:00Z') });
  let metrics: object = { cvssMetricV31: [m('nvd@nist.gov', 10, '3.1', 'CRITICAL')] };
  const calls = stubFetch(t, { 'nvd.nist': () => nvd(metrics), cveawg: () => org() });
  await cve.run({ cve_id: 'CVE-2021-44228' });
  t.mock.timers.setTime(Date.parse('2026-12-27T20:00:00Z'));
  const later = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(calls.filter((c) => c.includes('nvd.nist')).length, 1);
  assert.equal(later.sources[0].read_at, '2026-12-27T10:00:00Z');
  assert.equal(later.as_of, '2026-12-27T10:00:00Z');

  metrics = {};
  await cve.run({ cve_id: 'CVE-2026-1111' });
  metrics = { cvssMetricV31: [m('nvd@nist.gov', 7, '3.1')] };
  t.mock.timers.setTime(Date.parse('2026-12-27T20:15:00Z'));
  assert.equal((await cve.run({ cve_id: 'CVE-2026-1111' })).fields.cvss_score, 7);
});

test('a scorer known only by an id is given a readable name', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV31: [m('134c704f-9b21-4f2e-91b3-4a467353bcc0', 5.3, '3.1', 'MEDIUM')] }), cveawg: org() });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.scored_by, 'CISA');
  assert.match(r.answer, /scored by CISA\./);
  assert.equal(pickScore({ cvssMetricV31: [m('0fc0942c-577d-436f-ae8e-945763c79b02', 5, '3.1')] })?.source, 'the organisation that published the CVE');
  assert.equal(pickScore({ cvssMetricV31: [m('security@vendor.com', 5, '3.1')] })?.source, 'security@vendor.com');
});

test('a flaw scored only under CVSS v4 gets that score, with its version named', async (t) => {
  const v4 = { cvssMetricV40: [m('security-advisories@github.com', 8.7, '4.0')] };
  stubFetch(t, { 'nvd.nist': nvd(v4), cveawg: org() });
  const r = await cve.run({ cve_id: 'CVE-2025-57799' });
  assert.deepEqual([r.fields.cvss_score, r.fields.cvss_version], [8.7, '4.0']);
  assert.match(r.answer, /CVSS v4\.0 base score .* is 8\.7/);
  assert.match(r.answer, /no CVSS v3 score/);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'nvd.nist': 'down', githubusercontent: 'down', cveawg: org([{ cvssV4_0: { version: '4.0', baseScore: 8.6, baseSeverity: 'HIGH', vectorString: 'x' } }]) });
  assert.equal((await cve.run({ cve_id: 'CVE-2026-130494' })).fields.cvss_score, 8.6);
});

test('a v3 score from either source comes before a v4 score, and the two scales are never compared', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV40: [m('a@b.c', 9.3, '4.0')] }), cveawg: org([{ cvssV3_1: { version: '3.1', baseScore: 8.1, baseSeverity: 'HIGH' } }]) });
  assert.equal((await cve.run({ cve_id: 'CVE-2021-44228' })).fields.cvss_score, 8.1);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV31: [m('nvd@nist.gov', 9.8, '3.1')] }), cveawg: org([{ cvssV4_0: { version: '4.0', baseScore: 9.3, baseSeverity: 'CRITICAL' } }]) });
  const r = await cve.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.cvss_score, 9.8);
  assert.ok(!/9\.3/.test(r.answer) && r.checks === undefined);
});

test('a well-known name is turned into its CVE number, and the answer says so', async (t) => {
  stubFetch(t, { 'nvd.nist': nvd({ cvssMetricV31: [m('nvd@nist.gov', 10, '3.1', 'CRITICAL')] }), cveawg: org() });
  const r = await cve.run({ cve_id: 'Log4Shell' });
  assert.equal(r.fields.cve_id, 'CVE-2021-44228');
  assert.match(r.answer, /^Log4Shell is CVE-2021-44228\. /);
  assert.equal(parseCveId('how bad is dirty-cow?'), 'CVE-2016-5195');
  assert.equal(parseCveId('CVE-2014-0160 (Heartbleed)'), 'CVE-2014-0160');
  assert.doesNotMatch((await cve.run({ cve_id: 'CVE-2021-44228 Log4Shell' })).answer, /^Log4Shell is/);
  assert.throws(() => parseCveId('the poodles next door'), BadInput);
});
