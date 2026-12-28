import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { forgetAll } from '../src/kit/fetch.ts';
import { route } from '../src/kit/route.ts';
import { boss } from '../src/services/boss.ts';
import { claudeStub } from './claude.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'test-key'; forgetAll(); });
afterEach(() => { delete process.env.ANTHROPIC_API_KEY; });
const nvd = { vulnerabilities: [{ cve: { id: 'CVE-2021-44228', published: '2021-12-10T10:15:09.143', descriptions: [{ lang: 'en', value: 'Log4j flaw.' }], metrics: { cvssMetricV31: [{ source: 'nvd@nist.gov', type: 'Primary', cvssData: { version: '3.1', baseScore: 10, baseSeverity: 'CRITICAL', vectorString: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H' } }] } } }] };

test('a task that is one lookup is recognised, and anything more is not', () => {
  for (const [task, id, inputs] of [
    ['What is the CVSS base score of CVE-2021-44228?', 'cve', { cve_id: 'CVE-2021-44228' }],
    ['Get the current price of Bitcoin in USD', 'crypto-price', { symbol: 'Bitcoin' }],
    ['Convert 250 USD to EUR', 'currency', { amount: '250', from_currency: 'USD', to_currency: 'EUR' }],
    ['What is the temperature in Lagos right now?', 'temperature', { location: 'Lagos' }],
    ['Look up the MX records for google.com', 'dns', { name: 'google.com', record_type: 'MX' }],
    ['Is the SSL certificate of github.com valid?', 'ssl', { host: 'github.com' }],
    ['What was the unemployment rate in Nigeria in 2023?', 'unemployment', { country: 'Nigeria', year: '2023' }],
  ] as const) assert.deepEqual(route(task), { id, inputs }, task);
  for (const task of ['What is the price of gold?', 'Convert 5 miles to km and explain how', 'Look up CVE-2021-44228 and write a memo to the board', 'Compare the temperature in Lagos and Paris', 'What is the temperature in Lagos and should I carry an umbrella?', 'Write a poem', 'Get the price of Bitcoin and Ethereum', 'Is the SSL certificate of github.com valid and who hosts it?']) assert.equal(route(task), undefined, task);
});

test('plain code answers sums and single lookups without Claude', async (t) => {
  const calls = stubFetch(t, { 'services.nvd.nist.gov': nvd });
  const sum = await boss.run({ task: 'What is 17 * 23?' });
  assert.equal(sum.fields.status, 'completed');
  assert.equal(sum.fields.result, '17 * 23 = 391');
  assert.equal(calls.length, 0);
  const look = await boss.run({ task: 'What is the CVSS base score of CVE-2021-44228?' });
  assert.equal(look.fields.status, 'completed');
  assert.match(String(look.fields.result), /is 10/);
  assert.ok(String(look.fields.brief).length <= 80);
  assert.ok(look.sources.length);
});

test('a job is done from live lookups, with its checklist', async (t) => {
  const c = claudeStub([{ use: [{ name: 'cve', input: { cve_id: 'CVE-2021-44228' } }, { name: 'calculate', input: { sum: '10 / 2' } }] },
    { say: { checklist: [{ item: 'CVSS score', met: true, value: '10', source: 'cve' }, { item: 'half of it', met: true, value: '5', source: 'calculate' }], result: 'The score is 10 and half of it is 5.', status: 'completed', steps: ['Looked up the CVE', 'Halved the score'], brief: 'The CVSS score is 10; half is 5.' } }]);
  stubFetch(t, { 'api.anthropic.com': c.reply, 'services.nvd.nist.gov': nvd });
  const r = await boss.run({ task: 'Find the score of CVE-2021-44228 and halve it' });
  assert.equal(r.fields.status, 'completed');
  assert.equal(r.fields.result, 'The score is 10 and half of it is 5.');
  assert.deepEqual(r.fields.steps, ['Looked up the CVE', 'Halved the score']);
  assert.match(r.sources[0].url, /nvd|nist/);
  assert.match(c.sent[1].messages.at(-1).content[1].content, /5/);
});

test('code, not the model, decides whether the job is complete', async (t) => {
  const final = (over: object) => ({ say: { checklist: [{ item: 'score', met: true, value: '10', source: 'cve' }], result: 'Done.', status: 'completed', steps: ['x'], brief: 'Done.', ...over } });
  // It cites a lookup that was never made.
  stubFetch(t, { 'api.anthropic.com': claudeStub([final({})]).reply });
  const a = await boss.run({ task: 'Report the score, first' });
  assert.equal(a.fields.status, 'failed');
  assert.deepEqual(a.fields.missing, ['score (no live source confirmed it)']);
  assert.match(String(a.fields.brief), /^Not done/);
  assert.match(a.answer, /Missing or not confirmed: score/);
  t.mock.restoreAll();
  // One item is not met.
  stubFetch(t, { 'api.anthropic.com': claudeStub([final({ checklist: [{ item: 'population', met: false, value: '', source: 'none' }, { item: 'name', met: true, value: 'Ada', source: 'task text' }] })]).reply });
  const b = await boss.run({ task: 'Report the score, second' });
  assert.equal(b.fields.status, 'partially_completed');
  assert.deepEqual(b.fields.missing, ['population']);
  t.mock.restoreAll();
  // Nothing is met.
  stubFetch(t, { 'api.anthropic.com': claudeStub([final({ checklist: [{ item: 'send the email', met: false, value: '', source: 'none' }] })]).reply });
  assert.equal((await boss.run({ task: 'Send an email to Ada' })).fields.status, 'failed');
});

test('a long summary line is cut at a word', async (t) => {
  stubFetch(t, { 'api.anthropic.com': claudeStub([{ say: { checklist: [{ item: 'poem', met: true, value: 'written', source: 'own work' }], result: 'Roses.', status: 'completed', steps: ['Wrote it'], brief: 'word '.repeat(40) } }]).reply });
  const r = await boss.run({ task: 'Write a very short poem' });
  assert.ok(String(r.fields.brief).length <= 80);
  assert.equal(r.fields.status, 'completed');
});

test('when Claude cannot be used it says the task was not done', async (t) => {
  delete process.env.ANTHROPIC_API_KEY;
  stubFetch(t, {});
  const r = await boss.run({ task: 'Write a plan for a school trip' });
  assert.equal(r.fields.status, 'failed');
  assert.match(r.answer, /not done/i);
  assert.ok(String(r.fields.brief).length <= 80);
});
