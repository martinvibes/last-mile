import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bytecodeIn, inspect } from '../src/kit/bytecode.ts';
import { audit } from '../src/services/audit.ts';
import { forgetAll } from '../src/kit/fetch.ts';

beforeEach(() => forgetAll());
const join = (...p: string[]) => p.join('').replace(/\s/g, '');
/** Four f4 bytes inside a pushed number, one real DELEGATECALL to an address from the input, and one after STOP. */
const PICKED = join('63 f4f4f4f4 50', '6000 6000 6000 6000', '6000 35 5a f4', '00 f4');

test('an opcode is told apart from the same byte in pushed data and in code that never runs', () => {
  const r = inspect(PICKED);
  assert.deepEqual(r.opcodes.DELEGATECALL, { can_run: 1, never_runs: 1, only_data: 4 });
  assert.deepEqual(r.calls, [{ opcode: 'DELEGATECALL', at: 18, target: 'an address from the caller\'s input', checked: false, kept: true }]);
  assert.equal(r.size, 21);
  assert.equal(r.exact, true);
});

test('a branch that can never be taken is not counted, and one that can be is', () => {
  const branch = (first: string) => join(first, '6005 57 00', '5b 6000 6000 6000 6000 30 5a f4 00');
  const dest = (first: string) => inspect(branch(first).replace('6005', `60${(first.length / 2 + 4).toString(16).padStart(2, '0')}`));
  assert.equal(dest('6000').opcodes.DELEGATECALL.can_run, 0);
  assert.equal(dest('34').opcodes.DELEGATECALL.can_run, 1);
  assert.equal(dest('34').calls[0].target, 'the contract itself');
});

test('a busy loop does not hide the code behind it', () => {
  // for (i = 0; i != 100; i++) {} and then a call to an address in the input
  const r = inspect(join('5f', '5b 80 6064 14 600f 57', '6001 01 6001 56', '5b 6000 6000 6000 6000 6000 6000 35 5a f1 00'));
  assert.equal(r.opcodes.CALL.can_run, 1);
});

test('a call whose effects are always rolled back is not called a fault', async () => {
  const run = 'Which DELEGATECALL runs in this bytecode?', pick = '6000 6000 6000 6000 6000 35 5a f4';
  const undone = await audit.run({ question: run, source: `0x${join(pick, '6000 6000 fd')}` });
  assert.equal(undone.fields.highest_severity, 'no known fault found');
  assert.match(undone.answer, /undone|rolled back/);
  assert.equal((await audit.run({ question: run, source: `0x${join(pick, '00')}` })).fields.highest_severity, 'high');
});

test('a well-known storage slot is named', () => {
  assert.match(inspect(join('6000 6000 6000 6000', '7f 360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc 54', '5a f4 00')).calls[0].target, /EIP-1967/);
});

test('a check on the caller before the call is noticed', () => {
  // if (caller != storage[0]) stop; selfdestruct(caller)
  const guarded = join('33 6000 54 14 6009 57 00', '5b 33 ff');
  assert.deepEqual(inspect(guarded).calls, [{ opcode: 'SELFDESTRUCT', at: 11, target: 'the caller', checked: true, kept: true }]);
  assert.equal(inspect('33ff').calls[0].checked, false);
});

test('creation code is opened to the code it leaves on the chain, and a minimal proxy shows its target', () => {
  const made = inspect(join('6002 600c 6000 39 6002 6000 f3', '33 ff'));
  assert.equal(made.creation, true);
  assert.equal(made.opcodes.SELFDESTRUCT.can_run, 1);
  const a = 'ab'.repeat(20);
  assert.equal(inspect(`363d3d373d3d3d363d73${a}5af43d82803e903d91602b57fd5bf3`).proxy_to, `0x${a}`);
});

test('the compiler\'s own note at the end is not read as code', () => {
  const note = join('a2 64 69706673 58 22', '1220', 'f4'.repeat(32), '64 736f6c63 43 000818', '0033');
  const r = inspect(join('6000 6000 fd fe', note));
  assert.equal(r.opcodes.DELEGATECALL, undefined);
  assert.equal(r.compiler, '0.8.24');
});

test('hex is taken for bytecode only when it can be', () => {
  assert.equal(bytecodeIn('What does this runtime bytecode do: 0x33ff ?'), '33ff');
  assert.equal(bytecodeIn(`Check ${'0x' + 'ab'.repeat(20)} for bytecode problems`), null, 'an address');
  assert.equal(bytecodeIn(`Look at transaction 0x${'60'.repeat(32)}`), null, 'a hash');
  assert.equal(bytecodeIn(`0x${PICKED}${'00'.repeat(20)}`), PICKED + '00'.repeat(20));
  assert.equal(bytecodeIn(`contract T { bytes32 constant X = 0x${'60'.repeat(40)}; }`), null, 'part of source code');
});

test('a question about bytecode is answered with the count first', async () => {
  const r = await audit.run({ question: 'How many DELEGATECALL instructions can really run in this bytecode?', source: `0x${PICKED}` });
  assert.match(r.answer, /^One DELEGATECALL can run, at byte 18/);
  assert.match(r.answer, /4 .*(?:data|pushed)/);
  assert.match(r.answer, /One stands in code that never runs/);
  assert.match(r.answer, /caller's input/);
  assert.equal(r.fields.highest_severity, 'high');
  assert.equal(r.fields.language, 'EVM bytecode');
  const none = await audit.run({ question: 'Does this bytecode 0x6000f4 selfdestruct?' });
  assert.match(none.answer, /^No SELFDESTRUCT/);
});

test('the taken side of a branch keeps its own values', () => {
  // An address from the input, then "if paid, go to the call"; the other side throws the address away and stops.
  const r = inspect(join('6000 35', '34 6009 57', '50 00', '5b 6000 6000 6000 6000 84 5a f4 00'));
  assert.equal(r.calls.length, 1);
  assert.match(r.calls[0].target, /input/);
});

test('code with too many paths is not said to be free of an instruction it still holds', async () => {
  // If paid, go to a DELEGATECALL at the very end. Otherwise a long loop that counts, which takes all the steps there are.
  const code = join('34 612ef1 57 6000', '5b 6001 01', '600050'.repeat(4000), '80 35 6007 57 00', '5b 6000 6000 6000 6000 6000 35 5a f4 00');
  const r = inspect(code);
  assert.equal(r.complete, false);
  assert.equal(r.opcodes.DELEGATECALL.never_runs, 0);
  const a = await audit.run({ question: 'Which DELEGATECALL can run in this bytecode?', source: code });
  assert.doesNotMatch(a.answer, /No DELEGATECALL can run|never runs/);
  assert.match(a.answer, /not read to the end|not known/i);
});

test('a jump to an unknown place does not queue every door again and again', () => {
  const before = process.memoryUsage().heapUsed, r = inspect(join(...Array.from({ length: 9000 }, () => '5b 6000 54 6000 54 57')));
  assert.ok(r.size > 60_000);
  assert.ok((process.memoryUsage().heapUsed - before) / 1e6 < 400, 'over 400 MB');
});
