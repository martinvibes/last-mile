import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/kit/solidity.ts';
import { createApp } from '../src/app.ts';
import { audit } from '../src/services/audit.ts';
import { BadInput } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const wrap = (body: string, pragma = '^0.8.20') => `pragma solidity ${pragma};\ncontract T {\naddress owner; mapping(address => uint) balances; bool locked; uint total;\nmodifier onlyOwner() { require(msg.sender == owner); _; }\n${body}\n}`;
const ids = (body: string, pragma?: string) => check(wrap(body, pragma)).findings.map((f) => f.id);
const has = (id: string, body: string, pragma?: string) => assert.ok(ids(body, pragma).includes(id), `${id} missing in: ${body} (found ${ids(body, pragma)})`);
const not = (id: string, body: string, pragma?: string) => assert.ok(!ids(body, pragma).includes(id), `${id} wrongly reported in: ${body}`);

test('reentrancy: money sent before the balance is reduced, in old and new syntax', () => {
  const bad = 'function withdraw(uint a) public { require(balances[msg.sender] >= a); (bool ok,) = msg.sender.call{value: a}(""); require(ok); balances[msg.sender] -= a; }';
  has('reentrancy', bad);
  has('reentrancy', 'function withdraw(uint a) public { if (balances[msg.sender] >= a) { msg.sender.call.value(a)(); balances[msg.sender] -= a; } }', '^0.4.19');
  has('reentrancy', 'function f() public { T storage t = t; } struct Acc { uint b; } mapping(address=>Acc) accs; function w(uint a) public { Acc storage x = accs[msg.sender]; msg.sender.call{value: a}(""); x.b -= a; }');
  not('reentrancy', 'function withdraw(uint a) public { require(balances[msg.sender] >= a); balances[msg.sender] -= a; (bool ok,) = msg.sender.call{value: a}(""); require(ok); }');
  not('reentrancy', bad.replace('public {', 'public nonReentrant {'));
  const f = check(wrap(bad)).findings.find((x) => x.id === 'reentrancy')!;
  assert.deepEqual([f.swc, f.function, f.line, f.severity], ['SWC-107', 'withdraw', 5, 'high']);
  assert.ok(f.why && f.fix);
});

test('unchecked call results', () => {
  has('unchecked-call', 'function f(address payable a) public { a.send(1); }');
  has('unchecked-call', 'function f(address a) public { if (total > 0) a.call(""); }');
  has('unchecked-call', 'function f(address a) public { (bool ok, ) = a.call{value: 1}(""); total = 1; }');
  not('unchecked-call', 'function f(address a) public { (bool ok, ) = a.call{value: 1}(""); require(ok); }');
  not('unchecked-call', 'function f(address payable a) public { require(a.send(1)); }');
  not('unchecked-call', 'function f(address payable a) public { if (!a.send(1)) revert(); }');
});

test('tx.origin used as a password', () => {
  has('tx-origin', 'function f() public { require(tx.origin == owner); }');
  not('tx-origin', 'function f() public { require(msg.sender == tx.origin); }');
});

test('overflow only matters before 0.8 and without SafeMath', () => {
  const f = 'function add(uint a) public { total += a; }';
  has('overflow', f, '^0.4.19');
  not('overflow', f, '^0.8.0');
  assert.ok(!check(wrap(`using SafeMath for uint; ${f.replace('total += a', 'total = total.add(a)')}`, '^0.6.0')).findings.some((x) => x.id === 'overflow'));
});

test('anyone can destroy, take over, drain or mint', () => {
  has('open-selfdestruct', 'function kill() public { selfdestruct(payable(msg.sender)); }');
  not('open-selfdestruct', 'function kill() public onlyOwner { selfdestruct(payable(msg.sender)); }');
  has('open-owner', 'function setOwner(address a) public { owner = a; }');
  not('open-owner', 'function setOwner(address a) public onlyOwner { owner = a; }');
  not('open-owner', 'function setOwner(address a) external { if (msg.sender != owner) revert(); owner = a; }');
  not('open-owner', 'constructor() { owner = msg.sender; }');
  has('open-withdraw', 'function out() public { payable(msg.sender).transfer(address(this).balance); }');
  not('open-withdraw', 'function out() public onlyOwner { payable(msg.sender).transfer(address(this).balance); }');
  has('open-mint', 'function mint(address to, uint a) public { balances[to] += a; total += a; }');
  not('open-mint', 'function mint(address to, uint a) public onlyOwner { balances[to] += a; }');
  has('open-owner', 'function initialize(address a) public { owner = a; }');
  not('open-owner', 'function initialize(address a) public initializer { owner = a; }');
});

test('a constructor with a wrong name lets anyone become the owner', () => {
  has('open-owner', 'function Tt() public { owner = msg.sender; }', '^0.4.19');
  not('open-owner', 'function T() public { owner = msg.sender; }', '^0.4.19');
});

test('delegatecall to an address the caller picks', () => {
  has('open-delegatecall', 'function f(address a, bytes memory d) public { (bool ok,) = a.delegatecall(d); require(ok); }');
  not('open-delegatecall', 'function f(address a, bytes memory d) public onlyOwner { (bool ok,) = a.delegatecall(d); require(ok); }');
});

test('block values used as luck, and time used in a decision', () => {
  has('weak-random', 'function play() public { uint r = uint(keccak256(abi.encodePacked(block.timestamp, block.prevrandao))) % 10; total = r; }');
  has('time', 'function f() public { require(block.timestamp > total); }');
  not('weak-random', 'function f() public { require(block.timestamp > total); }');
});

test('loops that can lock the contract', () => {
  has('loop-payment', 'address payable[] list; function pay() public { for (uint i = 0; i < list.length; i++) { list[i].transfer(1); } }');
  not('loop-payment', 'function pay(address payable a) public { a.transfer(1); }');
});

test('comments and text are not code, and line numbers stay right', () => {
  const r = check(`pragma solidity 0.8.20;\n// selfdestruct(msg.sender);\n/* tx.origin == owner\n */ contract T { string s = "tx.origin == owner";\n address owner;\n function f() public {\n  require(tx.origin == owner);\n } }`);
  assert.deepEqual(r.findings.filter((f) => f.id === 'tx-origin').map((f) => f.line), [7]);
  assert.ok(!r.findings.some((f) => f.id === 'open-selfdestruct'));
});

test('admin powers are listed with their functions', () => {
  const r = check(wrap('bool paused; mapping(address=>bool) blacklist; function mint(address to, uint a) public onlyOwner { balances[to] += a; } function pause() external onlyOwner { paused = true; } function addToBlacklist(address a) external onlyOwner { blacklist[a] = true; } function transfer(address to, uint a) public { balances[to] += a; }'));
  assert.deepEqual(r.powers.map((p) => [p.power, p.functions]), [['mint', ['mint']], ['freeze', ['addToBlacklist']], ['pause', ['pause']]]);
});

test('faults researchers labelled that the first rules missed', () => {
  has('reentrancy', 'function f(uint a) public { if (balances[msg.sender] >= a) { if (msg.sender.call.value(a)()) { balances[msg.sender] -= a; } } }', '^0.4.19');
  has('reentrancy', 'function f(uint a) public { require(token.transfer(msg.sender, a)); balances[msg.sender] -= a; } Token token;');
  not('reentrancy', 'function f(uint a) public { balances[msg.sender] -= a; require(token.transfer(msg.sender, a)); } Token token;');
  has('open-owner', 'mapping(address => address) owners; function newOwner(address a) external { owners[a] = msg.sender; }');
  not('open-owner', 'mapping(address => address) owners; function newOwner(address a) external onlyOwner { owners[a] = msg.sender; }');
  has('overflow', 'using SafeMath for uint; function f(address[] r, uint v) public { uint amount = uint(r.length) * v; balances[msg.sender] = balances[msg.sender].sub(amount); }', '^0.4.19');
  not('overflow', 'using SafeMath for uint; function f(uint v) public { balances[msg.sender] = balances[msg.sender].sub(v); }', '^0.4.19');
  has('overflow', 'function f(address[] r, uint v) public { uint amount = uint(r.length) * v; require(balances[msg.sender] >= amount); }', '^0.4.19');
  has('loop-growth', 'address[] list; function f() public { for (uint i = 0; i < 350; i++) { list.push(msg.sender); } }');
  not('loop-growth', 'address[] list; function f() public { for (uint i = 0; i < 3; i++) { list.push(msg.sender); } }');
});

test('normal code in well-known contracts raises no alarm', () => {
  not('weak-random', 'function f() public { uint32 t = uint32(block.timestamp % 2**32); total = t; }');
  not('open-mint', 'function mint(address to) external returns (uint n) { n = token.balanceOf(address(this)) - total; balances[to] += n; } Token token;');
  has('open-mint', 'function mint(address to, uint n) external { balances[to] += n; }');
  not('time', 'function permit(uint deadline) public { require(block.timestamp <= deadline); }');
  not('unchecked-token', 'function f(address a) public { assert(Token(a).transfer(a, 1)); }');
  not('unchecked-token', 'function f(address a) public { super.transfer(a, 1); }');
  not('overflow', 'function f() public { total = total + 1; }', '^0.4.19');
  not('overflow', 'function f() public payable { balances[msg.sender] += msg.value; }', '^0.4.19');
  not('overflow', 'function f(address to, uint n) public { require(balances[msg.sender] >= n); balances[msg.sender] -= n; balances[to] += n; }', '^0.4.19');
  has('overflow', 'function f(address to, uint n) public { balances[to] += n; }', '^0.4.19');
  not('open-delegatecall', 'function initialize(address logic, bytes memory data) public { require(_implementation() == address(0)); (bool ok, ) = logic.delegatecall(data); require(ok); }');
  not('no-visibility', 'function transfer(address to, uint n) returns (bool) { balances[msg.sender] -= n; }', '^0.4.16');
  has('no-visibility', 'function pay(address to) { balances[to] = 0; to.transfer(1); }', '^0.4.16');
});

test('code sent in the request is checked, and the answer says it is not a full audit', async () => {
  const r = await audit.run({ source: wrap('function withdraw(uint a) public { msg.sender.call{value: a}(""); balances[msg.sender] -= a; }') });
  assert.match(r.answer, /reentrancy/i);
  assert.match(r.answer, /SWC-107/);
  assert.match(r.answer, /withdraw/);
  assert.match(r.answer, /automated/i);
  assert.equal(r.fields.highest_severity, 'high');
  const clean = await audit.run({ source: wrap('function get() public view returns (uint) { return total; }') });
  assert.match(clean.answer, /no known fault/i);
  assert.match(clean.answer, /does not mean|not proof/i);
});

const A = `0x${'ab'.repeat(20)}`, OWNER = `0x${'cd'.repeat(20)}`;
const node = (code: string) => rpcStub({ eth_getCode: (p) => (p[0] === A ? code : '0x'), eth_call: () => `0x${OWNER.slice(2).padStart(64, '0')}`, eth_getStorageAt: () => `0x${'0'.repeat(64)}`, eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) });

test('a deployed contract is read from Sourcify, with who holds each power', async (t) => {
  stubFetch(t, { 'sourcify.dev': { match: 'match', compilation: { name: 'T', compilerVersion: '0.8.20' }, proxyResolution: { isProxy: false, implementations: [] }, abi: [{ type: 'function', name: 'owner', inputs: [], outputs: [{ type: 'address' }], stateMutability: 'view' }], sources: { 'T.sol': { content: wrap('function mint(address to, uint a) public onlyOwner { balances[to] += a; }') } } }, http: node('0x6001') });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.equal(r.fields.verified_source, true);
  assert.deepEqual(r.fields.powers, [{ power: 'mint', functions: ['mint'] }]);
  assert.deepEqual(r.fields.controlled_by, [{ role: 'owner', address: OWNER, kind: 'ordinary wallet' }]);
  assert.match(r.answer, /can create new tokens/i);
});

test('an unpublished contract and an empty address are not called safe', async (t) => {
  stubFetch(t, { 'sourcify.dev': 404, http: node('0x6001') });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.equal(r.fields.verified_source, false);
  assert.match(r.answer, /not published|no published source/i);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'sourcify.dev': 404, http: node('0x') });
  assert.match((await audit.run({ contract: A, chain: 'ethereum' })).answer, /no contract/i);
});

test('a Solana token shows who can mint and freeze', async (t) => {
  const mint = { value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { decimals: 6, supply: '1', mintAuthority: 'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG', freezeAuthority: null } } } }, context: { slot: 5 } };
  stubFetch(t, { http: rpcStub({ getAccountInfo: () => mint, getBlockTime: () => 1798329600 }) });
  const r = await audit.run({ contract: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', chain: 'solana' });
  assert.equal(r.fields.mint_authority, 'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG');
  assert.match(r.answer, /can create new tokens/i);
  assert.match(r.answer, /nobody can freeze/i);
});

test('a Solana token shows what kind of account holds each power, and whether the token program can change', async (t) => {
  const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', DATA = '3gvYRKWyXRR9xKWe1ZjPhLY5ZJRN7KDB4rFZFGoJfFk2';
  const [MINTER, FREEZER] = ['BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG', '7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar'];
  const header = (authority: number[]) => [Buffer.from([3, 0, 0, 0, ...Array(8).fill(1), ...authority]).toString('base64'), 'base64'];
  const accounts = (authority: number[]): Record<string, object> => ({
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { owner: TOKEN, data: { parsed: { type: 'mint', info: { decimals: 6, supply: '1', mintAuthority: MINTER, freezeAuthority: FREEZER } } } },
    [MINTER]: { owner: TOKEN, data: { parsed: { type: 'multisig', info: { numRequiredSigners: 2, numValidSigners: 4 } } } },
    [FREEZER]: { owner: '11111111111111111111111111111111', data: ['', 'base64'] },
    [TOKEN]: { owner: 'BPFLoaderUpgradeab1e11111111111111111111111', executable: true, data: { parsed: { type: 'program', info: { programData: DATA } } } },
    [DATA]: { owner: 'BPFLoaderUpgradeab1e11111111111111111111111', data: header(authority) },
  });
  const ask = async (authority: number[]) => { t.mock.restoreAll(); forgetAll(); const all = accounts(authority); stubFetch(t, { http: rpcStub({ getAccountInfo: ([a]) => ({ value: all[a] ?? null, context: { slot: 5 } }), getBlockTime: () => 1798329600 }) }); return audit.run({ contract: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', chain: 'solana' }); };
  const r = await ask([0]);
  assert.deepEqual(r.fields.controlled_by, [{ role: 'mint authority', address: MINTER, kind: 'multisig, 2 of 4 signers' }, { role: 'freeze authority', address: FREEZER, kind: 'ordinary wallet' }]);
  assert.match(r.answer, /mint authority BJE5\w+ \(a multisig, 2 of 4 signers\) can create new tokens/);
  assert.match(r.answer, /freeze authority 7dGb\w+ \(an ordinary wallet\) can freeze/);
  assert.match(r.answer, /nobody can change that program/);
  assert.equal(r.checks!.token_program_can_change, false);
  const open = await ask([1, ...Array(32).fill(7)]);
  assert.equal(open.checks!.token_program_can_change, true);
  assert.match(open.answer, /that program can still be changed by its upgrade authority US517G5965aydkZ46HS38QLi7UQiSojurfbQfKCELFx/);
});

test('a function sent on its own is checked, and code in another language is not guessed at', async () => {
  const r = await audit.run({ source: 'function withdraw() public {\n  uint a = balances[msg.sender];\n  (bool ok,) = msg.sender.call{value: a}("");\n  require(ok);\n  balances[msg.sender] = 0;\n}' });
  assert.match(r.answer, /SWC-107/);
  assert.equal((r.fields.findings as any[])[0].line, 3);
  const rust = await audit.run({ source: 'use anchor_lang::prelude::*;\n#[program]\npub mod vault { pub fn take(ctx: Context<Take>) -> Result<()> { Ok(()) } }' });
  assert.match(rust.answer, /Solidity only/i);
  assert.equal(rust.fields.highest_severity, undefined);
});

test('a proxy is followed to the code behind it, and a multisig owner is named as one', async (t) => {
  const IMPL = `0x${'12'.repeat(20)}`, SAFE = `0x${'34'.repeat(20)}`, pad = (a: string) => `0x${a.slice(2).padStart(64, '0')}`;
  const one = (name: string, body: string, implementations: string[] = []) => ({ match: 'match', compilation: { name, compilerVersion: '0.8.20' }, proxyResolution: { isProxy: !!implementations.length, implementations: implementations.map((address) => ({ address })) }, abi: name === 'Coin' ? [{ type: 'function', name: 'pauser', inputs: [], outputs: [{ type: 'address' }], stateMutability: 'view' }] : [], sources: { [`src/${name}.sol`]: { content: body } } });
  stubFetch(t, {
    [IMPL]: one('Coin', 'contract Coin { address pauser; modifier onlyPauser() { require(msg.sender == pauser); _; } function pause() external onlyPauser {} }'),
    'sourcify.dev': one('Proxy', 'contract Proxy { }', [IMPL]),
    http: rpcStub({ eth_getCode: () => '0x6001', eth_call: (p) => (p[0].to === SAFE ? (p[0].data === '0xe75235b8' ? pad('0x3') : `0x${'20'.padStart(64, '0')}${'5'.padStart(64, '0')}${'0'.repeat(320)}`) : pad(SAFE)), eth_getStorageAt: (p) => (p[1].startsWith('0xb531') ? pad(SAFE) : pad('0x0')), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }),
  });
  const r = await audit.run({ contract: `${A} on Base` });
  assert.equal(r.fields.implementation, IMPL);
  assert.deepEqual((r.fields.powers as any[]).map((p) => p.power), ['pause', 'upgrade']);
  assert.deepEqual(r.fields.controlled_by, [{ role: 'proxy admin', address: SAFE, kind: 'multisig, 3 of 5 signers' }, { role: 'pauser', address: SAFE, kind: 'multisig, 3 of 5 signers' }]);
  assert.match(r.answer, /can be replaced/i);
});

test('a source site that is down is not reported as "not published"', async (t) => {
  stubFetch(t, { 'sourcify.dev': 500, http: node(`0x63${'40c10f19'}14`) });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.equal(r.fields.verified_source, undefined);
  assert.match(r.answer, /could not be read/i);
  assert.deepEqual(r.fields.powers, [{ power: 'mint', functions: ['mint(address,uint256)'] }]);
});

test('Token-2022 powers over holders are named', async (t) => {
  const mint = { value: { owner: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', data: { parsed: { type: 'mint', info: { decimals: 6, supply: '1', mintAuthority: null, freezeAuthority: null, extensions: [{ extension: 'permanentDelegate', state: { delegate: 'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG' } }] } } } }, context: { slot: 5 } };
  stubFetch(t, { http: rpcStub({ getAccountInfo: () => mint, getBlockTime: () => 1798329600 }) });
  const r = await audit.run({ contract: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' });
  assert.match(r.answer, /take tokens out of any wallet/i);
});

const padded = (a: string) => `0x${a.slice(2).padStart(64, '0')}`;
const src = (name: string, body: string, over: object = {}) => ({ match: 'match', compilation: { name, compilerVersion: '0.8.20' }, proxyResolution: { isProxy: false, implementations: [] }, abi: [], sources: { [`src/${name}.sol`]: { content: body } }, ...over });

test('powers nobody holds any more are not reported as live', async (t) => {
  stubFetch(t, { 'sourcify.dev': src('T', wrap('function blacklist(address a) public onlyOwner { balances[a] = 0; }'), { abi: [{ type: 'function', name: 'owner', inputs: [], outputs: [{ type: 'address' }] }] }), http: rpcStub({ eth_getCode: () => '0x6001', eth_call: () => padded('0x0'), eth_getStorageAt: () => padded('0x0'), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.match(r.answer, /given up/i);
  assert.doesNotMatch(r.answer, /people in control can/i);
});

test('an older proxy still shows its admin, read from its own slot', async (t) => {
  const IMPL = `0x${'12'.repeat(20)}`;
  stubFetch(t, { [IMPL]: src('Coin', 'contract Coin { }'), 'sourcify.dev': src('P', 'contract P { }', { proxyResolution: { isProxy: true, implementations: [{ address: IMPL }] } }), http: rpcStub({ eth_getCode: (p) => (p[0] === OWNER ? '0x' : '0x6001'), eth_call: () => { throw new Error('execution reverted'); }, eth_getStorageAt: (p) => (p[1].startsWith('0x10d6a54a') ? padded(OWNER) : padded('0x0')), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.deepEqual(r.fields.controlled_by, [{ role: 'proxy admin', address: OWNER, kind: 'ordinary wallet' }]);
  assert.match(r.answer, /can be replaced/i);
});

test('a contract made of several parts has every part checked', async (t) => {
  const [X, Y] = ['12', '34'].map((h) => `0x${h.repeat(20)}`);
  stubFetch(t, { [X]: src('MintPart', wrap('function mint(address to, uint a) public onlyOwner { balances[to] += a; }').replace('contract T', 'contract MintPart')), [Y]: src('PausePart', wrap('function pause() public onlyOwner { locked = true; }').replace('contract T', 'contract PausePart')), 'sourcify.dev': src('Diamond', 'contract Diamond { }', { proxyResolution: { isProxy: true, implementations: [{ address: X }, { address: Y }] } }), http: node('0x6001') });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.deepEqual((r.fields.powers as any[]).map((p) => p.power), ['mint', 'pause']);
  assert.equal(r.fields.parts_checked, '2 of 2');
  assert.match(r.answer, /2 parts/i);
});

test('a contract that lists its own parts is believed over its display slot', async (t) => {
  const [X, Y, Z] = ['12', '34', '56'].map((h) => `0x${h.repeat(20)}`);
  const listed = `0x${'20'.padStart(64, '0')}${'2'.padStart(64, '0')}${padded(X).slice(2)}${padded(Y).slice(2)}`;
  stubFetch(t, { [X]: src('PartX', 'contract PartX { }'), [Y]: src('PartY', 'contract PartY { }'), [Z]: src('Shown', 'contract Shown { }'), 'sourcify.dev': src('D', 'contract D { }'), http: rpcStub({ eth_getCode: () => '0x6001', eth_call: (p) => (p[0].data === '0x52ef6b2c' ? listed : padded('0x0')), eth_getStorageAt: (p) => (p[1].startsWith('0x3608') ? padded(Z) : padded('0x0')), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.deepEqual(r.fields.implementations, [X, Y]);
});

test('line numbers match the code as it was sent, blank lines at the top included', async () => {
  const source = `\n\n\n${wrap('function f() public { selfdestruct(payable(msg.sender)); }')}`;
  const res = await createApp([audit])(new Request('http://x/v1/contract-audit', { method: 'POST', body: JSON.stringify({ source }) }));
  assert.equal(((await res.json()) as any).findings.find((f: any) => f.id === 'open-selfdestruct').line, 8);
});

test('a check that anyone can pass once is not an owner check', () => {
  const map = 'mapping(address => bool) claimed; mapping(address => bool) admins; ';
  const pay = '(bool ok,) = msg.sender.call{value: 1 ether}(""); require(ok);';
  for (const once of ['require(!claimed[msg.sender], "claimed");', 'if (claimed[msg.sender]) revert();', 'if (claimed[msg.sender]) { revert(); }', 'if (claimed[msg.sender] == true) revert();', 'require(claimed[msg.sender] == false);', 'require(msg.sender == tx.origin);', 'require(tx.origin == msg.sender, "no contracts");', 'require(msg.sender != address(0));']) has('reentrancy', `${map}function claim() external { ${once} ${pay} claimed[msg.sender] = true; }`);
  for (const real of ['require(admins[msg.sender]);', 'if (!admins[msg.sender]) revert();', 'if (!admins[msg.sender]) { revert(); }', 'if (admins[msg.sender] == false) revert();', 'require(admins[msg.sender] == true);', 'require(msg.sender == owner);', 'if (msg.sender != owner) revert();', 'if (owner != msg.sender) { revert(); }']) not('open-mint', `${map}function mint(address to, uint a) public { ${real} balances[to] += a; }`);
  has('open-mint', 'function mint(address to, uint a) public { require(msg.sender != address(0)); balances[to] += a; }');
});

test("taking back an admin's rights is not freezing an account", () => {
  const maker = 'mapping(address => uint) wards; modifier auth { require(wards[msg.sender] == 1); _; } function deny(address u) external auth { wards[u] = 0; }';
  const powers = (body: string) => check(wrap(body)).powers.map((p) => p.power);
  assert.deepEqual(powers(`${maker} function rely(address u) external auth { wards[u] = 1; }`), []);
  assert.deepEqual(powers('mapping(address => bool) denied; function deny(address u) external onlyOwner { denied[u] = true; }'), ['freeze']);
});

test('a pool that locks itself and takes payment through a callback raises no alarm', () => {
  const pool = 'struct Slot { bool unlocked; } Slot slot0; function balance0() private view returns (uint) { return total; } ';
  not('reentrancy', `${pool}function swap(address to, uint a) external { require(slot0.unlocked, "LOK"); slot0.unlocked = false; IERC20(to).transfer(to, a); ICallback(msg.sender).swapCallback(a); slot0.unlocked = true; }`);
  has('reentrancy', `${pool}function swap(address to, uint a) external { ICallback(msg.sender).swapCallback(a); total = a; }`);
  not('open-mint', `${pool}function mint(address to, uint a) external { uint before = balance0(); balances[to] += a; IMintCallback(msg.sender).mintCallback(a); require(before + a <= balance0(), "M0"); }`);
  has('open-mint', `${pool}function mint(address to, uint a) external { balances[to] += a; IMintCallback(msg.sender).mintCallback(a); }`);
  assert.ok(!check('pragma solidity =0.7.6; contract P { using LowGasSafeMath for uint256; uint total; mapping(address => uint) balances; function burn(uint a) external { balances[msg.sender] = total - a; } }').findings.some((f) => f.id === 'overflow'));
});

test('plain Python is not called Vyper', async () => {
  const python = await audit.run({ source: 'def add(a, b):\n    return a + b' }), vyper = await audit.run({ source: '# @version 0.3.10\n@external\ndef add(a: uint256, b: uint256) -> uint256:\n    return a + b' });
  assert.equal(python.fields.language, undefined);
  assert.match(python.answer, /^This is not Solidity code\b/);
  assert.equal(vyper.fields.language, 'Vyper');
});

const token = (fn: string, more = '') => `pragma solidity ^0.8.20; contract Coin { mapping(address=>uint256) public balanceOf; mapping(address=>bool) bots; mapping(address=>bool) public isMinter; uint256 public totalSupply; bool live; address public owner; constructor(){owner=msg.sender;} modifier onlyOwner(){require(msg.sender==owner);_;} modifier onlyMinter(){require(isMinter[msg.sender]);_;} function _mint(address to,uint256 a) internal { totalSupply+=a; balanceOf[to]+=a; } ${more} ${fn} }`;
const nobody = (body: string) => ({ 'sourcify.dev': src('Coin', body, { abi: [{ type: 'function', name: 'owner', inputs: [], outputs: [{ type: 'address' }] }] }), http: rpcStub({ eth_getCode: () => '0x6001', eth_call: () => padded('0x0'), eth_getStorageAt: () => padded('0x0'), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });

test('an owner who left does not end a power that others hold', async (t) => {
  stubFetch(t, nobody(token('function mint(address to,uint256 a) external onlyMinter { _mint(to,a); }')));
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.doesNotMatch(r.answer, /no owner is left to use/);
  assert.match(r.answer, /owner role was given up, but mint checks the caller against isMinter/);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, nobody(token('function mint(address to,uint256 a) external { require(msg.sender == owner || isMinter[msg.sender]); _mint(to,a); }')));
  assert.match((await audit.run({ contract: A, chain: 'ethereum' })).answer, /but mint checks the caller against isMinter/);
  t.mock.restoreAll(); forgetAll();
  // Only the owner could use it, through a helper as in OpenZeppelin's Ownable.
  stubFetch(t, nobody(token('function mint(address to,uint256 a) external onlyOwner { _mint(to,a); }').replace('{require(msg.sender==owner);_;}', '{ _checkOwner(); _; } function _checkOwner() internal view { require(owner == msg.sender); }')));
  assert.match((await audit.run({ contract: A, chain: 'ethereum' })).answer, /no owner is left to use/);
});

test('without published source, a given-up owner role is not said to end the powers', async (t) => {
  stubFetch(t, { ...nobody(''), 'sourcify.dev': 404, http: rpcStub({ eth_getCode: () => `0x63${'40c10f19'}14`, eth_call: () => padded('0x0'), eth_getStorageAt: () => padded('0x0'), eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });
  const r = await audit.run({ contract: A, chain: 'ethereum' });
  assert.doesNotMatch(r.answer, /no owner is left to use/);
  assert.match(r.answer, /owner role was given up.*not known/);
});

test('powers are found by what a function does, not only by its name', async () => {
  const powers = (fn: string, more = '') => check(token(fn, more)).powers.map((p) => `${p.power}: ${p.functions.join()}`);
  const move = 'function transfer(address to,uint256 a) external returns(bool){ require(CHECK); balanceOf[msg.sender]-=a; balanceOf[to]+=a; return true; }';
  assert.deepEqual(powers('function airdrop(address to,uint256 a) external onlyOwner { _mint(to,a); }'), ['mint: airdrop']);
  assert.deepEqual(powers('function setBalance(address to,uint256 a) external onlyOwner { balanceOf[to]=a; }'), ['mint: setBalance']);
  assert.deepEqual(powers('function setStatus(address a,bool b) external onlyOwner { bots[a]=b; }', move.replace('CHECK', '!bots[msg.sender]')), ['freeze: setStatus']);
  assert.deepEqual(powers('function setLive(bool b) external onlyOwner { live=b; }', move.replace('CHECK', 'live||msg.sender==owner')), ['pause: setLive']);
  assert.deepEqual(powers('function sweep(address to) external onlyOwner { balanceOf[to]+=balanceOf[msg.sender]; balanceOf[msg.sender]=0; }'), []);
  assert.deepEqual(powers('function setMinter(address a,bool b) external onlyOwner { isMinter[a]=b; }', move.replace('CHECK', 'to!=address(0)')), []);
});

test('asked who can mint a coin that has no such function and no owner, the answer says so', async (t) => {
  stubFetch(t, nobody(token('function setBot(address a) external onlyOwner { bots[a]=true; }').replace(/function _mint.*? } /, '')));
  const r = await audit.run({ question: 'Can the team mint more of this?', contract: '0x1111111111111111111111111111111111111111', chain: 'ethereum' });
  assert.equal(r.fields.ownership, 'given up');
  assert.match(r.answer, /No function was found that can create new tokens/);
});

test('asked who can mint, a function open to anyone is named', async () => {
  const ask = async (question: string, fn: string) => (await audit.run({ question, source: token(fn) })).answer;
  const open = await ask('Can anyone mint new tokens?', 'function mint(address to,uint256 a) external { _mint(to,a); }');
  assert.doesNotMatch(open, /No function was found/);
  assert.match(open, /^Yes: anyone can call mint, which can create new tokens\./);
  assert.match(await ask('Can the owner mint new tokens?', 'function airdrop(address to,uint256 a) external onlyOwner { _mint(to,a); }'), /^Yes: its controllers can create new tokens \(airdrop\)\./);
  const bare = 'contract T { address owner; mapping(address=>uint) balanceOf; modifier onlyOwner(){ require(msg.sender==owner); _; } function airdrop(address to,uint a) external onlyOwner { _mint(to,a); } function _mint(address to,uint a) internal { balanceOf[to]+=a; } }';
  assert.match((await audit.run({ question: 'Can the owner mint new tokens?', source: bare })).answer, /^Yes: its controllers can create new tokens \(airdrop\)\./);
  assert.match(await ask('Can the owner mint new tokens?', 'function hello() external onlyOwner { live = true; }'), /No function was found that can create new tokens/);
});
