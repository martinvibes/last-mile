/** Reads EVM bytecode by fixed rules: which instructions can run, which bytes are only data, and where its calls go. */

export type Count = { can_run: number; never_runs: number; /** Only when the code was too long to follow every path: these may run or not. */ not_reached?: number; only_data: number };
export type Outgoing = { opcode: string; at: number; target: string; /** Whether something that can depend on the caller is looked at first. */ checked: boolean; /** Whether the transaction can end well after it, so that its effects stay. */ kept: boolean };
export type Inspected = { size: number; instructions: number; opcodes: Record<string, Count>; calls: Outgoing[]; selectors: string[]; creation: boolean; exact: boolean; /** False when the code has more paths than are followed here. */ complete: boolean; proxy_to?: string; compiler?: string; /** One line for each instruction, with a mark where it never runs. */ listing: string };

/** Name, values taken from the stack, values left on it. */
const OPS: Record<number, [string, number, number]> = {
  0x00: ['STOP', 0, 0], 0x01: ['ADD', 2, 1], 0x02: ['MUL', 2, 1], 0x03: ['SUB', 2, 1], 0x04: ['DIV', 2, 1], 0x05: ['SDIV', 2, 1], 0x06: ['MOD', 2, 1], 0x07: ['SMOD', 2, 1], 0x08: ['ADDMOD', 3, 1], 0x09: ['MULMOD', 3, 1], 0x0a: ['EXP', 2, 1], 0x0b: ['SIGNEXTEND', 2, 1],
  0x10: ['LT', 2, 1], 0x11: ['GT', 2, 1], 0x12: ['SLT', 2, 1], 0x13: ['SGT', 2, 1], 0x14: ['EQ', 2, 1], 0x15: ['ISZERO', 1, 1], 0x16: ['AND', 2, 1], 0x17: ['OR', 2, 1], 0x18: ['XOR', 2, 1], 0x19: ['NOT', 1, 1], 0x1a: ['BYTE', 2, 1], 0x1b: ['SHL', 2, 1], 0x1c: ['SHR', 2, 1], 0x1d: ['SAR', 2, 1], 0x1e: ['CLZ', 1, 1],
  0x20: ['KECCAK256', 2, 1], 0x30: ['ADDRESS', 0, 1], 0x31: ['BALANCE', 1, 1], 0x32: ['ORIGIN', 0, 1], 0x33: ['CALLER', 0, 1], 0x34: ['CALLVALUE', 0, 1], 0x35: ['CALLDATALOAD', 1, 1], 0x36: ['CALLDATASIZE', 0, 1], 0x37: ['CALLDATACOPY', 3, 0], 0x38: ['CODESIZE', 0, 1], 0x39: ['CODECOPY', 3, 0], 0x3a: ['GASPRICE', 0, 1],
  0x3b: ['EXTCODESIZE', 1, 1], 0x3c: ['EXTCODECOPY', 4, 0], 0x3d: ['RETURNDATASIZE', 0, 1], 0x3e: ['RETURNDATACOPY', 3, 0], 0x3f: ['EXTCODEHASH', 1, 1], 0x40: ['BLOCKHASH', 1, 1], 0x41: ['COINBASE', 0, 1], 0x42: ['TIMESTAMP', 0, 1], 0x43: ['NUMBER', 0, 1], 0x44: ['PREVRANDAO', 0, 1], 0x45: ['GASLIMIT', 0, 1], 0x46: ['CHAINID', 0, 1], 0x47: ['SELFBALANCE', 0, 1], 0x48: ['BASEFEE', 0, 1], 0x49: ['BLOBHASH', 1, 1], 0x4a: ['BLOBBASEFEE', 0, 1],
  0x50: ['POP', 1, 0], 0x51: ['MLOAD', 1, 1], 0x52: ['MSTORE', 2, 0], 0x53: ['MSTORE8', 2, 0], 0x54: ['SLOAD', 1, 1], 0x55: ['SSTORE', 2, 0], 0x56: ['JUMP', 1, 0], 0x57: ['JUMPI', 2, 0], 0x58: ['PC', 0, 1], 0x59: ['MSIZE', 0, 1], 0x5a: ['GAS', 0, 1], 0x5b: ['JUMPDEST', 0, 0], 0x5c: ['TLOAD', 1, 1], 0x5d: ['TSTORE', 2, 0], 0x5e: ['MCOPY', 3, 0],
  0xa0: ['LOG0', 2, 0], 0xa1: ['LOG1', 3, 0], 0xa2: ['LOG2', 4, 0], 0xa3: ['LOG3', 5, 0], 0xa4: ['LOG4', 6, 0],
  0xf0: ['CREATE', 3, 1], 0xf1: ['CALL', 7, 1], 0xf2: ['CALLCODE', 7, 1], 0xf3: ['RETURN', 2, 0], 0xf4: ['DELEGATECALL', 6, 1], 0xf5: ['CREATE2', 4, 1], 0xfa: ['STATICCALL', 6, 1], 0xfd: ['REVERT', 2, 0], 0xfe: ['INVALID', 0, 0], 0xff: ['SELFDESTRUCT', 1, 0],
};
const NUMBER = new Map(Object.entries(OPS).map(([n, [name]]) => [name, Number(n)]));
/** The instructions worth telling a reader about. */
const TOLD = ['DELEGATECALL', 'CALLCODE', 'SELFDESTRUCT', 'CALL', 'STATICCALL', 'CREATE', 'CREATE2', 'ORIGIN', 'SSTORE', 'SLOAD', 'TIMESTAMP', 'BLOCKHASH', 'PREVRANDAO'];
const ENDS = new Set(['STOP', 'RETURN', 'REVERT', 'INVALID', 'SELFDESTRUCT', 'JUMP']);

/** What is known about a value on the stack. */
type Value = { kind: 'number'; n: bigint } | { kind: 'input' | 'paid' | 'caller' | 'self' | 'slot' | 'unknown'; n?: bigint };
const UNKNOWN: Value = { kind: 'unknown' };
const FULL = (1n << 256n) - 1n;
/** How many instructions are followed, over all paths together. */
const MOST = 400_000;
const MATH: Record<string, (a: bigint, b: bigint) => bigint> = {
  ADD: (a, b) => a + b, SUB: (a, b) => a - b, MUL: (a, b) => a * b, DIV: (a, b) => (b ? a / b : 0n), MOD: (a, b) => (b ? a % b : 0n), AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b,
  LT: (a, b) => (a < b ? 1n : 0n), GT: (a, b) => (a > b ? 1n : 0n), EQ: (a, b) => (a === b ? 1n : 0n), SHL: (a, b) => (a > 255n ? 0n : b << a), SHR: (a, b) => (a > 255n ? 0n : b >> a), EXP: (a, b) => (b < 256n ? a ** b : 0n),
};
const SLOTS: Record<string, string> = {
  '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc': 'the implementation slot of EIP-1967', '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103': 'the admin slot of EIP-1967', '0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50': 'the beacon slot of EIP-1967',
  '0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3': 'the implementation slot of older OpenZeppelin proxies', '0xc5f16f0fcc639fa48a6947836d9850f504798523bf8c9a3a87d5876cf622bcf7': 'the implementation slot of EIP-1822',
};
const hex = (n: bigint, digits = 0) => `0x${n.toString(16).padStart(digits, '0')}`;
const where = (v: Value): string => v.kind === 'number' ? `the fixed address ${hex(v.n & ((1n << 160n) - 1n), 40)}` : v.kind === 'input' ? "an address from the caller's input" : v.kind === 'caller' ? 'the caller' : v.kind === 'self' ? 'the contract itself' : v.kind === 'slot' && v.n !== undefined ? `the address in ${SLOTS[hex(v.n)] ?? `storage slot ${v.n < 1000n ? v.n : hex(v.n)}`}` : 'an address the fixed rules cannot follow';

type Op = { at: number; name: string; value?: bigint; bytes: number };
function read(code: Uint8Array): Op[] {
  const out: Op[] = [];
  for (let at = 0; at < code.length; ) {
    const b = code[at], n = b >= 0x5f && b <= 0x7f ? b - 0x5f : 0;
    let value: bigint | undefined;
    if (b >= 0x5f && b <= 0x7f) { value = 0n; for (let i = 1; i <= n; i++) value = (value << 8n) | BigInt(code[at + i] ?? 0); }
    const name = value !== undefined ? `PUSH${n}` : b >= 0x80 && b <= 0x8f ? `DUP${b - 0x7f}` : b >= 0x90 && b <= 0x9f ? `SWAP${b - 0x8f}` : OPS[b]?.[0] ?? 'INVALID';
    out.push({ at, name, value, bytes: n });
    at += 1 + n;
  }
  return out;
}

export function inspect(text: string): Inspected {
  const digits = text.replace(/^0x/i, '').toLowerCase();
  let code = Uint8Array.from(digits.match(/../g) ?? [], (h) => parseInt(h, 16));
  const size = code.length;
  // The compiler leaves a note after the code, whose length is in the last two bytes.
  const note = size > 4 ? (code[size - 2] << 8) | code[size - 1] : 0;
  let compiler: string | undefined;
  if (note > 8 && note + 2 < size && code[size - 2 - note] >= 0xa1 && code[size - 2 - note] <= 0xa4) {
    const from = digits.slice((size - 2 - note) * 2), solc = /64736f6c6343([0-9a-f]{6})/.exec(from)?.[1];
    if (solc || /69706673|627a7a72/.test(from)) { code = code.slice(0, size - 2 - note); if (solc) compiler = solc.match(/../g)!.map((h) => parseInt(h, 16)).join('.'); }
  }
  const ops = read(code), index = new Map(ops.map((o, i) => [o.at, i])), doors = ops.filter((o) => o.name === 'JUMPDEST').map((o) => o.at);
  const ran = new Set<number>(), found = new Map<string, Outgoing>(), visits = new Map<string, number>();
  let exact = true, steps = 0, opened = false, copied: { from: number; size: number } | null = null, inner: Uint8Array | null = null;
  const work: { i: number; stack: Value[]; checked: boolean; made: string[] }[] = [{ i: 0, stack: [], checked: false, made: [] }];
  const keep = (made: string[]) => { for (const k of made) found.get(k)!.kept = true; };
  while (work.length && steps < MOST) {
    let { i, stack, checked, made } = work.pop()!;
    stack = [...stack];
    steps += stack.length >> 4; // a deep stack costs time and memory at every branch
    for (; i < ops.length; i++) {
      if (++steps >= MOST) break;
      const o = ops[i];
      if (o.name === 'JUMPDEST') { // the same place is walked again only when something known has changed, and not without end
        const place = `${o.at}`, n = visits.get(place) ?? 0;
        // After many rounds nothing is taken as known any more, and the place is walked one last time.
        if (n > 60) { exact = false; checked = true; stack = Array.from({ length: Math.max(24, stack.length) }, () => UNKNOWN); }
        const key = n > 60 ? `${o.at} last` : `${o.at} ${checked} ${made.join()} ${stack.slice(-12).map((v) => `${v.kind[0]}${v.n ?? ''}`).join()}`;
        if (visits.has(key)) { if (n > 60) keep(made); break; }
        visits.set(key, 1); visits.set(place, n + 1);
      }
      ran.add(i);
      if (o.value !== undefined) { stack.push({ kind: 'number', n: o.value }); continue; }
      const deep = /^(DUP|SWAP)(\d+)$/.exec(o.name);
      if (deep) {
        const n = Number(deep[2]);
        if (stack.length < n + (deep[1] === 'SWAP' ? 1 : 0)) break;
        if (deep[1] === 'DUP') stack.push(stack[stack.length - n]); else { const a = stack.length - 1, b = a - n; [stack[a], stack[b]] = [stack[b], stack[a]]; }
        continue;
      }
      const [, takes, leaves] = OPS[NUMBER.get(o.name) ?? 0xfe];
      if (stack.length < takes || stack.length > 1024) break; // it runs out of values and stops with an error
      const got = takes ? stack.splice(-takes).reverse() : [];
      if (/^(?:DELEGATECALL|CALLCODE|CALL|STATICCALL|SELFDESTRUCT)$/.test(o.name)) {
        const target = where(got[o.name === 'SELFDESTRUCT' ? 0 : 1]), key = `${o.at} ${target}`, old = found.get(key);
        found.set(key, { opcode: o.name, at: o.at, target, checked: checked && (old?.checked ?? true), kept: old?.kept ?? false });
        if (!made.includes(key)) made = [...made, key];
        if (o.name === 'SELFDESTRUCT') keep(made);
      }
      const num = (v: Value) => (v.kind === 'number' ? Number(v.n > 0xffffffn ? 0xffffffn : v.n) : -1);
      if (o.name === 'CODECOPY' && num(got[1]) > 0 && num(got[2]) > 0) copied = { from: num(got[1]), size: num(got[2]) };
      if (o.name === 'RETURN' && copied && num(got[1]) === copied.size && copied.from + copied.size <= size) inner = Uint8Array.from(digits.slice(copied.from * 2, (copied.from + copied.size) * 2).match(/../g)!, (h) => parseInt(h, 16));
      if (o.name === 'JUMP' || o.name === 'JUMPI') {
        const [to, when] = got, never = when?.kind === 'number' && when.n === 0n, always = o.name === 'JUMP' || (when?.kind === 'number' && when.n !== 0n);
        // A condition that is not only about the input or the payment can be a check on the caller.
        const next = checked || (!!when && !['number', 'input', 'paid'].includes(when.kind));
        if (!never) {
          if (to.kind === 'number') { const j = index.get(num(to)); if (j !== undefined && ops[j].name === 'JUMPDEST') work.push({ i: j, stack: [...stack], checked: next, made }); }
          else { exact = false; keep(made); if (!opened) for (const d of doors) work.push({ i: index.get(d)!, stack: Array.from({ length: 24 }, () => UNKNOWN), checked: true, made: [] }); opened = true; }
        }
        if (always) break;
        checked = next;
        continue;
      }
      if (o.name === 'STOP' || o.name === 'RETURN') keep(made);
      if (ENDS.has(o.name)) break;
      if (!leaves) continue;
      const [a, b] = got;
      let v: Value = UNKNOWN;
      if (o.name === 'CALLER' || o.name === 'ORIGIN') v = { kind: 'caller' };
      else if (o.name === 'ADDRESS') v = { kind: 'self' };
      else if (o.name === 'CALLVALUE') v = { kind: 'paid' };
      else if (o.name === 'CALLDATALOAD' || o.name === 'CALLDATASIZE') v = { kind: 'input' };
      else if (o.name === 'RETURNDATASIZE' && ![...found.keys()].length) v = { kind: 'number', n: 0n };
      else if (o.name === 'CODESIZE') v = { kind: 'number', n: BigInt(size) };
      else if (o.name === 'PC') v = { kind: 'number', n: BigInt(o.at) };
      else if (o.name === 'SLOAD') v = { kind: 'slot', ...(a.kind === 'number' ? { n: a.n } : {}) };
      else if (o.name === 'ISZERO') v = a.kind === 'number' ? { kind: 'number', n: a.n === 0n ? 1n : 0n } : a;
      else if (o.name === 'NOT' && a.kind === 'number') v = { kind: 'number', n: FULL ^ a.n };
      else if (a && b && a.kind === 'number' && b.kind === 'number' && MATH[o.name]) v = { kind: 'number', n: MATH[o.name](a.n, b.n) & FULL };
      else if (/^(?:ADD|SUB|MUL|DIV|MOD|AND|OR|XOR|LT|GT|SLT|SGT|EQ|SHL|SHR|SAR|BYTE)$/.test(o.name)) {
        const [x, y] = a.kind === 'number' ? [b, a] : [a, b];
        // Cutting a value to the size of an address leaves it what it was. Two different sources mixed are the one that says more.
        v = y.kind === 'number' || x.kind === y.kind ? x : [x, y].find((z) => z.kind === 'caller') ?? [x, y].find((z) => z.kind === 'slot' || z.kind === 'unknown') ?? x;
        if (/^(?:LT|GT|SLT|SGT|EQ)$/.test(o.name) && v.kind === 'slot') v = { kind: 'unknown' };
      }
      stack.push(v);
      for (let k = 1; k < leaves; k++) stack.push(UNKNOWN);
    }
  }
  const complete = steps < MOST;
  if (!complete) exact = false;
  if (inner && inner.length < size) return { ...inspect([...inner].map((b) => b.toString(16).padStart(2, '0')).join('')), creation: true };

  const opcodes: Record<string, Count> = {}, count = (name: string): Count => (opcodes[name] ??= { can_run: 0, never_runs: 0, only_data: 0 });
  const names = new Map(TOLD.map((name) => [NUMBER.get(name)!, name]));
  ops.forEach((o, i) => {
    if (TOLD.includes(o.name)) { const c = count(o.name); if (ran.has(i)) c.can_run++; else if (complete) c.never_runs++; else c.not_reached = (c.not_reached ?? 0) + 1; }
    for (let k = 1; k <= o.bytes; k++) { const name = names.get(code[o.at + k]); if (name) count(name).only_data++; }
  });
  for (const [name, c] of Object.entries(opcodes)) if (!c.can_run && !c.never_runs && !c.not_reached && !/^(?:DELEGATECALL|CALLCODE|SELFDESTRUCT)$/.test(name)) delete opcodes[name];
  const selectors = [...new Set(ops.flatMap((o, i) => (o.name === 'PUSH4' && ops.slice(i + 1, i + 3).some((x) => x.name === 'EQ') ? [hex(o.value!, 8)] : [])))];
  const minimal = /^(?:363d3d373d3d3d363d73|365f5f375f5f365f73)([0-9a-f]{40})5af4/.exec(digits)?.[1];
  return { size, instructions: ops.length, opcodes, calls: [...found.values()].sort((x, y) => x.at - y.at), selectors, creation: false, exact, complete, listing: ops.map((o, i) => `${o.at}: ${o.name}${o.bytes ? ` ${hex(o.value!)}` : ''}${ran.has(i) ? '' : complete ? ' (never runs)' : ' (not reached)'}`).join('\n'), ...(minimal ? { proxy_to: `0x${minimal}` } : {}), ...(compiler ? { compiler } : {}) };
}

const ABOUT = /byte-?\s?code|\bopcodes?\b|disassembl|\bevm code\b|runtime code/i;
/** The bytecode in a text, without its 0x. An address, a hash and hex inside source code are none. */
export function bytecodeIn(text: string): string | null {
  if (/\b(?:contract|library|interface)\s+\w+[^;{]*\{|\bfunction\b[^;{]*\{/.test(text)) return null;
  const about = ABOUT.test(text);
  for (const m of text.matchAll(/(?<![\w])(0x)?((?:[0-9a-fA-F]{2}){2,})(?![\w])/g)) {
    const [, prefix, digits] = m, n = digits.length;
    if (n === 40 || (n === 64 && !about) || (!prefix && (n < 20 || /^\d+$/.test(digits)))) continue;
    if (about || (n > 64 && /^(?:6[0-9a-f]|7[0-9a-f]|5f|3[0-9a-f])/i.test(digits))) return digits.toLowerCase();
  }
  return null;
}
/** The instruction a question asks about. */
export const opcodeIn = (text: string): string | undefined => TOLD.find((name) => new RegExp(`\\b${name}s?\\b`).test(text)) ?? (/delegate-?\s?call/i.test(text) ? 'DELEGATECALL' : /self-?\s?destruct/i.test(text) ? 'SELFDESTRUCT' : undefined);
