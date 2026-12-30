import { test } from 'node:test';
import assert from 'node:assert/strict';
import { masked, passed } from '../proof/verdict.ts';

const verdict = (id: string, usable: string) => ({ requirement_id: id, usable_fulfilment_status: usable, justification: 'why' });
test('a run passes only when every requirement is met and nothing important is wrong', () => {
  const ok = { requirement_verdicts: [verdict('R1', 'FULFILLED'), verdict('R2', 'FULFILLED')], case_verdict: 'FULLY_FULFILLED_ON_FACE' };
  assert.equal(passed(ok, ['R1', 'R2']).passed, true);
  assert.deepEqual(passed({ ...ok, requirement_verdicts: [verdict('R1', 'FULFILLED'), verdict('R2', 'PARTIAL')] }, ['R1', 'R2']), { passed: false, not_met: ['R2 PARTIAL: why'] });
  assert.equal(passed({ ...ok, case_verdict: 'INCORRECT' }, ['R1', 'R2']).passed, false);
  assert.deepEqual(passed({ ...ok, requirement_verdicts: [verdict('R1', 'FULFILLED')] }, ['R1', 'R2']).not_met, ['R2 was not graded']);
});

test('names that would tell the grader whose service was used are taken out', () => {
  const t = masked('Source: Last Mile Weather Forecast (Telegraph miner last-mile-forecast, id 7444) and last-mile-services.vercel.app; also livecert (id 7316).');
  assert.doesNotMatch(t, /last.?mile|7444/i);
  assert.match(t, /livecert \(id 7316\)/);
  assert.equal(masked('over the last mile of road'), 'over the last mile of road');
  assert.doesNotMatch(masked("came from Telegraph's Last Mile services (wallet) and Last Mile"), /Last Mile/);
});
