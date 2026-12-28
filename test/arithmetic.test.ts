import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate, findSum } from '../src/kit/arithmetic.ts';

test('works out sums in the usual order', () => {
  for (const [s, n] of [['2 + 3 * 4', 14], ['(2 + 3) * 4', 20], ['17 × 23', 391], ['10 / 4', 2.5], ['2^10', 1024], ['2 ** 3 ** 2', 512], ['-3 + 5', 2], ['1,250.50 + 0.1', 1250.6], ['0.1 + 0.2', 0.3], ['15% of 240', 36], ['$1,200 * 20%', 240], ['144 ÷ 12', 12], ['17 mod 5', 2], ['-2^2', -4], ['2 * -3', -6]] as const) assert.equal(calculate(s), n, s);
});

test('reads sums written in words', () => {
  for (const [s, n] of [['12 plus 30', 42], ['9 times 7', 63], ['100 minus 1', 99], ['100 divided by 8', 12.5], ['the square root of 144', 12], ['5 squared', 25], ['3 cubed', 27], ['20 percent of 50', 10]] as const) assert.equal(calculate(s), n, s);
});

test('refuses what is not a sum', () => {
  for (const s of ['', 'hello', '2 +', '(1', '1 / 0', '2 3', 'process.exit()', '1; 2', '9'.repeat(400), '2^99999']) assert.equal(calculate(s), undefined, s);
});

test('finds the one sum a task asks for', () => {
  assert.deepEqual(findSum('What is 17 * 23?'), { sum: '17 * 23', value: 391 });
  assert.deepEqual(findSum('Calculate 15% of 240.'), { sum: '15% of 240', value: 36 });
  assert.deepEqual(findSum('Please compute (4+6)/5'), { sum: '(4+6)/5', value: 2 });
  assert.deepEqual(findSum('How much is 12 plus 30'), { sum: '12 plus 30', value: 42 });
  for (const s of ['What is 5?', 'What is the capital of France?', 'What is 2024-05-01?', 'What is 17 * 23 and what is the capital of Peru?', 'Calculate the tax on 500', 'What is 192.168.1.1?', 'What is 24/7 support?']) assert.equal(findSum(s), undefined, s);
});
