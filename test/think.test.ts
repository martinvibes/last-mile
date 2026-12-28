import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { createBudget } from '../src/kit/budget.ts';
import { think, type Tool } from '../src/kit/claude.ts';
import { claudeStub } from './claude.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'test-key'; });
afterEach(() => { delete process.env.ANTHROPIC_API_KEY; });

const schema = { type: 'object', additionalProperties: false, required: ['n'], properties: { n: { type: 'number' } } };
const echo: Tool = { name: 'echo', description: 'Says it back.', input_schema: { type: 'object', properties: { x: { type: 'string' } } }, run: async (i) => { if (i.x === 'bad') throw new Error('no such thing'); return `heard ${i.x}`; } };
const ask = (over: object = {}) => think<{ n: number }>({ system: 'Be right.', prompt: 'Go.', schema, tools: [echo], budget: createBudget({ perDay: 3 }), deadline: Date.now() + 50_000, ...over });

test('runs the tools it asks for, then reads the final JSON', async (t) => {
  const c = claudeStub([{ use: [{ name: 'echo', input: { x: 'a' } }, { name: 'echo', input: { x: 'bad' } }, { name: 'nope', input: {} }] }, { say: { n: 7 } }]);
  stubFetch(t, { 'api.anthropic.com': c.reply });
  const r = await ask();
  assert.deepEqual(r.value, { n: 7 });
  assert.deepEqual(r.calls.map((x) => [x.name, x.ok, x.output]), [['echo', true, 'heard a'], ['echo', false, 'no such thing'], ['nope', false, 'There is no tool called nope.']]);
  assert.equal(c.sent[0].model, 'claude-opus-5-6');
  const results = c.sent[1].messages.at(-1).content;
  assert.deepEqual(results.map((x: any) => [x.type, x.is_error ?? false]), [['tool_result', false], ['tool_result', true], ['tool_result', true]]);
  assert.equal(c.sent[1].messages[1].content.length, 3); // the reply goes back exactly as it came
});

test('stops asking for tools after the last round', async (t) => {
  const c = claudeStub([{ use: [{ name: 'echo', input: { x: 'a' } }] }, { use: [{ name: 'echo', input: { x: 'b' } }] }, { say: { n: 1 } }]);
  stubFetch(t, { 'api.anthropic.com': c.reply });
  assert.deepEqual((await ask({ rounds: 2 })).value, { n: 1 });
  assert.deepEqual(c.sent.map((s) => s.tool_choice?.type), ['auto', 'auto', 'none']);
});

test('without a key, money or time it says so and spends nothing', async (t) => {
  const c = claudeStub([{ say: { n: 1 } }]);
  stubFetch(t, { 'api.anthropic.com': c.reply });
  assert.equal((await ask({ deadline: Date.now() + 1000 })).stopped, 'time');
  const empty = createBudget({ perDay: 3 }); empty.spend(1);
  assert.equal((await ask({ budget: empty })).stopped, 'budget');
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await ask()).stopped, 'no key');
  assert.equal(c.sent.length, 0);
});

test('counts the cost, and keeps what was found when the money runs out part way', async (t) => {
  const c = claudeStub([{ use: [{ name: 'echo', input: { x: 'a' } }], tokens: 20_000 }, { say: { n: 1 } }]);
  stubFetch(t, { 'api.anthropic.com': c.reply });
  const budget = createBudget({ perDay: 3 });
  const r = await ask({ budget });
  assert.equal(r.stopped, 'budget');
  assert.equal(r.value, undefined);
  assert.equal(r.calls.length, 1);
  assert.equal(budget.left(), 0);
});

test('a refusal, a cut-off reply, broken JSON or an API error gives no value', async (t) => {
  for (const [turn, why] of [[{ stop: 'refusal' }, 'refused'], [{ say: { n: 1 }, stop: 'max_tokens' }, 'error'], [{ stop: 'schema_enforcement_failed' }, 'error'], [{ status: 400 }, 'error'], [{ status: 401 }, 'error']] as const) {
    const c = claudeStub([turn]);
    stubFetch(t, { 'api.anthropic.com': c.reply });
    const r = await ask();
    assert.equal(r.value, undefined);
    assert.equal(r.stopped, why, JSON.stringify(turn));
    t.mock.restoreAll();
  }
});
