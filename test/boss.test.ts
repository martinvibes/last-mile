import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { forgetAll } from '../src/kit/fetch.ts';
import { route } from '../src/kit/route.ts';
import { bossTools } from '../src/kit/boss-tools.ts';
import { boss } from '../src/services/boss.ts';
import { modelStub } from './model.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => { process.env.OPENAI_API_KEY = 'test-key'; forgetAll(); });
afterEach(() => { delete process.env.OPENAI_API_KEY; });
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

test('plain code answers sums and single lookups without the model', async (t) => {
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
  const c = modelStub([{ use: [{ name: 'cve', input: { cve_id: 'CVE-2021-44228' } }, { name: 'calculate', input: { sum: '10 / 2' } }] },
    { say: { checklist: [{ item: 'CVSS score', met: true, value: '10', source: 'cve' }, { item: 'half of it', met: true, value: '5', source: 'calculate' }], result: 'The score is 10 and half of it is 5.', status: 'completed', steps: ['Looked up the CVE', 'Halved the score'], brief: 'The CVSS score is 10; half is 5.' } }]);
  stubFetch(t, { 'api.openai.com': c.reply, 'services.nvd.nist.gov': nvd });
  const r = await boss.run({ task: 'Find the score of CVE-2021-44228 and halve it' });
  assert.equal(r.fields.status, 'completed');
  assert.equal(r.fields.result, 'The score is 10 and half of it is 5.');
  assert.deepEqual(r.fields.steps, ['Looked up the CVE', 'Halved the score']);
  assert.match(r.sources[0].url, /nvd|nist/);
  assert.match(c.sent[1].input.at(-1).output, /5/);
});

const market = { 'jup.ag/swap': (_: unknown, u: string) => ({ outAmount: String(Math.round(Number(new URL(u).searchParams.get('amount')) * 16.5)), routePlan: [{ swapInfo: { label: 'Orca' } }] }), 'datapi.jup.ag': [{ id: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', decimals: 6, holderCount: 5, audit: { topHoldersPercentage: 26 } }], 'raydium.io': 500 };
const quote = { name: 'solana_token_market', input: { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' } };

test('a live trade quote counts as a source, and is named in the steps when the writing fails', async (t) => {
  const c = modelStub([{ use: [quote] }, { say: { checklist: [{ item: 'quote', met: true, value: '165 SOL', source: 'solana_token_market' }], result: '10,000 USDC gives 165 SOL.', status: 'completed', steps: ['Asked for a quote'], brief: 'Quote found.' } }]);
  stubFetch(t, { 'api.openai.com': c.reply, ...market });
  const r = await boss.run({ task: 'Get a quote to sell 10000 USDC on Solana and report it' });
  assert.equal(r.fields.status, 'completed');
  assert.ok(r.sources.some((s) => /jup\.ag/.test(s.url)));
  assert.ok(c.sent[0].tools.some((x: any) => x.name === 'read_page'));
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'api.openai.com': modelStub([{ use: [quote] }, { status: 400 }]).reply, ...market });
  const cut = await boss.run({ task: 'Get a quote to sell 10000 USDC on Solana, second' });
  assert.equal(cut.fields.status, 'partially_completed');
  assert.match(String((cut.fields.steps as string[])[0]), /^Asked Solana token market for EPj/);
});

test('when the writing fails, what was found is listed line by line, without raw page text', async (t) => {
  const page = { name: 'read_page', input: { url: 'https://example.com/x' } };
  t.mock.method(bossTools.find((x) => x.name === 'read_page')!, 'run', async () => JSON.stringify({ fields: {}, answer: 'MENU Home About', sources: [{ name: 'Example', url: 'https://example.com/x' }] }));
  stubFetch(t, { 'api.openai.com': modelStub([{ use: [{ name: 'cve', input: { cve_id: 'CVE-2021-44228' } }, quote, page] }, { status: 400 }]).reply, 'services.nvd.nist.gov': nvd, ...market });
  const r = await boss.run({ task: 'Compare the CVE-2021-44228 score with a quote for 10000 USDC on Solana, third' });
  const lines = String(r.fields.result).split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => l.startsWith('- ')));
  assert.match(lines[0], /CVE-2021-44228/);
  assert.ok(r.sources.some((s) => s.url === 'https://example.com/x'));
});

test('it looks things up at most three times before it writes', async (t) => {
  const c = modelStub([...Array(3).fill({ use: [{ name: 'calculate', input: { sum: '1 + 1' } }] }), { say: { checklist: [{ item: 'sum', met: true, value: '2', source: 'calculate' }], result: '2', status: 'completed', steps: ['Added'], brief: 'It is 2.' } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  await boss.run({ task: 'Add one and one again and again and describe it' });
  assert.deepEqual(c.sent.map((s) => s.tool_choice), ['auto', 'auto', 'auto', 'none']);
});

test('code, not the model, decides whether the job is complete', async (t) => {
  const final = (over: object) => ({ say: { checklist: [{ item: 'score', met: true, value: '10', source: 'cve' }], result: 'Done.', status: 'completed', steps: ['x'], brief: 'Done.', ...over } });
  // It cites a lookup that was never made.
  stubFetch(t, { 'api.openai.com': modelStub([final({})]).reply });
  const a = await boss.run({ task: 'Report the score, first' });
  assert.equal(a.fields.status, 'failed');
  assert.deepEqual(a.fields.missing, ['score (no live source confirmed it)']);
  assert.match(String(a.fields.brief), /^Not done/);
  assert.match(a.answer, /Missing or not confirmed: score/);
  t.mock.restoreAll();
  // One item is not met.
  stubFetch(t, { 'api.openai.com': modelStub([final({ checklist: [{ item: 'population', met: false, value: '', source: 'none' }, { item: 'name', met: true, value: 'Ada', source: 'task text' }] })]).reply });
  const b = await boss.run({ task: 'Report the score, second' });
  assert.equal(b.fields.status, 'partially_completed');
  assert.deepEqual(b.fields.missing, ['population']);
  t.mock.restoreAll();
  // Nothing is met.
  stubFetch(t, { 'api.openai.com': modelStub([final({ checklist: [{ item: 'send the email', met: false, value: '', source: 'none' }] })]).reply });
  assert.equal((await boss.run({ task: 'Send an email to Ada' })).fields.status, 'failed');
});

test('a long summary line is cut at a word', async (t) => {
  stubFetch(t, { 'api.openai.com': modelStub([{ say: { checklist: [{ item: 'poem', met: true, value: 'written', source: 'own work' }], result: 'Roses.', status: 'completed', steps: ['Wrote it'], brief: 'word '.repeat(40) } }]).reply });
  const r = await boss.run({ task: 'Write a very short poem' });
  assert.ok(String(r.fields.brief).length <= 80);
  assert.equal(r.fields.status, 'completed');
});

test('when the model cannot be used it says the task was not done', async (t) => {
  delete process.env.OPENAI_API_KEY;
  stubFetch(t, {});
  const r = await boss.run({ task: 'Write a plan for a school trip' });
  assert.equal(r.fields.status, 'failed');
  assert.match(r.answer, /not done/i);
  assert.ok(String(r.fields.brief).length <= 80);
});

test('a source that was never asked is sent back once, so the lookup is really made', async (t) => {
  const done = { checklist: [{ item: 'half', met: true, value: '21', source: 'calculate' }], result: 'Half is 21.', status: 'completed', steps: ['Halved it'], brief: 'Half is 21.' };
  const c = modelStub([{ say: done }, { use: [{ name: 'calculate', input: { sum: '42 / 2' } }] }, { say: done }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  const r = await boss.run({ task: 'Take the number of the day, which is 42, and tell me what half of it would be in a full sentence.' });
  assert.match(JSON.stringify(c.sent[1].input.at(-1)), /calculate/);
  assert.equal(r.fields.status, 'completed');
  assert.ok(!('missing' in r.fields));
});
