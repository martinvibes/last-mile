import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validator } from '../src/services/validator.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const FAR = '18446744073709551615';
const row = (o: Record<string, unknown> = {}, v: Record<string, unknown> = {}) => ({ data: { index: '206', balance: '32012345678', status: 'active_ongoing', ...o, validator: { pubkey: '0xabc', effective_balance: '32000000000', slashed: false, activation_epoch: '0', exit_epoch: FAR, ...v } } });
const rewards = (got: number) => ({ data: { ideal_rewards: [{ effective_balance: '32000000000', head: '2000', target: '4000', source: '2000', inactivity: '0' }], total_rewards: [{ validator_index: '206', head: String(got ? 2000 : 0), target: String(got ? 4000 : -4000), source: String(got ? 2000 : -2000), inactivity: '0' }] } });
const head = { data: { header: { message: { slot: '15968188' } } } };
const net = (over: Record<string, unknown> = {}) => ({ '/headers/head': head, '/rewards/attestations/': rewards(1), '/validators/': row(), ...over });

test('the effective balance is given in gwei with its slot, status and recent performance', async (t) => {
  stubFetch(t, net());
  const r = await validator.run({ validator_index: '206' });
  assert.equal(r.fields.effective_balance, 32_000_000_000);
  assert.equal(r.fields.status, 'active_ongoing');
  assert.equal(r.fields.slashed, false);
  assert.equal(r.fields.slot, 15968188);
  assert.equal((r.fields.recent_performance as any).attestation_reward_pct, 100);
  assert.match(r.answer, /32,?000,?000,?000 gwei \(32 ETH\)/);
  assert.match(r.answer, /never been slashed|not been slashed/);
});

test('missed duties lower the performance figure', async (t) => {
  stubFetch(t, net({ '/rewards/attestations/499003': rewards(0) }));
  // The more particular address has to be matched first.
  t.mock.restoreAll();
  stubFetch(t, { '/rewards/attestations/499003': rewards(0), ...net() });
  const p = (await validator.run({ validator_index: '206' })).fields.recent_performance as any;
  assert.equal(p.epochs_missed, 1);
  assert.ok(p.attestation_reward_pct < 70);
});

test('a validator that has left has a zero balance, and that is a real zero', async (t) => {
  const calls = stubFetch(t, net({ '/validators/': row({ balance: '0', status: 'withdrawal_done' }, { effective_balance: '0', slashed: true, exit_epoch: '469953' }) }));
  const r = await validator.run({ validator_index: '1731581' });
  assert.equal(r.fields.effective_balance, 0);
  assert.equal(r.fields.slashed, true);
  assert.match(r.answer, /0 gwei/);
  assert.match(r.answer, /slashed/);
  assert.match(r.answer, /left|exited/);
  assert.ok(!calls.some((c) => c.includes('rewards')), 'nothing to measure once it has left');
});

test('an index nobody holds is not found, with no made-up balance', async (t) => {
  stubFetch(t, net({ '/validators/': 404 }));
  const r = await validator.run({ validator_index: '999999999' });
  assert.equal(r.fields.found, false);
  assert.ok(!('effective_balance' in r.fields));
  assert.match(r.answer, /no validator/i);
});

test('the second node answers when the first is down, and performance can be missing', async (t) => {
  stubFetch(t, { publicnode: 'down', ...net({ '/rewards/attestations/': 500 }) });
  const r = await validator.run({ validator_index: '#206' });
  assert.equal(r.fields.effective_balance, 32_000_000_000);
  assert.ok(!('recent_performance' in r.fields));
  assert.ok(r.limits!.some((l) => /performance|attestation/i.test(l)));
});

test('the index is read in the ways people write it', async (t) => {
  stubFetch(t, net());
  for (const s of ['206', '#206', 'validator 206', '206.0']) assert.equal((await validator.run({ validator_index: s })).fields.validator_index, 206, s);
  await assert.rejects(validator.run({ validator_index: 'lido' }), BadInput);
  await assert.rejects(validator.run({ validator_index: '-5' }), BadInput);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { http: 'down' });
  await assert.rejects(validator.run({ validator_index: '206' }), SourcesDown);
});

test('the status is not said twice', async (t) => {
  stubFetch(t, net());
  assert.match((await validator.run({ validator_index: '206' })).answer, /It has been active since 2020-12-01 \(status active_ongoing\)\./);
});

test('a slow performance check does not hold up the balance', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  stubFetch(t, net({ '/rewards/attestations/': 'hang' }));
  const work = validator.run({ validator_index: '206' });
  for (let i = 0; i < 14; i++) { await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(500); }
  const r = await Promise.race([work, new Promise<null>((ok) => setImmediate(() => ok(null)))]);
  assert.ok(r, 'still waiting after 7 seconds');
  assert.equal(r.fields.effective_balance, 32_000_000_000);
  assert.ok(!('recent_performance' in r.fields));
});

test('a question that names one validator is understood', async (t) => {
  stubFetch(t, net());
  assert.equal((await validator.run({ validator_index: 'What is the effective balance of validator 206?' })).fields.validator_index, 206);
  for (const q of ['Is validator 206 online?', 'is ethereum validator #206 slashed or active']) assert.equal((await validator.run({ validator_index: q })).fields.validator_index, 206, q);
  await assert.rejects(validator.run({ validator_index: '206, 1' }), BadInput);
  await assert.rejects(validator.run({ validator_index: 'is validator 206 better than 207' }), BadInput);
});

test('a validator can be named by its public key, and the answer gives its index', async (t) => {
  const key = `0x${'ab'.repeat(48)}`, calls = stubFetch(t, net({ '/validators/': row({ index: '1731' }, { pubkey: key }) }));
  for (const asked of [key, key.slice(2).toUpperCase(), `validator ${key}`]) {
    forgetAll();
    const r = await validator.run({ validator_index: asked });
    assert.equal(r.fields.validator_index, 1731, asked);
    assert.match(r.answer, /validator 1731 is/);
  }
  assert.ok(calls.some((c) => String((c as any).url ?? c).includes(`/validators/${key}`)));
  forgetAll();
  t.mock.restoreAll();
  stubFetch(t, net({ '/validators/': 404 }));
  const none = await validator.run({ validator_index: key });
  assert.equal(none.fields.found, false);
  assert.match(none.answer, /no validator with public key 0xabab/i);
  await assert.rejects(validator.run({ validator_index: '0xabc123' }), BadInput);
});
