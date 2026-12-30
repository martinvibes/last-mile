import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limited } from '../src/kit/limited.ts';
import { createApp } from '../src/router.ts';
import { audit } from '../src/services/audit.ts';
import { BadInput, type Service } from '../src/kit/types.ts';

const never = () => /^(a+)+$/.test(`${'a'.repeat(60)}b`);

test('work that never ends is stopped, and the server goes on', () => {
  const t = performance.now();
  assert.throws(() => limited(never, 100), BadInput);
  assert.ok(performance.now() - t < 1000);
  assert.equal(limited(() => 7, 100), 7);
});

test('an error inside the work comes out as it was', () => {
  const mine = new RangeError('mine');
  assert.throws(() => limited(() => { throw mine; }), (e) => e === mine);
});

test('a request that would block the service is refused with 400', async () => {
  const s = { id: 'x', intent: 'X', title: 'X', description: '', params: [], example: {}, mapping: {}, run: async () => { never(); return { fields: {}, answer: '', sources: [] }; } } as unknown as Service;
  const t = performance.now(), r = await createApp([s], { readMs: 100 })(new Request('http://x/v1/x'));
  assert.equal(r.status, 400);
  assert.match((await r.json() as any).error, /too long to read/);
  assert.ok(performance.now() - t < 1500);
});

test('long hostile text to the contract check is answered or refused within a few seconds', async () => {
  const app = createApp([audit]);
  for (const piece of ['function ', 'contract a ', 'require( ', '(a,', 'approve old ', 'is it safe ', 'send ']) {
    const t = performance.now(), r = await app(new Request('http://x/v1/contract-audit', { method: 'POST', body: JSON.stringify({ question: piece.repeat(200_000 / piece.length) }) }));
    assert.ok(performance.now() - t < 7000, `${piece}: ${Math.round(performance.now() - t)} ms`);
    assert.ok([200, 400].includes(r.status), `${piece}: ${r.status}`);
  }
});
