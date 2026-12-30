import { test } from 'node:test';
import assert from 'node:assert/strict';
import { table, type Result } from '../proof/table.ts';

const run = (job: string, setup: 'with' | 'without', number: number, passed: boolean, seconds: number, telegraph_usd = 0.02, model_usd = 0.2): Result => ({ job, setup, number, passed, seconds, telegraph_usd, model_usd });

test('a job is finished when two of its three runs pass, and every run is listed', () => {
  const text = table([run('AA01', 'with', 1, true, 70), run('AA01', 'with', 2, false, 110), run('AA01', 'with', 3, true, 90), run('AA01', 'without', 1, true, 200), run('AA01', 'without', 2, false, 100), run('AA01', 'without', 3, false, 300)]);
  assert.match(text, /\| AA01 \| with \| \[pass\]\(runs\/AA01\/with-1\) \[fail\]\(runs\/AA01\/with-2\) \[pass\]\(runs\/AA01\/with-3\) \| yes \| 90 s \| \$0\.02 \| \$0\.20 \|/);
  assert.match(text, /\| AA01 \| without \| .* \| no \| 200 s \|/);
});

test('fewer than three runs are not called finished', () => {
  assert.match(table([run('AA01', 'with', 1, true, 70), run('AA01', 'with', 2, true, 90)]), /\| 2 of 3 runs done \| 80 s \|/);
});
