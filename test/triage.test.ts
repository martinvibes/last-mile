import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { triage } from '../src/services/triage.ts';
import { BadInput } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const nvd = (id: string, score: number | null) => ({ vulnerabilities: [{ cve: { id, vulnStatus: 'Analyzed', published: '2021-12-10T10:00:00', descriptions: [{ lang: 'en', value: 'A bug.' }], references: [], metrics: score === null ? {} : { cvssMetricV31: [{ source: 'nvd@nist.gov', cvssData: { version: '3.1', baseScore: score, baseSeverity: 'HIGH', vectorString: 'CVSS:3.1/AV:N' } }] } } }] });
const scores: Record<string, number | null> = { 'CVE-2021-44228': 10, 'CVE-2020-0001': 9.8, 'CVE-2020-0002': 7.5, 'CVE-2020-0003': 4.3, 'CVE-2026-154269': null };
const chance: Record<string, string> = { 'CVE-2021-44228': '0.99999', 'CVE-2020-0001': '0.2', 'CVE-2020-0002': '0.001', 'CVE-2020-0003': '0.0004' };
const net = (over: Record<string, unknown> = {}) => ({
  'services.nvd.nist.gov': (_: unknown, url: string) => { const id = new URL(url).searchParams.get('cveId')!; return id in scores ? nvd(id, scores[id]) : { vulnerabilities: [] }; },
  'cveawg.mitre.org': 404,
  'raw.githubusercontent.com/fkie-cad': 404,
  'cisa.gov': { dateReleased: '2026-12-23T17:48:01Z', count: 1, vulnerabilities: [{ cveID: 'CVE-2021-44228', vendorProject: 'Apache', product: 'Log4j2', dateAdded: '2021-12-10', dueDate: '2021-12-24', requiredAction: 'Apply updates.', knownRansomwareCampaignUse: 'Known' }] },
  'api.first.org': (_: unknown, url: string) => ({ data: new URL(url).searchParams.get('cve')!.split(',').filter((i) => chance[i]).map((cve) => ({ cve, epss: chance[cve], percentile: '0.9', date: '2026-12-27' })) }),
  ...over,
});

test('a flaw being used by attackers is patch-now, with the score, CISA dates and EPSS', async (t) => {
  stubFetch(t, net());
  const r = await triage.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.cvss_base_score, 10);
  assert.equal(r.fields.in_cisa_kev, true);
  assert.equal(r.fields.priority, 'patch-now');
  assert.equal(r.fields.epss, 0.99999);
  assert.equal((r.fields.cisa_kev as any).due_date, '2021-12-24');
  assert.match(r.answer, /base score of CVE-2021-44228 is 10/);
  assert.match(r.answer, /is in CISA's Known Exploited Vulnerabilities catalogue/);
  assert.match(r.answer, /patch now/i);
});

test('the other priorities follow the stated rule', async (t) => {
  stubFetch(t, net());
  assert.equal((await triage.run({ cve_id: 'CVE-2020-0001' })).fields.priority, 'patch-now', 'critical and likely');
  const soon = await triage.run({ cve_id: 'CVE-2020-0002' });
  assert.equal(soon.fields.priority, 'soon');
  assert.equal(soon.fields.in_cisa_kev, false);
  assert.match(soon.answer, /is not in CISA/);
  assert.equal((await triage.run({ cve_id: 'CVE-2020-0003' })).fields.priority, 'later');
  assert.ok((soon.checks as any).rule.length > 40);
});

test('a flaw nobody has scored yet gets no invented score or priority', async (t) => {
  stubFetch(t, net());
  const r = await triage.run({ cve_id: 'CVE-2026-154269' });
  assert.ok(!('cvss_base_score' in r.fields));
  assert.ok(!('priority' in r.fields));
  assert.equal(r.fields.in_cisa_kev, false);
  assert.match(r.answer, /no CVSS v3 score/);
  assert.match(r.answer, /is not in CISA/);
  assert.match(r.answer, /cannot be ranked/i);
});

test('several flaws are put in order, worst first', async (t) => {
  stubFetch(t, net());
  const r = await triage.run({ cve_id: 'CVE-2020-0003, CVE-2021-44228 and CVE-2020-0002' });
  assert.deepEqual((r.fields.ranking as any[]).map((x) => x.cve_id), ['CVE-2021-44228', 'CVE-2020-0002', 'CVE-2020-0003']);
  assert.ok(!('cvss_base_score' in r.fields), 'one score cannot stand for three flaws');
  assert.match(r.answer, /first/i);
});

test("CISA's list being down is said, not read as 'not exploited'", async (t) => {
  stubFetch(t, net({ 'cisa.gov': 'down', 'cisagov/kev-data': 'down' }));
  const r = await triage.run({ cve_id: 'CVE-2020-0002' });
  assert.ok(!('in_cisa_kev' in r.fields));
  assert.equal(r.fields.cvss_base_score, 7.5);
  assert.match(r.answer, /could not be (read|checked)/i);
});

test("CISA's copy on GitHub is used when its site is down, and EPSS may be missing", async (t) => {
  const list = (net() as any)['cisa.gov'];
  stubFetch(t, { 'cisagov/kev-data': list, ...net({ 'cisa.gov': 'down', 'api.first.org': 'down' }) });
  const r = await triage.run({ cve_id: 'CVE-2021-44228' });
  assert.equal(r.fields.in_cisa_kev, true);
  assert.ok(!('epss' in r.fields));
  assert.ok(r.limits!.some((l) => /EPSS/.test(l)));
});

test('an unknown id is not found, and text without an id is refused', async (t) => {
  stubFetch(t, net());
  const r = await triage.run({ cve_id: 'CVE-1999-9999' });
  assert.equal(r.fields.found, false);
  assert.ok(!('cvss_base_score' in r.fields) && !('priority' in r.fields));
  await assert.rejects(triage.run({ cve_id: 'the logging flaw' }), BadInput);
});

test('a flaw scored only under CVSS v4 is ranked on that score', async (t) => {
  const v4 = nvd('CVE-2025-57799', null); (v4.vulnerabilities[0].cve as any).metrics = { cvssMetricV40: [{ source: 'security-advisories@github.com', cvssData: { version: '4.0', baseScore: 8.7, baseSeverity: 'HIGH', vectorString: 'CVSS:4.0/AV:N' } }] };
  stubFetch(t, net({ 'services.nvd.nist.gov': v4 }));
  const r = await triage.run({ cve_id: 'CVE-2025-57799' });
  assert.deepEqual([r.fields.cvss_base_score, r.fields.cvss_version, r.fields.priority], [8.7, '4.0', 'soon']);
});

test('a GitHub advisory number is turned into its CVE number, and the answer says so', async (t) => {
  const calls = stubFetch(t, { 'api.osv.dev/v1/vulns/GHSA-jfh8-c2jp-5v3q': { id: 'GHSA-jfh8-c2jp-5v3q', aliases: ['CVE-2021-44228'] }, 'api.osv.dev/v1/vulns/GHSA-9999-9999-9999': { id: 'GHSA-9999-9999-9999', aliases: [], database_specific: { severity: 'HIGH' } }, 'api.osv.dev': 404, ...net() });
  const r = await triage.run({ cve_id: 'ghsa-JFH8-c2jp-5v3q' });
  assert.equal(r.fields.cve_id, 'CVE-2021-44228');
  assert.match(r.answer, /^GHSA-jfh8-c2jp-5v3q is CVE-2021-44228\. /);
  assert.ok(r.sources.some((s) => /OSV/.test(s.name)));
  assert.ok(calls.length > 1);
  await assert.rejects(triage.run({ cve_id: 'GHSA-9999-9999-9999' }), /no CVE number.*HIGH/s);
  await assert.rejects(triage.run({ cve_id: 'GHSA-2222-2222-2222' }), /does not know GHSA-2222-2222-2222/);
});

test('well-known names are ranked under their CVE numbers', async (t) => {
  stubFetch(t, net());
  const r = await triage.run({ cve_id: 'log4shell' });
  assert.equal(r.fields.cve_id, 'CVE-2021-44228');
  assert.match(r.answer, /^Log4Shell is CVE-2021-44228\. /);
  const two = await triage.run({ cve_id: 'log4shell, CVE-2021-44228 and Heartbleed' });
  assert.match(two.answer, /Heartbleed is CVE-2014-0160\./);
  assert.match(two.answer, /1\. CVE-2021-44228 \(patch now, CVSS v3\.1 base score 10 \(high\), known to be exploited/);
  assert.deepEqual((two.fields.ranking as any[]).map((x) => x.cve_id).sort(), ['CVE-2014-0160', 'CVE-2021-44228']);
});
