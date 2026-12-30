import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gate, hideUs, isOurs } from '../proof/rules.ts';

const ids = ['7444', '7439'];
const ask = (name: string, args: object) => ({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name, arguments: args } });
const reply = (body: object) => ({ jsonrpc: '2.0', id: 5, result: { content: [{ type: 'text', text: JSON.stringify(body) }] } });

test('our services are known by name, by slug and by number', () => {
  for (const x of ['last-mile-forecast', 'Last Mile Weather Forecast (id 7444)', '7444', 7439]) assert.equal(isOurs(x, ids), true, String(x));
  for (const x of ['livecert', '7316', 'Argus Crypto Spot Price (id 7316)', 'the last mile of delivery']) assert.equal(isOurs(x, ids), false, String(x));
});

test('without us, lists lose our services and nothing else', () => {
  const list = { count: 3, miners: [{ id: '7444', slug: 'last-mile-forecast' }, { id: '1', slug: 'other' }], top_ranked: [{ rank: 1, miner: 'last-mile-wallet' }, { rank: 2, miner: 'livecert' }] };
  assert.deepEqual(hideUs(list, ids), { count: 3, miners: [{ id: '1', slug: 'other' }], top_ranked: [{ rank: 2, miner: 'livecert' }] });
});

test('without us, our services cannot be called and an answer by one of them is withheld', () => {
  const g = gate({ mode: 'without', ids, perAsk: 0.05, perJob: 0.25 });
  assert.match(JSON.stringify(g.out(ask('telegraph_ask_miner', { miner: 'last-mile-forecast', question: 'x' })).answer), /miner not found: last-mile-forecast/);
  assert.equal(g.out(ask('telegraph_ask', { question: 'x' })).answer, undefined);
  const back = g.in(reply({ answer: { t: 1 }, miner: 'Last Mile Weather Forecast (id 7444)', cost_usd: 0.01 }));
  assert.match(JSON.stringify(back.message), /could not route this question/);
  assert.doesNotMatch(JSON.stringify(back.message), /Last Mile/);
  assert.equal(back.withheld, true);
  assert.equal(g.spent(), 0.01);
});

test('with us, the same call and the same answer pass unchanged', () => {
  const g = gate({ mode: 'with', ids, perAsk: 0.05, perJob: 0.25 }), m = ask('telegraph_ask_miner', { miner: 'last-mile-forecast', question: 'x' });
  assert.equal(g.out(m).answer, undefined);
  const r = reply({ answer: { t: 1 }, miner: 'Last Mile Weather Forecast (id 7444)', cost_usd: 0.01 });
  assert.deepEqual(g.in(r).message, r);
});

test('both setups have the same limits per question and per job', () => {
  for (const mode of ['with', 'without'] as const) {
    const g = gate({ mode, ids, perAsk: 0.05, perJob: 0.1 });
    assert.equal((g.out(ask('telegraph_ask', { question: 'x', max_budget_usd: 2 })).message as any).params.arguments.max_budget_usd, 0.05);
    assert.equal((g.out(ask('telegraph_ask', { question: 'x', max_budget_usd: 0.02 })).message as any).params.arguments.max_budget_usd, 0.02);
    for (let i = 0; i < 2; i++) { g.out(ask('telegraph_ask', { question: 'x' })); g.in(reply({ answer: 1, miner: 'other', cost_usd: 0.05 })); }
    assert.match(JSON.stringify(g.out(ask('telegraph_ask', { question: 'x' })).answer), /spending limit/);
    assert.equal(g.out(ask('telegraph_find_miners', { search: 'x' })).answer, undefined, 'looking around is free');
  }
});

test('an ask that pays several services costs the sum of the payments', () => {
  const g = gate({ mode: 'without', ids: ['7444'], perAsk: 0.05, perJob: 0.25 });
  g.out({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'telegraph_ask', arguments: { question: 'Storm?' } } });
  const r = g.in({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify({ cost_usd: 0.01, payments: [{ miner: 'a', amount_uusdc: 10000 }, { miner: 'b', amount_uusdc: '10000' }, { miner: 'c', amount_uusdc: 10000 }] }) }] } });
  assert.equal(r.cost, 0.03);
  assert.equal(g.spent(), 0.03);
});
