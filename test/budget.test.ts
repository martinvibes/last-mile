import assert from 'node:assert/strict';
import test from 'node:test';
import { costOf, createBudget } from '../src/kit/budget.ts';

test('prices a reply from its token counts', () => {
  assert.equal(costOf({ input_tokens: 1_000_000, output_tokens: 0 }), 2);
  // OpenAI counts cached and newly cached tokens inside input_tokens.
  assert.ok(Math.abs(costOf({ input_tokens: 1_300_000, input_tokens_details: { cached_tokens: 1_000_000, cache_write_tokens: 100_000 }, output_tokens: 100_000 }) - (0.4 + 0.1 + 0.25 + 1)) < 1e-9);
});

test('stops at the share of each three-hour round and starts again in the next', () => {
  let t = Date.parse('2026-12-28T00:00:00Z');
  const b = createBudget({ perDay: 3, now: () => t });
  assert.equal(b.left(), 0.375);
  b.spend(0.3);
  assert.ok(Math.abs(b.left() - 0.075) < 1e-9);
  b.spend(0.2);
  assert.equal(b.left(), 0);
  t += 3 * 3600_000;
  assert.equal(b.left(), 0.375);
});
