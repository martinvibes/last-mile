import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { createBudget } from '../src/kit/budget.ts';
import { think, whyStopped, type Tool } from '../src/kit/model.ts';
import { modelStub } from './model.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => { process.env.OPENAI_API_KEY = 'test-key'; });
afterEach(() => { delete process.env.OPENAI_API_KEY; delete process.env.VERCEL_OIDC_TOKEN; });

const schema = { type: 'object', additionalProperties: false, required: ['n'], properties: { n: { type: 'number' } } };
const echo: Tool = { name: 'echo', description: 'Says it back.', input_schema: { type: 'object', properties: { x: { type: 'string' } } }, run: async (i) => { if (i.x === 'bad') throw new Error('no such thing'); return `heard ${i.x}`; } };
const ask = (over: object = {}) => think<{ n: number }>({ system: 'Be right.', prompt: 'Go.', schema, tools: [echo], budget: createBudget({ perDay: 3 }), deadline: Date.now() + 50_000, ...over });

test('runs the tools it asks for, then reads the final JSON', async (t) => {
  const c = modelStub([{ use: [{ name: 'echo', input: { x: 'a' } }, { name: 'echo', input: { x: 'bad' } }, { name: 'nope', input: {} }, { name: 'echo', input: '{broken' }] }, { say: { n: 7 } }]);
  stubFetch(t, { 'api.openai.com/v1/responses': c.reply });
  const r = await ask();
  assert.deepEqual(r.value, { n: 7 });
  assert.deepEqual(r.calls.map((x) => [x.name, x.ok, x.output]), [['echo', true, 'heard a'], ['echo', false, 'no such thing'], ['nope', false, 'There is no tool called nope.'], ['echo', false, 'The input was not valid JSON.']]);
  assert.equal(c.sent[0].model, 'gpt-6.2-sol');
  assert.equal(c.sent[0].store, false); // OpenAI keeps no copy of the conversation
  assert.deepEqual(c.sent[0].text.format, { type: 'json_schema', name: 'answer', strict: true, schema });
  // The reply goes back exactly as it came, its private reasoning included, followed by one result for each call.
  const back = c.sent[1].input.slice(2);
  assert.deepEqual(back.map((x: any) => x.type), ['reasoning', 'function_call', 'function_call', 'function_call', 'function_call', ...Array(4).fill('function_call_output')]);
  assert.equal(back[0].encrypted_content, 'thought 1');
  assert.deepEqual(back.slice(5).map((x: any) => [x.call_id, x.output]), [['call_1_0', 'heard a'], ['call_1_1', 'Error: no such thing'], ['call_1_2', 'Error: There is no tool called nope.'], ['call_1_3', 'Error: The input was not valid JSON.']]);
});

test('stops asking for tools after the last round', async (t) => {
  const c = modelStub([{ use: [{ name: 'echo', input: { x: 'a' } }] }, { use: [{ name: 'echo', input: { x: 'b' } }] }, { say: { n: 1 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  assert.deepEqual((await ask({ rounds: 2 })).value, { n: 1 });
  assert.deepEqual(c.sent.map((s) => s.tool_choice), ['auto', 'auto', 'none']);
});

test('a tool that takes too long is given up, so the answer can still be written', async (t) => {
  const c = modelStub([{ use: [{ name: 'slow', input: {} }, { name: 'echo', input: { x: 'a' } }] }, { say: { n: 2 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  const slow: Tool = { name: 'slow', description: 'Never ends.', input_schema: { type: 'object', properties: {} }, run: () => new Promise(() => {}) };
  const r = await ask({ tools: [slow, echo], toolMs: 40 });
  assert.deepEqual(r.value, { n: 2 });
  assert.deepEqual(r.calls.map((x) => [x.name, x.ok, x.output]), [['slow', false, 'It took too long.'], ['echo', true, 'heard a']]);
});

test('it has to answer once the time set aside for writing begins', async (t) => {
  const c = modelStub([{ say: { n: 1 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  await ask({ deadline: Date.now() + 20_000 });
  await ask({ deadline: Date.now() + 20_000, finishMs: 25_000 });
  assert.deepEqual(c.sent.map((s) => s.tool_choice), ['auto', 'none']);
});

test('without a key, money or time it says so and spends nothing', async (t) => {
  const c = modelStub([{ say: { n: 1 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  assert.equal((await ask({ deadline: Date.now() + 1000 })).stopped, 'time');
  const empty = createBudget({ perDay: 3 }); empty.spend(1);
  assert.equal((await ask({ budget: empty })).stopped, 'budget');
  delete process.env.OPENAI_API_KEY;
  assert.equal((await ask()).stopped, 'no key');
  assert.equal(c.sent.length, 0);
});

test('counts the cost, and keeps what was found when the money runs out part way', async (t) => {
  const c = modelStub([{ use: [{ name: 'echo', input: { x: 'a' } }], tokens: 40_000 }, { say: { n: 1 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  const budget = createBudget({ perDay: 3 });
  const r = await ask({ budget });
  assert.equal(r.stopped, 'budget');
  assert.equal(r.value, undefined);
  assert.equal(r.calls.length, 1);
  assert.equal(budget.left(), 0);
});

test('a refusal, a cut-off reply, a reply without an answer or an API error gives no value', async (t) => {
  for (const [turn, why, asked] of [[{ refusal: 'I cannot help.' }, 'refused', 1], [{ say: { n: 1 }, cut: 'max_output_tokens' }, 'error', 1], [{ cut: 'content_filter' }, 'refused', 1], [{}, 'error', 1], [{ status: 400 }, 'error', 1], [{ status: 401 }, 'error', 1]] as const) {
    const c = modelStub([turn]);
    stubFetch(t, { 'api.openai.com': c.reply });
    const r = await ask();
    assert.equal(r.value, undefined);
    assert.equal(r.stopped, why, JSON.stringify(turn));
    assert.equal(c.sent.length, asked, JSON.stringify(turn));
    t.mock.restoreAll();
  }
});

test('an account without credit is not asked twice, and is named as the reason', async (t) => {
  for (const code of ['insufficient_quota', 'credit_balance_exhausted']) {
    let asked = 0;
    t.mock.method(globalThis, 'fetch', async () => { asked++; return new Response(JSON.stringify({ error: { code, message: 'x' } }), { status: 429 }); });
    const r = await ask();
    assert.equal(r.stopped, 'no credit', code);
    assert.equal(asked, 1);
    t.mock.restoreAll();
  }
  assert.match(whyStopped['no credit'], /paused/);
});

test('when time is short the answer is written with less thinking', async (t) => {
  const c = modelStub([{ say: { n: 1 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  await ask({ rounds: 0 });
  await ask({ deadline: Date.now() + 20_000, finishMs: 25_000 });
  assert.deepEqual(c.sent.map((s) => s.reasoning.effort), ['medium', 'low']);
});

test('a busy server or a lost connection gets one more try', async (t) => {
  for (const status of [429, 503, 'down'] as const) {
    const once = modelStub([{ status }, { say: { n: 2 } }]);
    stubFetch(t, { 'api.openai.com': once.reply });
    assert.deepEqual((await ask()).value, { n: 2 }, String(status));
    t.mock.restoreAll();
    const twice = modelStub([{ status }]);
    stubFetch(t, { 'api.openai.com': twice.reply });
    assert.equal((await ask()).stopped, 'error', String(status));
    assert.equal(twice.sent.length, 2);
    t.mock.restoreAll();
  }
});

test('many requests at the same moment cannot go past the money for the round', async (t) => {
  let sent = 0;
  const c = modelStub(Array.from({ length: 100 }, () => ({ say: { n: 1 } })));
  stubFetch(t, { 'api.openai.com': async (b: any, u: any) => { sent++; await new Promise((r) => setTimeout(r, 20)); return (c.reply as any)(b, u); } });
  const budget = createBudget({ perDay: 2 });
  const all = await Promise.all(Array.from({ length: 100 }, () => ask({ budget })));
  assert.ok(sent >= 1 && sent <= 10, `${sent} sent`);
  assert.equal(all.filter((r) => r.stopped === 'budget').length, 100 - sent);
  assert.ok(budget.left() > 0); // what was set aside and not used is free again
});

test('a request that failed costs nothing', async (t) => {
  stubFetch(t, { 'api.openai.com': 400 });
  const budget = createBudget({ perDay: 2 });
  assert.equal((await ask({ budget })).stopped, 'error');
  assert.equal(budget.left(), 0.25);
});

test('when the OpenAI account is empty, the free allowance on Vercel answers instead', async (t) => {
  process.env.VERCEL_OIDC_TOKEN = 'project-token';
  const c = modelStub([{ use: [{ name: 'echo', input: { x: 'a' } }] }, { say: { n: 3 } }]);
  let first = 0, sentAs: string | null = null;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (String(url).includes('api.openai.com')) { first++; return new Response(JSON.stringify({ error: { code: 'insufficient_quota' } }), { status: 429 }); }
    assert.equal(String(url), 'https://ai-gateway.vercel.sh/v1/responses');
    sentAs = new Headers(init.headers).get('authorization');
    return Response.json(c.reply(JSON.parse(String(init.body))));
  });
  const r = await ask();
  assert.deepEqual(r.value, { n: 3 });
  assert.deepEqual(r.calls.map((x) => x.output), ['heard a']);
  assert.equal(sentAs, 'Bearer project-token'); // the OpenAI key never goes there
  assert.match(c.sent[0].model, /^deepseek\//);
  assert.equal(c.sent[0].providerOptions.gateway.disallowPromptTraining, true);
  await ask();
  assert.equal(first, 1, 'an empty account is left alone for a while');
});

test('without an OpenAI key the free allowance is used, and an empty one is named as the reason', async (t) => {
  delete process.env.OPENAI_API_KEY;
  process.env.VERCEL_OIDC_TOKEN = 'project-token';
  const c = modelStub([{ say: { n: 4 } }]);
  stubFetch(t, { 'ai-gateway.vercel.sh': c.reply });
  assert.deepEqual((await ask()).value, { n: 4 });
  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: { message: 'x', type: 'insufficient_funds' } }), { status: 402 }));
  assert.equal((await ask()).stopped, 'no credit');
});

test('a busy free model is replaced by its sister model for the second try', async (t) => {
  delete process.env.OPENAI_API_KEY;
  process.env.VERCEL_OIDC_TOKEN = 'project-token';
  const c = modelStub([{ status: 429 }, { say: { n: 5 } }]);
  stubFetch(t, { 'ai-gateway.vercel.sh': c.reply });
  assert.deepEqual((await ask()).value, { n: 5 });
  assert.notEqual(c.sent[0].model, c.sent[1].model);
});

test('on Vercel the token comes with the request', async (t) => {
  delete process.env.OPENAI_API_KEY;
  const slot = Symbol.for('@vercel/request-context'), g = globalThis as any;
  g[slot] = { get: () => ({ headers: { 'x-vercel-oidc-token': 'fresh-token' } }) };
  t.after(() => { delete g[slot]; });
  let sentAs: string | null = null;
  const c = modelStub([{ say: { n: 6 } }]);
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => { sentAs = new Headers(init.headers).get('authorization'); return Response.json(c.reply(JSON.parse(String(init.body)))); });
  assert.deepEqual((await ask()).value, { n: 6 });
  assert.equal(sentAs, 'Bearer fresh-token');
});

test('a reply that leaves out a field is sent back once, and never passed on', async (t) => {
  const c = modelStub([{ say: { wrong: 1 } }, { say: { n: 8 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  assert.deepEqual((await ask()).value, { n: 8 });
  assert.match(JSON.stringify(c.sent[1].input.at(-1)), /missing: n/);
  t.mock.restoreAll();
  const never = modelStub([{ say: { n: 'seven' } }]);
  stubFetch(t, { 'api.openai.com': never.reply });
  const r = await ask();
  assert.equal(r.value, undefined);
  assert.equal(r.stopped, 'error');
  assert.equal(never.sent.length, 2);
});

test('the free model is told the format in words, since it does not always keep to it after using tools', async (t) => {
  delete process.env.OPENAI_API_KEY;
  process.env.VERCEL_OIDC_TOKEN = 'project-token';
  const c = modelStub([{ say: { n: 9 } }]);
  stubFetch(t, { 'ai-gateway.vercel.sh': c.reply });
  await ask();
  assert.match(c.sent[0].input[0].content, /^Be right\./);
  assert.ok(c.sent[0].input[0].content.includes(JSON.stringify(schema)));
  assert.equal(c.sent[0].text, undefined, 'a forced JSON reply would keep it from using the tools');
  await ask({ tools: [] });
  assert.equal(c.sent[1].text.format.type, 'json_schema');
});

test('a field that may be empty can be left out, and a list of types is understood', async (t) => {
  const loose = { type: 'object', required: ['n', 'why', 'line'], properties: { n: { type: 'integer' }, why: { type: ['string', 'null'] }, line: { type: ['integer', 'null'] } } };
  const c = modelStub([{ say: { n: 1, why: null } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  assert.deepEqual((await ask({ schema: loose })).value, { n: 1, why: null });
  assert.equal(c.sent.length, 1);
});

test('what the caller finds wrong is sent back once, with the tools still at hand', async (t) => {
  const check = (v: { n: number }, calls: unknown[]) => (v.n === 2 && !calls.length ? ['echo was not called'] : []);
  const c = modelStub([{ say: { n: 2 } }, { use: [{ name: 'echo', input: { x: 'a' } }] }, { say: { n: 2 } }]);
  stubFetch(t, { 'api.openai.com': c.reply });
  const r = await ask({ check });
  assert.deepEqual([r.value, r.calls.length], [{ n: 2 }, 1]);
  assert.match(JSON.stringify(c.sent[1].input.at(-1)), /echo was not called/);
  assert.equal(c.sent[1].tool_choice, 'auto');
  t.mock.restoreAll();
  // Still wrong the second time: the value is passed on, since the caller has its own rule for that.
  const stubborn = modelStub([{ say: { n: 2 } }]);
  stubFetch(t, { 'api.openai.com': stubborn.reply });
  assert.deepEqual((await ask({ check })).value, { n: 2 });
  assert.equal(stubborn.sent.length, 2);
});
