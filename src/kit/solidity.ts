/** Fixed rules for known Solidity faults and admin powers. No language model: the same code always gives the same report. */
export type Severity = 'high' | 'medium' | 'low';
export type Finding = { id: string; title: string; severity: Severity; swc?: string; contract: string; function: string; line: number; why: string; fix: string };
export type Power = { power: 'mint' | 'freeze' | 'pause' | 'upgrade' | 'seize' | 'fees'; functions: string[]; /** No check on the caller: anyone can use these. */ anyone?: true };
type Fn = { contract: string; name: string; params: string; head: string; body: string; at: number; line: number; isConstructor: boolean; open: boolean; noVisibility: boolean; view: boolean; guarded: boolean };
type State = { name: string; type: string; hidden: boolean };
type Contract = { name: string; kind: string; parents: string[]; body: string; lineage: string; at: number; state: State[]; own: State[]; shadows: { name: string; parent: Contract }[]; structs: string[]; fns: Fn[]; kin: Fn[]; modifiers: { name: string; body: string }[]; guards: Set<string> };

/** Blanks out comments and text, and keeps every line where it was. */
export function onlyCode(source: string): string {
  const blank = (s: string) => s.replace(/[^\n]/g, ' ');
  // Code pasted onto one line would lose everything after its first "//".
  const oneLine = !/\n/.test(source.trim());
  const src = oneLine ? source.replace(/\/\/\s*SPDX-License-Identifier:\s*\S+/g, blank) : source;
  return src.replace(oneLine ? /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g : /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => (m[0] === '/' ? blank(m) : m[0] + blank(m.slice(1, -1)) + m[0]));
}

function closing(s: string, open: number): number {
  const [a, b] = s[open] === '{' ? ['{', '}'] : ['(', ')'];
  for (let i = open, depth = 0; i < s.length; i++) { if (s[i] === a) depth++; else if (s[i] === b && --depth === 0) return i; }
  return s.length - 1;
}

const IDENTITY = /(?:msg\.sender|_msgSender\(\)|tx\.origin)\s*(?:==|!=)|(?:==|!=)\s*(?:msg\.sender|_msgSender\(\)|tx\.origin)|(?:require|assert|if)\s*\(\s*[\w.]+\[\s*(?:msg\.sender|_msgSender\(\))\s*\](?:\.\w+)?\s*(?:\)|,|&&|\|\||==\s*(?:true|1))|if\s*\(\s*(?:!\s*[\w.]+\[\s*(?:msg\.sender|_msgSender\(\))\s*\](?:\.\w+)?|[\w.]+\[\s*(?:msg\.sender|_msgSender\(\))\s*\](?:\.\w+)?\s*==\s*false)\s*\)\s*\{?\s*(?:revert|throw|return)\b|\b(?:_checkOwner|_checkRole|_onlyOwner|_requireOwner|hasRole|isOwner|isAuthorized|_authorizeUpgrade|enforceIsContractOwner)\s*\(/;
/** Checks on the caller that anyone can pass: "not claimed yet", "not a contract", "not this address". */
const ANYONE = /(?:msg\.sender|_msgSender\(\))\s*[!=]=\s*tx\.origin|tx\.origin\s*[!=]=\s*(?:msg\.sender|_msgSender\(\))|require\s*\(\s*(?:(?:msg\.sender|_msgSender\(\))\s*!=|[\w.()]+\s*!=\s*(?:msg\.sender|_msgSender\(\)))|if\s*\(\s*[\w.]+\[\s*(?:msg\.sender|_msgSender\(\))\s*\](?:\.\w+)?\s*(?:==\s*true\s*)?\)\s*\{?\s*(?:revert|throw|return)\b/g;
const knowsCaller = (body: string): boolean => IDENTITY.test(body.replace(ANYONE, ' '));
const GUARD_NAME = /\b(?:only\w*|auth|authP?|requiresAuth|restricted|initializer|reinitializer|onlyInitializing|isOwner|ownerOnly|whenOwner|hasRole|adminOnly|governance)\b/i;
const NO_REENTRY = /\b(?:nonReentrant|noReentran\w*|nonreentrant|lock|mutex|noReentry)\b/i;

function parse(code: string, old: boolean): Contract[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') starts.push(i + 1);
  const lineOf = (at: number) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } return lo + 1; };
  const out: Contract[] = [];
  for (const m of code.matchAll(/\b(contract|library|interface)\s+(\w+)\s*(?:is\s+([^{]+))?\{/g)) {
    const at = m.index + m[0].length - 1, end = closing(code, at), body = code.slice(at + 1, end), from = at + 1;
    const c: Contract = { name: m[2], kind: m[1], parents: (m[3] ?? '').replace(/\([^)]*\)/g, '').split(',').map((s) => s.trim().split('.').at(-1)!).filter(Boolean), body, lineage: body, at: from, state: [], own: [], shadows: [], structs: [...body.matchAll(/\bstruct\s+(\w+)/g)].map((x) => x[1]), fns: [], kin: [], modifiers: [], guards: new Set() };
    let top = ''; // what is left at the first level: the state variables
    for (let i = 0, last = 0; ; ) {
      const re = /\{/g; re.lastIndex = i;
      const o = re.exec(body);
      if (!o) { top += body.slice(last); break; }
      top += body.slice(last, o.index) + ';';
      i = last = closing(body, o.index) + 1;
    }
    for (const part of top.split(';')) {
      const v = /^\s*(mapping\s*\([\s\S]*\)|[\w.]+(?:\s+payable)?(?:\s*\[[^\]]*\])*)\s+((?:(?:public|private|internal|constant|immutable|transient|override)\s+)*)(\w+)\s*(?:=[\s\S]*)?$/.exec(part.replace(/[\s\S]*\b(?:event|error|using)\b[\s\S]*/, ''));
      if (v && !/\b(?:constant|immutable)\b/.test(v[2]) && !/^(?:function|modifier|constructor|struct|enum|return|import|pragma|is)$/.test(v[1])) c.state.push({ type: v[1], name: v[3], hidden: /\bprivate\b/.test(v[2]) });
    }
    for (const f of body.matchAll(/\bmodifier\s+(\w+)\s*(?:\([^)]*\))?[^{;]*\{/g)) { const o = f.index + f[0].length - 1, b = body.slice(o, closing(body, o)); c.modifiers.push({ name: f[1], body: b }); if (knowsCaller(b)) c.guards.add(f[1]); }
    for (const f of body.matchAll(/\b(?:function\b\s*(\w*)|(constructor|fallback|receive))\s*\(/g)) {
      const p = f.index + f[0].length - 1, pe = closing(body, p);
      const rest = /[{;]/g; rest.lastIndex = pe;
      const o = rest.exec(body);
      if (!o || o[0] === ';') continue;
      const head = body.slice(pe + 1, o.index), name = f[1] || f[2] || 'fallback';
      const isConstructor = f[2] === 'constructor' || (old && f[1] === c.name);
      const stated = /\b(?:public|external|internal|private)\b/.exec(head)?.[0];
      c.fns.push({ contract: c.name, name, params: body.slice(p + 1, pe), head, body: body.slice(o.index + 1, closing(body, o.index)), at: from + o.index + 1, line: lineOf(from + f.index), isConstructor, open: !isConstructor && stated !== 'internal' && stated !== 'private' && c.kind !== 'interface', noVisibility: !stated && !isConstructor && !!f[1], view: /\b(?:view|pure|constant)\b/.test(head), guarded: false });
    }
    out.push(c);
  }
  const byName = new Map(out.map((c) => [c.name, c]));
  const family = (c: Contract, seen = new Set<Contract>()): Set<Contract> => { if (!seen.has(c)) { seen.add(c); for (const p of c.parents) { const q = byName.get(p); if (q) family(q, seen); } } return seen; };
  const own = new Map(out.map((c) => [c, { state: c.state, guards: c.guards }]));
  for (const c of out) {
    const all = [...family(c)];
    const state = all.flatMap((x) => own.get(x)!.state), guards = new Set(all.flatMap((x) => [...own.get(x)!.guards]));
    // An internal helper such as _checkAdmin() that compares msg.sender counts as a guard too.
    const helpers = all.flatMap((x) => x.fns).filter((f) => !f.open && !f.isConstructor && knowsCaller(f.body) && f.body.length < 400).map((f) => f.name).filter((n) => n && n !== 'fallback');
    // So does a modifier that leaves the comparison to such a helper.
    for (const m of all.flatMap((x) => x.modifiers)) if (helpers.some((h) => new RegExp(`\\b${h}\\s*\\(`).test(m.body))) guards.add(m.name);
    c.kin = all.flatMap((x) => x.fns);
    for (const f of c.fns) f.guarded = knowsCaller(f.body) || GUARD_NAME.test(f.head) || [...guards].some((g) => new RegExp(`\\b${g}\\b`).test(f.head)) || helpers.some((h) => new RegExp(`\\b${h}\\s*\\(`).test(f.body));
    c.own = own.get(c)!.state;
    for (const s of c.own) { const parent = all.find((x) => x !== c && own.get(x)!.state.some((y) => y.name === s.name && !y.hidden)); if (parent) c.shadows.push({ name: s.name, parent }); }
    c.state = state; c.guards = guards; c.lineage = all.map((x) => x.body).join('\n');
  }
  return Object.assign(out, { lineOf });
}

/** Splits a function into plain statements, with the call options of 0.6+ written the old way so they hold no braces. */
const flatCalls = (s: string): string => s.replace(/\.(call|delegatecall|staticcall)\s*\{([^{}]*)\}/g, (m, k: string, o: string) => { const v = /value\s*:\s*([^,}]+)/.exec(o); const t = v ? `.${k}.value(${v[1].trim()})` : `.${k}`; return t.length <= m.length ? t.padEnd(m.length) : t; });
function* statements(body: string): Generator<{ text: string; at: number }> {
  let start = 0, depth = 0;
  for (let i = 0; i <= body.length; i++) {
    const ch = body[i];
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (i === body.length || (depth <= 0 && (ch === ';' || ch === '{' || ch === '}'))) { const text = body.slice(start, i); if (text.trim()) yield { text, at: start + (text.length - text.trimStart().length) }; start = i + 1; depth = 0; }
  }
}
/** What runs after "if (...)" or "else" on the same line. */
function afterIf(s: string): string {
  let t = s.trim();
  for (;;) {
    const e = /^else\b/.exec(t);
    if (e) { t = t.slice(4).trim(); continue; }
    const m = /^(?:if|for|while)\s*\(/.exec(t);
    if (!m) return t;
    t = t.slice(closing(t, m[0].length - 1) + 1).trim();
  }
}

const escape = (s: string) => s.replace(/[$]/g, '\\$&');
/** The body of a function together with those of the contract's own functions it calls, and that they call. */
function reach(f: Fn, kin: Fn[]): string {
  const seen = new Set<Fn>([f]);
  for (const g of seen) for (const n of new Set([...g.body.matchAll(/(?<![\w.])([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]))) for (const k of kin) if (k.name === n && !k.isConstructor) seen.add(k);
  return [...seen].map((g) => g.body).join('\n');
}
const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
/** Syntax that only a compiler of recent years accepts. */
const CURRENT = /\{\s*(?:value|gas)\s*:|\bunchecked\s*\{|\brevert\s+\w+\s*\(|\berror\s+\w+\s*\(|\bpayable\s*\(|\b(?:receive|fallback)\s*\(\s*\)\s*external|\b(?:constructor|calldata|virtual|override|immutable)\b/;
/** Whether two names are the same but for a letter or two: a misspelt constructor. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length] <= 2;
}
const words = (s: string): string[] => s.match(/[A-Za-z_]\w*/g) ?? [];
const CLOCK = /\b(?:now|block\.timestamp)\b/, LUCK = /\b(?:now|block\.(?:timestamp|number|difficulty|prevrandao|coinbase|gaslimit|blockhash)|blockhash)\b/;

type Slot = State & { slot: number; from: number; size: number };
/** Where each record of a contract without parents is kept. Undefined when a type is not one of the plain ones. */
function layout(c: Contract): Slot[] | undefined {
  if (c.parents.length) return;
  const out: Slot[] = []; let slot = 0, from = 0;
  for (const v of c.own) {
    const t = v.type.replace(/\s+/g, ' ').trim(), bits = /^u?int(\d*)$/.exec(t), fixed = /^bytes(\d+)$/.exec(t);
    const whole = /^mapping|^(?:string|bytes)$|\[\s*\]$/.test(t), size = whole ? 32 : /^address(?: payable)?$/.test(t) ? 20 : t === 'bool' ? 1 : bits ? Number(bits[1] || 256) / 8 : fixed ? Number(fixed[1]) : 0;
    if (!size) return;
    if (from && (whole || from + size > 32)) { slot++; from = 0; }
    out.push({ ...v, slot, from, size });
    from += size;
    if (from >= 32) { slot++; from = 0; }
  }
  return out;
}
/** Which records of the code behind a proxy land on which of the proxy's own. Null: they are the same records. */
function mixed(proxy: Contract, behind: Contract[]): string | null {
  const mine = layout(proxy), others = behind.filter((c) => c.kind === 'contract' && c !== proxy && c.own.length && !c.parents.includes(proxy.name));
  const theirs = others.length === 1 ? layout(others[0]) : undefined;
  if (!mine || !theirs) return '';
  // Writing into a mapping never touches the slot of the mapping itself.
  const hits = mine.flatMap((p) => theirs.filter((l) => l.slot === p.slot && l.from < p.from + p.size && p.from < l.from + l.size && !/^mapping/.test(l.type)).map((l) => ({ p: p.name, l: l.name, type: p.type, same: l.name === p.name && l.type === p.type })));
  if (hits.length && hits.every((h) => h.same)) return null;
  const real = hits.filter((h) => !h.same).slice(0, 4);
  if (!real.length) return '';
  const sets = (f: Fn, name: string) => new RegExp(`(?<![\\w.])${escape(name)}\\s*(?:[-+*/]?=(?!=)|\\+\\+|--)\\s*(msg\\.sender\\s*;)?`).exec(f.body);
  const f = others[0].fns.filter((x) => x.open && x.name && !x.guarded).map((x) => ({ x, sets: real.flatMap((h) => { const m = sets(x, h.l); return m ? [{ ...h, caller: !!m[1] }] : []; }) })).sort((a, b) => b.sets.length - a.sets.length)[0];
  const said = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]);
  return ` ${others[0].name}'s ${real.map((h, i) => `${i ? 'its ' : ''}${h.l} overwrites ${h.p}`).join(', and ')}.${f?.sets.length ? ` After a call of ${f.x.name}() through the proxy, ${said(f.sets.map((h, i) => `${h.p} ${i ? '' : 'holds '}${h.caller ? 'the address of whoever called' : `the new value of ${h.l}`}`))}.` : ''}`;
}

export function check(source: string, only?: { contract?: string; version?: string }) {
  const plain = onlyCode(source);
  let code = flatCalls(plain);
  // A function on its own: put it in a contract on the same line, and count what it changes by key as stored.
  if (!/\b(?:contract|library|interface)\s+\w+[^;{]*\{/.test(code)) {
    const named = [...new Set([...code.matchAll(/\b(\w+)\s*\[[^\]]*\](?:\.\w+)*\s*(?:[-+*]?=(?!=))/g)].map((m) => m[1]))].filter((n) => !new RegExp(`\\b(?:memory|calldata)\\s+${n}\\b`).test(code));
    const pragma = /^\s*pragma[^;]*;/.exec(code)?.[0] ?? '';
    // A plain name that is written but never declared must be a record of the contract, such as its owner.
    const ROLE = /^_?(?:owner|admin|creator|governor|governance|controller|minter|deployer)$/i;
    const roles = [...new Set([...code.matchAll(/(?:^|[;{}])\s*(\w+)\s*=(?!=)/g)].map((m) => m[1]))].filter((n) => ROLE.test(n) && !new RegExp(`\\baddress\\s+(?:payable\\s+)?(?:(?:public|private|internal)\\s+)?${n}\\b`).test(code));
    // The same goes for a number that is raised or lowered.
    const sums = [...new Set([...code.matchAll(/(?:^|[;{}])\s*(\w+)\s*[-+*]=/g)].map((m) => m[1]))].filter((n) => !new RegExp(`\\b(?:u?int\\d*|var)\\s+(?:(?:public|private|internal)\\s+)?${n}\\b`).test(code));
    code = `${pragma}contract Snippet{${roles.map((n) => `address ${n};`).join('')}${sums.map((n) => `uint ${n};`).join('')}${named.map((n) => `mapping(address=>uint) ${n};`).join('')}${code.slice(pragma.length)}}`;
  }
  const pragmas = [...code.matchAll(/pragma\s+solidity\s+([^;]+);/g)].map((m) => m[1]);
  const v = /(?<![\d.])0\.(\d+)/.exec(only?.version ?? pragmas[0] ?? '');
  const minor = v ? Number(v[1]) : CURRENT.test(plain) ? 8 : 4;
  const noCheck = v ? `Solidity 0.${minor} does not check for this` : 'Compilers before 0.8 do not check for this';
  const old = minor < 5, unchecked = minor < 8;
  const all = parse(code, old) as Contract[] & { lineOf(at: number): number };
  let picked: Contract[] = all;
  if (only?.contract && all.some((c) => c.name === only.contract)) {
    const seen = new Set<string>(), walk = (n: string) => { if (seen.has(n)) return; seen.add(n); all.find((c) => c.name === n)?.parents.forEach(walk); };
    walk(only.contract);
    picked = all.filter((c) => seen.has(c.name));
  }
  const findings: Finding[] = [];
  const add = (f: Fn, at: number, id: string, severity: Severity, swc: string | undefined, title: string, why: string, fix: string) => {
    if (!findings.some((x) => x.id === id && x.contract === f.contract && x.function === f.name)) findings.push({ id, title, severity, ...(swc ? { swc } : {}), contract: f.contract, function: f.name, line: all.lineOf(f.at + at), why, fix });
  };

  for (const c of picked) {
    if (c.kind === 'interface') continue;
    const names = [...new Set(c.state.map((s) => s.name))].map(escape);
    const declared = (name: string) => Math.max(0, c.body.search(new RegExp(`[\\w\\])]\\s+${escape(name)}\\s*(?:=(?!=)|;)`)));
    const onContract = (at: number, id: string, severity: Severity, swc: string | undefined, title: string, why: string, fix: string) => findings.push({ id, title, severity, ...(swc ? { swc } : {}), contract: c.name, function: '', line: all.lineOf(c.at + at), why, fix });
    if (minor < 6) for (const { name, parent } of c.shadows) {
      const checked = [...parent.body.matchAll(new RegExp(`\\b${escape(name)}\\b`, 'g'))].some((m) => /msg\.sender/.test(parent.body.slice(Math.max(0, m.index - 30), m.index + name.length + 30)));
      onContract(declared(name), 'shadowed-variable', checked ? 'high' : 'medium', 'SWC-119', `A second variable named ${name}`, `${c.name} declares ${name} again, although its parent ${parent.name} already has one. They are two separate records: code in ${parent.name}${checked ? ', such as its check on who is calling,' : ''} reads its own ${name}, and a change made in ${c.name} does not reach it.`, `Remove the second declaration, or give it another name. Solidity 0.6 and later refuse to compile this.`);
    }
    // A proxy runs other code on its own records, so records of its own in the first slots get mixed up with that code's.
    const door = c.fns.find((f) => f.name === 'fallback'), passes = (b: string) => /delegatecall\s*\(/.test(b) && /calldatacopy|msg\.data|calldatasize/.test(b) && !/:=\s*call\s*\(/.test(b);
    if (c.kind === 'contract' && door && (passes(door.body) || c.fns.some((f) => f !== door && f.name && new RegExp(`\\b${escape(f.name)}\\s*\\(`).test(door.body) && passes(f.body)))) {
      const kept = c.own.map((s) => s.name), changed = kept.some((n) => c.fns.some((f) => !f.isConstructor && new RegExp(`(?<![\\w.])${escape(n)}\\s*=(?!=)`).test(f.body)));
      const pairs = mixed(c, all);
      if (pairs !== null && (kept.length > 1 || changed)) onContract(declared(kept[0]), 'storage-collision', 'high', undefined, 'The proxy and the code behind it share the same storage slots', `The proxy keeps ${kept.slice(0, 4).join(' and ')} in its first storage slots. The code it runs through delegatecall uses the same slots for its own variables, so writing one overwrites the other, and the proxy's address or owner can be replaced or broken.${pairs}`, 'Keep them in the fixed slots of EIP-1967, as OpenZeppelin\'s proxies do. It is only safe as it is when the code behind declares the same variables first, in the same order.');
    }
    const mapsOrLists = c.state.filter((s) => /\[|mapping/.test(s.type)).map((s) => escape(s.name));
    const sendsOut = new Set(c.fns.filter((f) => /\.call\s*\.value\s*\(|\.call\s*\(/.test(f.body)).map((f) => f.name).filter((n) => n && !/^(?:fallback|receive|constructor)$/.test(n)));
    const OWNERS = c.state.filter((s) => /^address/.test(s.type) && /owner|admin|creator|governor|governance|controller|master|minter|deployer/i.test(s.name)).map((s) => escape(s.name));
    const proxy = /impl|proxy|logic|master|singleton/i;
    // Tokens come into being here, and nothing is taken for them further down.
    const makes = (f: Fn): boolean => { const t = reach(f, c.kin); return !/msg\.value|transferFrom/i.test(t) && (/\b(?:mint\w*|_\w*[mM]int\w*)\s*\(/.test(t) || (names.length > 0 && new RegExp(`\\b(?:${names.join('|')})\\b[^;=<>!]*(?:=(?!=)|\\+\\+)`).test(t))); };

    for (const f of c.fns) {
      const b = f.body, risky = f.open && !f.guarded;
      const locals = [...b.matchAll(/\b(\w+)\s+storage\s+(\w+)/g)].map((m) => m[2]).concat([...b.matchAll(/\bvar\s+(\w+)\s*=\s*\w+\s*\[/g)].map((m) => m[1]));
      const written = [...names, ...locals.map(escape)];
      const write = written.length ? new RegExp(`(?:\\bdelete\\s+(?:${written.join('|')})\\b|\\b(?:${written.join('|')})\\b(?:\\s*\\[[^\\]]*\\])*(?:\\s*\\.\\s*\\w+(?:\\s*\\[[^\\]]*\\])*)*\\s*(?:=(?!=)|\\+=|-=|\\*=|\\+\\+|--))`, 'g') : null;

      // Money or control leaves before the books are updated
      const lockedByHand = /require\s*\(\s*(?:!\s*\w*(?:lock|entered|mutex)|[\w.]*unlocked)\w*/i.test(b) || /if\s*\(\s*\w*(?:lock|entered|mutex)\w*\s*\)\s*(?:\{\s*)?(?:throw|revert|return)/i.test(b);
      if (write && !NO_REENTRY.test(f.head) && !lockedByHand && !f.isConstructor && c.kind === 'contract') {
        const outside = [/\.call\s*\.value\s*\(/, /\.call\s*(?:\.gas\s*\([^)]*\)\s*)?\(/, /\b[A-Z]\w*\s*\(\s*(?:msg\.sender|_?to|_?recipient)\s*\)\s*\.\s*\w+\s*\(/, ...[...sendsOut].filter((n) => n !== f.name).map((n) => new RegExp(`(?<![\\w.])${escape(n)}\\s*\\(`))];
        const pays = /\.\s*(?:transfer|safeTransfer)\s*\(\s*[^(),]+,/;
        const start = (r: RegExp) => { const m = r.exec(b); return m ? m.index : Infinity; };
        const writesAfter = (at: number) => { const o = b.indexOf('(', at); write.lastIndex = o < 0 ? b.length : closing(b, o) + 1; return write.exec(b); };
        const first = Math.min(...outside.map(start)), token = start(pays);
        if (first === Infinity && token < Infinity && !f.guarded && f.open && writesAfter(token)) add(f, token, 'reentrancy', 'medium', 'SWC-107', 'Reentrancy through a token', 'It sends tokens before it updates its own records. Some tokens call the receiver, who can call back in.', 'Update the records before the transfer, or add a nonReentrant guard.');
        if (first < Infinity) {
          if (writesAfter(first) && !(f.guarded && f.open)) add(f, first, 'reentrancy', 'high', 'SWC-107', 'Reentrancy', 'It calls another address before it updates its own records, so the receiver can call back in and repeat the withdrawal.', 'Update the records before the external call, or add a nonReentrant guard.');
        }
      }
      const modCalls = [...f.head.matchAll(/\b(\w+)\b/g)].map((m) => m[1]).find((n) => new RegExp(`\\bmodifier\\s+${n}\\b[^{]*\\{[^}]*\\b[A-Z]\\w*\\s*\\(\\s*msg\\.sender\\s*\\)\\s*\\.\\s*\\w+\\s*\\(`).test(c.body));
      if (modCalls && write && (write.lastIndex = 0, write.test(b))) add(f, 0, 'reentrancy', 'high', 'SWC-107', 'Reentrancy', `Its modifier ${modCalls} calls the sender's contract before the function updates its own records.`, 'Do the check after the update, or add a nonReentrant guard.');

      for (const { text, at } of statements(b)) {
        const t = afterIf(text), where = at + Math.max(0, text.trim().length - t.length);
        const low = /\.\s*(call|send|delegatecall|callcode)\s*(?:\.\s*(?:value|gas)\s*\(|\()/.exec(t);
        if (low) {
          const caught = /^\(\s*bool\s+(\w+)|^bool\s+(\w+)\s*=/.exec(t);
          const flag = caught?.[1] ?? caught?.[2];
          const used = flag ? new RegExp(`\\b${flag}\\b`).test(b.slice(at + text.trimStart().length)) : /\b(?:require|assert|return)\b|=(?!=)|^!/.test(t.slice(0, low.index)) ;
          if (!used) add(f, where, 'unchecked-call', 'medium', 'SWC-104', 'Result of a low-level call is ignored', `If this ${low[1]} fails, the function carries on as if it had worked.`, 'Check the returned value and revert when it is false.');
        }
        if (!/^(?:require|assert|super|return)\b/.test(t) && /^[\w.()[\]]+\s*\.\s*(?:transfer|transferFrom)\s*\([^()]*(?:\([^()]*\)[^()]*)*,/.test(t) && !f.view) add(f, where, 'unchecked-token', 'low', 'SWC-104', 'Token transfer result is ignored', 'Some tokens return false instead of failing.', 'Use SafeERC20, or check the returned value.');
        if (/\btx\.origin\b/.test(t) && !/msg\.sender\s*[!=]=\s*tx\.origin|tx\.origin\s*[!=]=\s*msg\.sender/.test(t) && /[!=]=\s*tx\.origin|tx\.origin\s*[!=]=/.test(text)) add(f, at, 'tx-origin', 'high', 'SWC-115', 'tx.origin used to check who is calling', 'If the owner is tricked into using a hostile contract, that contract passes this check.', 'Compare msg.sender instead.');
        if (!t.includes(':=') && LUCK.test(t) && !/%\s*2\s*\*\*/.test(t) && (/keccak256|sha3|sha256|%|\brandom|\brand\b|\bseed|\banswer/i.test(t)) && !(/%/.test(t) && !/keccak256|sha3|random|rand\b|seed|answer/i.test(t) && CLOCK.test(t) && /[<>]/.test(t))) add(f, at, 'weak-random', 'high', 'SWC-120', 'Predictable random number', 'Block values are public, and a block producer can influence them, so the outcome can be known in advance.', 'Use a verifiable random function such as Chainlink VRF, or commit and reveal.');
        if (CLOCK.test(text) && !/deadline|expir|valid(?:After|Before|Until)/i.test(text) && /\b(?:if|require|assert|while|return)\b|[<>]=?|==/.test(text)) add(f, at, 'time', 'low', 'SWC-116', 'Decision depends on the block time', 'Block producers can shift the time by several seconds.', 'Do not let a few seconds change who gets paid.');
        if (/\b(?:address\s*\(\s*)?this\s*\)?\s*\.\s*balance\s*==|==\s*(?:address\s*\(\s*)?this\s*\)?\s*\.\s*balance/.test(t + text)) add(f, at, 'exact-balance', 'medium', 'SWC-132', 'Exact balance comparison', 'Anyone can force Ether into a contract, which breaks an exact comparison.', 'Use >= or track deposits in a variable.');
        if (mapsOrLists.length && new RegExp(`\\b(?:${mapsOrLists.join('|')})\\s*\\.\\s*length\\s*(?:--|-=|=(?!=))`).test(t) && risky) add(f, at, 'array-length', 'high', 'SWC-124', 'List length can be changed by anyone', 'Shrinking an empty list wraps around, and the list then reaches every storage slot.', 'Use push and pop, and check that the list is not empty.');
        if (old && c.structs.length && new RegExp(`^(?:${c.structs.join('|')})\\s+\\w+\\s*$`).test(t)) add(f, at, 'storage-pointer', 'high', 'SWC-109', 'Uninitialised storage pointer', 'This local struct points at the first storage slots, so writing to it overwrites other variables.', 'Mark it memory, or point it at a real record.');
      }

      // Loops
      for (const l of b.matchAll(/\b(?:for|while)\s*\(/g)) {
        const pe = closing(b, l.index + l[0].length - 1), head = b.slice(l.index, pe);
        const o = /^\s*\{/.exec(b.slice(pe + 1)), inner = o ? b.slice(pe + 1, closing(b, pe + o[0].length) + 1) : b.slice(pe + 1, b.indexOf(';', pe) + 1);
        if (/\.\s*(?:transfer|send|call)\s*[.(]/.test(inner)) add(f, l.index, 'loop-payment', 'medium', 'SWC-113', 'Payments inside a loop', 'One receiver that refuses payment, or a long list, blocks everyone.', 'Let each person withdraw their own share.');
        else if (!f.view && names.length && (new RegExp(`\\b(?:${names.join('|')})\\b`).test(head) || (/<=?\s*[1-9]\d{2,}\b/.test(head) && new RegExp(`\\b(?:${names.join('|')})\\b`).test(inner)))) add(f, l.index, 'loop-growth', 'low', 'SWC-128', 'Loop that can run out of gas', 'With enough rounds the function needs more gas than a block allows, and then it always fails.', 'Limit the length, or work through it in parts.');
      }
      const push = /(?:require\s*\(|if\s*\(\s*!)?\s*\b(\w+)\s*\.\s*(?:send|transfer)\s*\(/.exec(b);
      if (push && risky && names.includes(escape(push[1])) && new RegExp(`\\b${escape(push[1])}\\s*=\\s*(?:payable\\s*\\(\\s*)?msg\\.sender`).test(b)) add(f, push.index, 'blocked-refund', 'medium', 'SWC-113', 'One user can block the next', 'It must pay the previous user first. If that address refuses payment, nobody else can take part.', 'Record the refund and let the user withdraw it.');

      // Things only an owner should be able to do
      if (f.isConstructor || c.kind === 'library') continue;
      const kill = /\b(?:selfdestruct|suicide)\s*\(/.exec(b);
      if (kill && risky) add(f, kill.index, 'open-selfdestruct', 'high', 'SWC-106', 'Anyone can destroy the contract', 'It has no check on who is calling.', 'Restrict it to the owner, or remove it.');
      const setupOnce = /require\s*\([^;]*==\s*address\s*\(\s*(?:0|0x0+)\s*\)/.test(b) && /^_*init/i.test(f.name);
      const dele = /([\w.\[\]]+)\s*\.\s*delegatecall\s*\(([^;]*)/.exec(b) ?? /([\w.\[\]]+)\s*\.\s*callcode\s*\(([^;]*)/.exec(b);
      if (dele && risky && !setupOnce) {
        const target = dele[1].split(/[.[]/)[0], params = [...f.params.matchAll(/(\w+)\s*(?:,|$)/g)].map((m) => m[1]);
        const chosen = params.includes(target), named = /^\s*abi\s*\.\s*(?:encodeWithSignature\s*\(\s*["']|encodeWithSelector\s*\(\s*[\w.]+\.selector\b|encodeCall\s*\()/.test(dele[2]);
        const forwarded = !named && (/msg\.data/.test(dele[2]) || params.some((p) => new RegExp(`\\b${p}\\b`).test(dele[2])));
        // A trial run that always ends in revert leaves nothing behind.
        const undone = /[;}]\s*revert\b[^;{}]*;\s*$/.test(b) && !/\breturn\b/.test(b.slice(dele.index));
        if (undone) { /* nothing it did stays */ } else if (chosen || (forwarded && !proxy.test(target) && !proxy.test(c.name))) add(f, dele.index, 'open-delegatecall', 'high', 'SWC-112', chosen ? 'Runs code from an address the caller picks' : 'Runs any library function the caller names', 'Code run this way can change every record in the contract and take its money.', 'Only allow a fixed, trusted address and known functions.');
      }
      if (OWNERS.length && risky && !f.view) {
        const w = new RegExp(`(?<![\\w.])(?:${OWNERS.join('|')})\\s*=(?!=)`).exec(b);
        const once = /require\s*\(\s*(?:!\s*\w*init\w*|\w*owner\w*\s*==\s*address\s*\(\s*0)/i.test(b);
        const paidFor = /\bpayable\b/.test(f.head) && /msg\.value\s*(?:[<>]|==)|(?:[<>]=?|==)\s*msg\.value/.test(b); // a throne that goes to whoever pays most
        if (w && !once && !paidFor) {
          const slip = old && /=\s*msg\.sender/.test(b.slice(w.index, w.index + 60)) && (alike(f.name.toLowerCase(), c.name.toLowerCase()) || /^construct/i.test(f.name) || (/^[A-Z]/.test(f.name) && !f.params.trim() && !/\bpayable\b/.test(f.head)));
          add(f, w.index, 'open-owner', 'high', slip ? 'SWC-118' : 'SWC-105', 'Anyone can become the owner', slip ? `${f.name} looks like a constructor, but its name differs from the contract ${c.name}, so anyone can call it.` : 'It sets the owner with no check on who is calling.', slip ? 'Write it as constructor().' : 'Restrict it to the current owner, or to one single setup call.');
        }
      }
      const roles = c.state.filter((x) => /^mapping/.test(x.type) && /^_?(?:is)?(?:owners?|admins?|minters?|operators?|authori[sz]ed|governors?)$/i.test(x.name)).map((x) => escape(x.name));
      const grant = roles.length && risky && !f.view ? new RegExp(`\\b(?:${roles.join('|')})\\s*\\[\\s*\\w+\\s*\\]\\s*=(?!=)`).exec(b) : null;
      if (grant) add(f, grant.index, 'open-owner', 'high', 'SWC-105', 'Anyone can add an owner', 'It gives out this role with no check on who is calling.', 'Restrict it to an existing owner.');
      const drain = /\.\s*(?:transfer|send|call\s*\.value)\s*\(\s*(?:payable\s*\(\s*)?(?:address\s*\(\s*)?this\s*\)?\s*\.\s*balance/.exec(b);
      const free = /\bmsg\.sender\s*\)?\s*\.\s*(?:transfer|send|call\s*\.value)\s*\(\s*(\w+)\s*\)/.exec(b);
      const mine = /\[\s*(?:msg\.sender|_msgSender\(\))\s*\]/.test(b);
      if (risky && !mine && drain && !/\bmsg\.value\b|==|keccak256|sha3/.test(b)) add(f, drain.index, 'open-withdraw', 'high', 'SWC-105', 'Anyone can withdraw the money', 'It pays out the whole balance with no check on who is calling.', 'Restrict it to the owner.');
      else if (risky && !mine && free && new RegExp(`\\b${free[1]}\\b`).test(f.params) && !/\bmsg\.value\b|keccak256|sha3/.test(b)) add(f, free.index, 'open-withdraw', 'high', 'SWC-105', 'Anyone can withdraw the money', 'The caller picks the amount, and nothing checks what they own.', 'Check the caller\'s balance, or restrict it to the owner.');
      if (risky && /^_?(?:mint|issue)(?:To|Token|Tokens)?$/i.test(f.name) && !f.view && !/msg\.value|transferFrom|merkle|ecrecover|signature|\bproof\b|balanceOf\s*\(\s*(?:address\s*\(\s*)?this|\.balance\b|callback\s*\([\s\S]*require\s*\([^;]*balance/i.test(b + f.params + f.head) && makes(f)) add(f, 0, 'open-mint', 'high', undefined, 'Anyone can create tokens', 'It has no check on who is calling and takes no payment.', 'Restrict it to a minter role.');
      // The caller's own record goes up by a number the caller picks, and nothing is paid for it
      if (risky && !f.view && !/msg\.value|-=|\.sub\s*\(/.test(b) && !words(f.head.replace(/\breturns\s*\([^)]*\)/, '')).some((w) => !/^(?:public|external|virtual|override|nonReentrant|whenNotPaused|payable)$/.test(w))) {
        const calls = b.replace(/\bemit\s+\w+\s*\(/g, ' ').replace(/\b(?:require|assert|revert|if|for|while|return|u?int\d*|address|payable|add|mul|div|min|max)\s*\(/g, ' ');
        const records = c.state.filter((s) => /^mapping\s*\(\s*address\b[^=]*=>\s*uint/.test(s.type) && !/nonce|allow|approv|limit|count|vote/i.test(s.name)).map((s) => escape(s.name));
        const up = records.length && !/\w\s*\(/.test(calls) ? new RegExp(`\\b(${records.join('|')})\\s*\\[\\s*(?:msg\\.sender|_msgSender\\(\\))\\s*\\]\\s*(?:\\+=\\s*([^;]+)|=(?!=)\\s*\\1\\s*\\[\\s*(?:msg\\.sender|_msgSender\\(\\))\\s*\\]\\s*(?:\\+|\\.\\s*add\\b)([^;]+))`).exec(b) : null;
        const chosen = new Set([...f.params.matchAll(/\buint\d*\s+(\w+)/g)].map((m) => m[1]));
        for (const m of b.matchAll(/\buint\d*\s+(\w+)\s*=\s*([^;]+)/g)) if (words(m[2]).some((w) => chosen.has(w))) chosen.add(m[1]);
        if (up && words(up[2] ?? up[3]).some((w) => chosen.has(w))) add(f, up.index, 'open-credit', 'high', undefined, 'Anyone can credit themselves any amount', `The caller picks the amount, and ${f.name || 'the function'} adds it to ${up[1]} without taking any payment for it.`, 'Take the payment in the same function, with msg.value or safeTransferFrom, and credit only what arrived. Otherwise restrict it to the owner.');
      }
      const round = /\(([^()]*)\)\s*=\s*[\w.()[\]]+\s*\.\s*latestRoundData\s*\(\s*\)/.exec(b), plainAnswer = /(?:\bint\d*\s+(\w+)\s*=\s*[^;]*)?\.\s*latestAnswer\s*\(\s*\)/.exec(b);
      if (round || plainAnswer) {
        const at = round ? round[1].split(',').map((p) => words(p).at(-1)) : [], read = (round ?? plainAnswer)!, after = b.slice(read.index + read[0].length);
        const seen = (v?: string) => !!v && new RegExp(`\\b${v}\\b`).test(after);
        const price = round ? at[1] : plainAnswer![1], fresh = seen(at[3]) || (seen(at[0]) && seen(at[4]));
        const above = (round && !price) || (!!price && new RegExp(`\\b${price}\\s*(?:[<>]|==|!=)|(?:[<>]=?)\\s*${price}\\b|\\b(?!u?int\\d*\\b)\\w+\\s*\\([^()]*\\b${price}\\b`).test(after.replace(/\breturn\s*\(/g, 'return ')));
        if (!fresh || !above) add(f, read.index, 'stale-price', 'medium', undefined, !fresh ? 'Price feed answer used without a check of its age' : 'Price feed answer used without a check that it is above zero', [!fresh ? 'When the feed stops updating, the contract goes on with an old price, and people can trade or borrow against it.' : '', !above ? 'A zero or negative answer is not refused either, and a negative one turns into a huge number when it is cast to uint.' : ''].filter(Boolean).join(' '), 'Read all values of latestRoundData(), require the answer to be above zero and updatedAt to be within the feed\'s heartbeat, and on a layer-2 chain check the sequencer feed too.');
      }
      const hash = /(?:==)\s*(?:keccak256|sha3|sha256)\s*\(|(?:keccak256|sha3|sha256)\s*\([^;]*\)\s*==/.exec(b);
      if (hash && risky && f.params.trim() && /msg\.sender\s*\)?\s*\.\s*(?:transfer|send|call)/.test(b)) add(f, hash.index, 'front-running', 'medium', 'SWC-114', 'The answer can be copied', 'The answer is public while the transaction waits, so someone can send it first and take the reward.', 'Commit to a hash first, and reveal the answer later.');
      if (/^approve$/.test(f.name) && f.open && old && mapsOrLists.some((m) => new RegExp(`\\b${m}\\s*\\[\\s*msg\\.sender\\s*\\]\\s*\\[\\s*\\w+\\s*\\]\\s*=(?!=)`).test(b)) && !/==\s*0/.test(b)) add(f, 0, 'approve-race', 'low', 'SWC-114', 'Changing an allowance can be front-run', 'The spender can use the old allowance and the new one.', 'Set it to zero first, or use increaseAllowance.');
      const recover = /\becrecover\s*\(/.exec(b);
      // A function that only looks cannot write down what was used, so the one that acts on its answer has to.
      const acts = f.open && !f.view ? b : '', checks = acts && !recover ? c.kin.find((g) => g.name && (g.view || !g.open) && /\becrecover\s*\(/.test(g.body) && new RegExp(`(?<![\\w.])${escape(g.name)}\\s*\\(`).test(b)) : undefined;
      if (acts && (recover || checks) && !(recover ? /nonce|\bused\w*\s*\[|deadline/i : /nonce|used|deadline|expir|claimed|executed|processed|filled|consumed|\]\s*=\s*true|\bdelete\b/i).test(checks ? reach(f, c.kin) : b)) add(f, recover?.index ?? b.search(new RegExp(`(?<![\\w.])${escape(checks!.name)}\\s*\\(`)), 'replay', 'high', 'SWC-121', 'A signature can be used again', 'Nothing records that this signature was already used.', 'Sign a nonce and the chain id, and store used nonces.');
      if (/\bgetReserves\s*\(|\bslot0\s*\(/.test(b) && /[*/]/.test(b) && !/pair|pool/i.test(c.name) && !/\b(?:observe|observations|consult)\s*\(|twap/i.test(b)) add(f, b.search(/getReserves|slot0/), 'spot-price', 'high', undefined, 'Price taken from a pool at this moment', 'A flash loan can move the pool price inside one transaction.', 'Use a time-weighted price or a price feed.');
      if (f.noVisibility && old && f.name !== 'fallback' && !f.guarded && !/\bmsg\.sender\b/.test(b) && !f.view && write && (write.lastIndex = 0, write.test(b) || /\.\s*(?:send|transfer|call)\b/.test(b))) add(f, 0, 'no-visibility', 'medium', 'SWC-100', 'No visibility stated, so it is public', 'In this compiler version anyone can call it.', 'State public, external, internal or private.');
    }

    // Arithmetic, once for each contract
    if (unchecked && c.kind === 'contract') {
      const safe = /\busing\s+\w*SafeMath\w*/.test(c.lineage);
      for (const f of c.fns) {
        if (safe) { // SafeMath is there, so only a plain multiplication of the caller's own number stands out
          const mine = [...f.params.matchAll(/\buint\w*\s+(\w+)/g)].map((m) => m[1]);
          const m = mine.length && f.open && !f.guarded && !f.view ? new RegExp(`=[^;=]*(?:\\)|\\w)\\s*\\*\\s*(?:${mine.join('|')})\\b|=[^;=]*\\b(?:${mine.join('|')})\\s*\\*(?!\\*)`).exec(f.body) : null;
          if (m && !/\//.test(f.body.slice(m.index, f.body.indexOf(';', m.index)))) add(f, m.index, 'overflow', 'high', 'SWC-101', 'Multiplication can overflow', `It multiplies the caller's number without SafeMath. ${noCheck}.`, 'Use SafeMath here too, or Solidity 0.8 or later.');
          continue;
        }
        const target = names.length ? new RegExp(`\\b(?:${names.join('|')})\\b(?:\\s*\\[[^\\]]*\\])*(?:\\.\\w+)*\\s*(?:(\\+|-|\\*)=|=(?!=)[^;=<>]*[\\w\\])]\\s*(\\+|-|\\*)\\s*[\\w(])`, 'g') : null;
        const plus = /=\s*[^;=<>"]*[\w\])]\s*(\*|\+|-)\s*\w+/g;
        const hits = [...(target ? b4(f.body, target) : []), ...(f.open && f.params.trim() ? b4(f.body, plus) : [])].filter((h) => { // adding one, or adding what was just checked and taken from someone else, cannot wrap in practice
          const rest = f.body.slice(h.at, (f.body + ';').indexOf(';', h.at)).trim(), added = /\+=?\s*([\w.]+)\s*$/.exec(rest)?.[1];
          if (h.op !== '+' || !added) return true;
          return !/^(?:1|msg\.value)$/.test(added) && !new RegExp(`(?:require|if|assert)\\s*\\([^;]*(?:>=|>|<=|<)[\\s\\S]*-=?\\s*${escape(added)}\\b`).test(f.body.slice(0, h.at) + (f.body.slice(h.at).includes(`-= ${added}`) ? f.body.slice(h.at) : ''));
        }).filter((h) =>  !/safe(?:Add|Sub|Mul)/i.test(h.text));
        const bad = hits.find((h) => !(h.op === '-' && /(?:require|if|assert)\s*\([^;]*(?:>=|>|<=|<)/.test(f.body.slice(0, h.at)) && !/-\s*\w+\s*>=\s*0/.test(f.body)));
        if (bad && !f.isConstructor) { const minus = bad.op === '-'; add(f, bad.at, 'overflow', minus ? 'high' : 'medium', 'SWC-101', minus ? 'Subtraction can wrap below zero' : 'Arithmetic can overflow', `${noCheck}, so a number can wrap around to a wrong value.`, 'Use Solidity 0.8 or later, or SafeMath.'); }
      }
    }
  }
  if (!unchecked) for (const c of picked) if (c.kind === 'contract') for (const f of c.fns) if (f.open && !f.view) for (const u of f.body.matchAll(/\bunchecked\s*\{/g)) {
    const o = u.index + u[0].length - 1, inner = f.body.slice(o + 1, closing(f.body, o)), mine = [...f.params.matchAll(/\buint\d*\s+(\w+)/g)].map((m) => m[1]).join('|');
    if (!mine) continue;
    const compared = /(?:require|if|assert)\s*\([^;]*[<>]/.test(f.body.slice(0, o) + inner);
    const minus = compared ? null : new RegExp(`-=?\\s*(?:${mine})\\b`).exec(inner), times = f.guarded ? null : new RegExp(`\\b(?:${mine})\\s*\\*(?!\\*)|[\\w)\\]]\\s*\\*=?\\s*(?:${mine})\\b`).exec(inner);
    const hit = minus ?? times;
    if (hit) add(f, o + 1 + hit.index, 'overflow', 'high', 'SWC-101', minus ? 'Subtraction can wrap below zero' : 'Multiplication can overflow', 'An unchecked block turns off the checks of Solidity 0.8, so the caller\'s number can make the result wrap around to a wrong value.', 'Move it out of the unchecked block, or check the number first.');
  }
  const main = picked.filter((c) => c.kind === 'contract').at(-1);
  if (main && pragmas.length && minor < 8) findings.push({ id: 'old-compiler', title: `Written for Solidity 0.${minor}`, severity: 'low', swc: 'SWC-102', contract: main.name, function: '', line: all.lineOf(Math.max(0, code.indexOf('pragma'))), why: 'Old compilers have known bugs and no overflow checks.', fix: 'Use a current 0.8 release.' });
  findings.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.line - b.line);

  const powers: Power[] = [], gates: Record<string, string[]> = {};
  const RULES: [Power['power'], RegExp, RegExp?][] = [
    ['mint', /^(?:mint\w*|issue\w*|configureMinter|addMinter|increaseSupply)$/i],
    ['freeze', /blacklist|blocklist|denylist|freeze|^ban|^deny|setFrozen|addBot|setBots?/i, /^(?:is|get|un)|^remove/i],
    ['pause', /^(?:pause\w*|setPaused|emergencyStop|disableTrading|enableTrading|setTradingEnabled|openTrading)$/i],
    ['upgrade', /^(?:upgradeTo\w*|setImplementation|deprecate|changeImplementation|_authorizeUpgrade|setLogic|diamondCut)$/i],
    ['seize', /^(?:destroyBlackFunds|wipe\w*|seize\w*|forceTransfer|confiscate|burnFrom(?:Any|Blacklisted)|clawback|wipeFrozen\w*|recoverTokens?From)$/i],
    ['fees', /^(?:set\w*(?:Fee|Fees|Tax|Taxes)\w*|setParams)$/i],
  ];
  const real = picked.filter((c) => c.kind === 'contract'), modifiers = new Map(picked.flatMap((c) => c.modifiers).map((m) => [m.name, m.body]));
  const acting = real.flatMap((c) => c.fns.filter((f) => !f.view && !f.isConstructor && (f.open || f.name === '_authorizeUpgrade')).map((f) => ({ f, c })));
  const fns = acting.filter(({ f }) => f.guarded).map(({ f }) => f), does = new Map(acting.map(({ f, c }) => [f, effects(f, c, real, modifiers)]));
  const named = (f: Fn, yes: RegExp, no?: RegExp) => yes.test(f.name) && !no?.test(f.name) && !(f.name === 'deny' && fns.some((x) => x.name === 'rely'));
  for (const [power, yes, no] of RULES) {
    const hit = fns.filter((f) => named(f, yes, no) || does.get(f)!.has(power));
    if (hit.length) powers.push({ power, functions: [...new Set(hit.map((f) => f.name))] });
    for (const f of hit) gates[f.name] = [...new Set([...(gates[f.name] ?? []), ...callers(f, real.flatMap((c) => c.fns), modifiers)])];
  }
  for (const power of ['mint', 'freeze', 'pause'] as const) {
    const hit = acting.filter(({ f }) => !f.guarded && f.open && does.get(f)!.has(power) && words(f.head.replace(/\breturns\s*\([^)]*\)/, '')).every((w) => /^(?:public|external|virtual|override|nonReentrant)$/.test(w)));
    if (hit.length) powers.push({ power, functions: [...new Set(hit.map(({ f }) => f.name))], anyone: true });
  }
  return { contracts: picked.map((c) => c.name), solidity: v ? `0.${minor}` : undefined, findings, powers, gates };
}

/** The conditions a piece of code insists on: what stands in require(), assert() and if(). */
function* conditions(body: string): Generator<{ kind: string; text: string; then: string }> {
  for (const m of body.matchAll(/\b(require|assert|if)\s*\(/g)) { const o = m.index + m[0].length - 1, end = closing(body, o); yield { kind: m[1], text: body.slice(o + 1, end), then: body.slice(end + 1, end + 60) }; }
}
const SENDER = '(?:msg\\.sender|_msgSender\\(\\))';
/** Whom the check in front of a function lets in: the names the caller is compared with. Empty when that cannot be told. */
function callers(f: Fn, kin: Fn[], modifiers: Map<string, string>): string[] {
  const out = new Set<string>(), seen = new Set<string>(), role = /\b(?:onlyRole|_checkRole|hasRole)\s*\(\s*(\w+)/g;
  const read = (body: string, depth = 0) => {
    for (const m of body.matchAll(new RegExp(`${SENDER}\\s*[!=]=\\s*([\\w.]+(?:\\(\\))?)|([\\w.]+(?:\\(\\))?)\\s*[!=]=\\s*${SENDER}`, 'g'))) { const n = m[1] ?? m[2]; if (!/^(?:address|tx\.origin|0x0*|0)$/.test(n)) out.add(n); }
    for (const { text } of conditions(body)) for (const m of text.matchAll(new RegExp(`([\\w.]+)\\[\\s*${SENDER}\\s*\\](?:\\.\\w+)?\\s*(?:$|,|\\)|&&|\\|\\||==\\s*(?:true|false|1))`, 'g'))) out.add(m[1]);
    for (const m of body.matchAll(role)) if (m[1] !== 'role') out.add(m[1]);
    if (depth < 3) for (const m of body.matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*\(/g)) if (!seen.has(m[1])) { seen.add(m[1]); for (const g of kin) if (g.name === m[1] && g !== f && g.body.length < 400 && knowsCaller(g.body)) read(g.body, depth + 1); }
  };
  read(f.body);
  for (const m of f.head.matchAll(role)) out.add(m[1]);
  for (const w of words(f.head)) { const b = modifiers.get(w); if (b) read(b); else if (/^only_?owner$/i.test(w)) out.add('owner'); }
  return [...out];
}
/** What a function can do to a token's holders, read from what it changes and not from its name. */
function effects(f: Fn, c: Contract, all: Contract[], modifiers: Map<string, string>): Set<Power['power']> {
  const out = new Set<Power['power']>();
  if (/\b(?:re)?initializer\b/.test(f.head) || /^_*(?:init|un|resume|transfer|safeTransfer|burn|approve)/i.test(f.name)) return out;
  const moving = c.kin.concat(all.flatMap((x) => x.fns)).filter((x) => /^(?:transfer|transferFrom|_transfer\w*|_update|_beforeTokenTransfer)$/.test(x.name));
  const text = reach(f, c.kin);
  if (!moving.length && !c.state.some((s) => /supply|^_?balanceOf$/i.test(s.name)) && !/(?<![\w.])_mint\s*\(/.test(text)) return out; // it is no token
  const escaped = (s: State) => escape(s.name);
  const paid = /msg\.value|transferFrom|merkle|ecrecover|signature|\bproof\b|\.balance\b|balanceOf\s*\(\s*(?:address\s*\(\s*)?this/i.test(text + f.params + f.head);
  const books = c.state.filter((s) => /^mapping\s*\(\s*address\b[^=]*=>\s*uint/.test(s.type) && /balance/i.test(s.name)).map(escaped);
  const raises = books.some((b) => {
    const set = [...text.matchAll(new RegExp(`(?<![\\w.])${b}\\s*\\[[^\\]]*\\]\\s*(\\+=|-=|=(?!=))\\s*([^;]*)`, 'g'))].map((m) => ({ op: m[1], to: m[2].trim() }));
    const takes = set.some((s) => s.op === '-=' || /\.sub\s*\(|\s-\s|\w-\w/.test(s.to) || (s.op === '=' && /^0$/.test(s.to))) || new RegExp(`\\bdelete\\s+${b}\\b`).test(text);
    return set.length > 0 && !takes;
  });
  if (!paid && (/(?<![\w.])_+\w*[mM]int(?!Fee)\w*\s*\(/.test(text) || /(?<![\w.])_?\w*[sS]upply\s*(?:\+=|=(?!=)[^;]*(?:\+|\.add\s*\())/.test(text) || raises)) out.add('mint');
  const checks = [...conditions(moving.map((x) => x.body + words(x.head).map((w) => modifiers.get(w) ?? '').join('\n')).join('\n'))];
  const refuses = (then: string) => /^\s*\{?\s*(?:revert|throw)\b/.test(then);
  for (const s of c.state) {
    const n = escaped(s), at = `(?<![\\w.])${n}`;
    if (/^mapping\s*\(\s*address\b[^=]*=>\s*bool/.test(s.type)) {
      const barred = checks.some((k) => (k.kind === 'if' ? refuses(k.then) && new RegExp(`(?<!!\\s*)${at}\\s*\\[`).test(k.text) : new RegExp(`!\\s*${at}\\s*\\[|${at}\\s*\\[[^\\]]*\\]\\s*==\\s*false`).test(k.text)));
      if (barred && [...text.matchAll(new RegExp(`${at}\\s*\\[[^\\]]*\\]\\s*=(?!=)\\s*([^;]*)`, 'g'))].some((m) => m[1].trim() !== 'false')) out.add('freeze');
    } else if (s.type === 'bool') {
      const stops = checks.flatMap((k) => { const m = new RegExp(`(!\\s*)?${at}\\b(?!\\s*[[(])`).exec(k.text); return m && (k.kind !== 'if' || refuses(k.then)) ? [(k.kind === 'if') !== !!m[1] ? 'true' : 'false'] : []; }); // the value that stops transfers
      const sets = [...text.matchAll(new RegExp(`${at}\\s*=(?!=)\\s*([^;]*)`, 'g'))].map((m) => m[1].trim());
      if (stops.length && sets.some((v) => !/^(?:true|false)$/.test(v) || stops.includes(v)) && !/swap|lock|entered/i.test(s.name)) out.add('pause');
    }
  }
  return out;
}

/** Every place a pattern matches, with its operator. */
const b4 = (body: string, re: RegExp): { at: number; text: string; op: string }[] => [...body.matchAll(re)].map((m) => ({ at: m.index, text: m[0], op: m[1] ?? m[2] }));
