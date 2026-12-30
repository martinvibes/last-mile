import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/kit/solidity.ts';
import { split } from '../src/kit/audit-question.ts';
import { audit } from '../src/services/audit.ts';
import { forgetAll } from '../src/kit/fetch.ts';

beforeEach(() => forgetAll());
const found = (code: string, version?: string) => check(code, version ? { version } : undefined).findings;
const ids = (code: string, version?: string) => found(code, version).map((f) => f.id);

test('the compiler version named in the words around the code is used', async () => {
  const code = 'function add(uint a) public { points += a; }';
  const now = await audit.run({ question: `We compile with Solidity 0.8.24. Any overflow here? ${code}` });
  assert.doesNotMatch(JSON.stringify(now.fields.findings), /overflow/i);
  const then = await audit.run({ question: `This was built with solc 0.6.12: ${code}` });
  assert.match(JSON.stringify(then.fields.findings), /Solidity 0\.6 does not check/);
});

test('with no version stated, syntax of the current compiler counts, and no version is made up', async () => {
  assert.ok(!ids('contract P { mapping(address => uint) points; function add(uint a) external { points[msg.sender] += a; (bool ok,) = msg.sender.call{value: 1}(""); require(ok); } }').includes('overflow'));
  const r = await audit.run({ question: 'function add(uint a) public { points += a; }' });
  assert.doesNotMatch(r.answer, /Solidity 0\.4/);
  assert.match(JSON.stringify(r.fields.findings), /before 0\.8/);
});

test('unchecked blocks can wrap in current Solidity too', () => {
  const pay = (body: string) => `pragma solidity ^0.8.20; contract P { mapping(address => uint) held; function f(uint a, uint n) external { ${body} } }`;
  assert.ok(ids(pay('unchecked { held[msg.sender] -= a; }')).includes('overflow'));
  assert.ok(ids(pay('unchecked { held[msg.sender] = a * n; }')).includes('overflow'));
  assert.ok(!ids(pay('require(held[msg.sender] >= a); unchecked { held[msg.sender] -= a; }')).includes('overflow'));
  assert.ok(!ids(pay('held[msg.sender] -= a;')).includes('overflow'));
});

test('a role that is bought with Ether is not called a misnamed constructor', () => {
  const hill = 'pragma solidity ^0.4.24; contract Hill { address owner; uint top; function Climb() public payable { if (msg.value > top) { owner = msg.sender; top = msg.value; } } }';
  assert.ok(!ids(hill).includes('open-owner'));
  const slip = found('pragma solidity ^0.4.24; contract Wallet { address owner; function Walet() public { owner = msg.sender; } }').find((f) => f.id === 'open-owner')!;
  assert.equal(slip.swc, 'SWC-118');
  const plain = found('pragma solidity ^0.4.24; contract Wallet { address owner; function grab() public { owner = msg.sender; } }').find((f) => f.id === 'open-owner')!;
  assert.equal(plain.swc, 'SWC-105');
});

test('a variable that hides the one of its parent is named', () => {
  const pair = (parent: string, child: string, v = '^0.5.0') => `pragma solidity ${v};\ncontract Base { ${parent} modifier mine() { require(msg.sender == boss); _; } }\ncontract Shop is Base {\n ${child}\n function set(address a) public mine { boss = a; } }`;
  const f = found(pair('address public boss;', 'address public boss;')).find((x) => x.id === 'shadowed-variable')!;
  assert.deepEqual([f.swc, f.line, f.contract], ['SWC-119', 4, 'Shop']);
  assert.match(f.why, /Base/);
  assert.ok(!ids(pair('address public boss;', 'address public clerk;')).includes('shadowed-variable'));
  assert.ok(!ids(pair('address public boss;', 'address public boss;', '^0.8.0')).includes('shadowed-variable'), 'this compiler refuses it');
});

test('a proxy that keeps its own records in the first slots is named', () => {
  const proxy = (vars: string, more = '') => `pragma solidity ^0.8.0; contract Door { ${vars} constructor(address l) { } ${more} fallback() external payable { address t = target(); assembly { calldatacopy(0, 0, calldatasize()) let ok := delegatecall(gas(), t, 0, calldatasize(), 0, 0) returndatacopy(0, 0, returndatasize()) switch ok case 0 { revert(0, returndatasize()) } default { return(0, returndatasize()) } } } }`;
  const bad = found(proxy('address public logic; address public keeper;', 'function move(address l) external { require(msg.sender == keeper); logic = l; }'));
  const f = bad.find((x) => x.id === 'storage-collision')!;
  assert.equal(f.severity, 'high');
  assert.match(f.why, /logic.*keeper/);
  assert.match(f.fix, /1967/);
  const good = proxy('bytes32 internal constant SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;');
  assert.ok(!ids(good).includes('storage-collision'));
  assert.ok(!ids(proxy('address internal singleton;')).includes('storage-collision'), 'one record that is set once, as in Safe');
  assert.ok(!ids('pragma solidity ^0.8.0; contract Plain { address a; address b; fallback() external payable { b = msg.sender; } }').includes('storage-collision'));
});

test('a price feed answer used without looking at its age or its sign is named', () => {
  const read = (body: string) => `pragma solidity ^0.8.0; contract Desk { Feed feed; function price() public view returns (uint) { ${body} } }`;
  const f = found(read('(, int256 p, , , ) = feed.latestRoundData(); return uint256(p) * 1e10;')).find((x) => x.id === 'stale-price')!;
  assert.equal(f.severity, 'medium');
  assert.match(f.why, /old|stale/i);
  assert.ok(ids(read('(, int256 p, , uint256 at, ) = feed.latestRoundData(); return uint256(p);')).includes('stale-price'), 'the time is read and never used');
  assert.ok(ids(read('return uint256(feed.latestAnswer());')).includes('stale-price'));
  assert.ok(!ids(read('(, int256 p, , uint256 at, ) = feed.latestRoundData(); require(p > 0); require(block.timestamp - at < 3600); return uint256(p);')).includes('stale-price'));
  assert.ok(!ids(read('(uint80 a, int256 p, , , uint80 b) = feed.latestRoundData(); require(p > 0 && b >= a); return uint256(p);')).includes('stale-price'));
  assert.match(found(read('(, int256 p, , uint256 at, ) = feed.latestRoundData(); require(block.timestamp - at < 3600); return uint256(p);')).find((x) => x.id === 'stale-price')!.why, /zero|negative/);
});

test('an old-style feed read that does refuse zero is only told about its age', () => {
  const f = found('pragma solidity ^0.8.0; contract Desk { Feed feed; function price() public view returns (uint) { int256 p = feed.latestAnswer(); if (p > 0) { return uint256(p); } return 0; } }').find((x) => x.id === 'stale-price')!;
  assert.doesNotMatch(f.why, /zero/);
});

test('a proxy that passes calls on without delegatecall unless told to is not called a storage collision', () => {
  assert.ok(!ids('pragma solidity ^0.5.0; contract Door { address target; bool deep; function set(address t) external { require(msg.sender == address(1)); target = t; } function() external payable { address t = target; assembly { calldatacopy(0, 0, calldatasize) } if (deep) { assembly { let r := delegatecall(gas, t, 0, calldatasize, 0, 0) } } else { assembly { let r := call(gas, t, callvalue, 0, calldatasize, 0, 0) } } } }').includes('storage-collision'));
});

test('an amount credited to the caller with nothing paid for it is named', () => {
  const bank = (body: string, head = 'external') => `pragma solidity ^0.8.0; contract Bank { mapping(address => uint) credit; IERC20 coin; address owner; function put(uint a, uint n) ${head} { ${body} } }`;
  const f = found(bank('credit[msg.sender] += a;')).find((x) => x.id === 'open-credit')!;
  assert.equal(f.severity, 'high');
  assert.ok(ids(bank('uint sum = a * n; credit[msg.sender] += sum;')).includes('open-credit'));
  assert.ok(ids(bank('credit[msg.sender] = credit[msg.sender] + a;')).includes('open-credit'));
  for (const ok of ['require(msg.value == a); credit[msg.sender] += a;', 'coin.transferFrom(msg.sender, address(this), a); credit[msg.sender] += a;', 'credit[msg.sender] += a; _collect(msg.sender, a);', 'credit[address(1)] -= a; credit[msg.sender] += a;', 'require(msg.sender == owner); credit[msg.sender] += a;', 'credit[msg.sender] += 1;'])
    assert.ok(!ids(bank(ok)).includes('open-credit'), ok);
  assert.ok(!ids('pragma solidity ^0.8.0; contract T { mapping(address => mapping(address => uint)) allowance; mapping(address => uint) nonces; function increaseAllowance(address s, uint a) external { allowance[msg.sender][s] += a; } function skip(uint a) external { nonces[msg.sender] += a; } }').includes('open-credit'));
});

test('a single statement in a sentence is seen as code', async () => {
  for (const q of ['Is this line fine? `(, int256 p, , , ) = feed.latestRoundData(); return uint256(p);`', 'We price with `(, int256 p,,,) = feed.latestRoundData();` and then lend `uint256(p) * amount;` against it. Problems?'])
    assert.match(JSON.stringify((await audit.run({ question: q })).fields.findings ?? ''), /stale-price/, q);
  assert.equal(split('Our `Bank` contract reads `latestRoundData` and `owner()`. Is that safe?').code, null);
});

test('a version given as 0.8, without a third number, counts as 0.8', async () => {
  const deposit = 'function deposit(uint total) external { owed[msg.sender]+=total; }', ids = (r: any) => r.fields.findings.map((f: any) => f.id);
  const now = await audit.run({ question: 'Audit this Solidity 0.8 function from Raffle for integer overflow', source: deposit });
  assert.ok(!ids(now).includes('overflow'));
  assert.equal(now.fields.solidity, '0.8');
  assert.match(now.answer, /no unchecked overflow/);
  const old = await audit.run({ question: 'Audit this Solidity 0.7 function for integer overflow', source: deposit });
  assert.ok(ids(old).includes('overflow'));
  assert.match(old.answer, /Solidity 0\.7 does not check/);
  assert.equal(check('pragma solidity ^0.8; contract A { uint x; function f(uint n) external { x += n; } }').findings.some((f) => f.id === 'overflow'), false);
});

const DOOR = (vars: string) => `pragma solidity ^0.8.0;\ncontract Door { ${vars} function move(address l) external { require(msg.sender == keeper); logic = l; }\n fallback() external payable { address t = logic; assembly { calldatacopy(0, 0, calldatasize()) let ok := delegatecall(gas(), t, 0, calldatasize(), 0, 0) returndatacopy(0, 0, returndatasize()) switch ok case 0 { revert(0, returndatasize()) } default { return(0, returndatasize()) } } } }\n`;
test('when the code behind a proxy is sent too, the answer names which record overwrites which', () => {
  const f = found(`${DOOR('address public logic; address public keeper;')}contract Till { uint256 public sold; address public last; function sell(uint256 n) external { sold += n; last = msg.sender; } }`).find((x) => x.id === 'storage-collision')!;
  assert.match(f.why, /Till's sold overwrites logic, and its last overwrites keeper/);
  assert.match(f.why, /After a call of sell\(\) through the proxy, logic holds the new value of sold and keeper the address of whoever called/);
  // Small records share one slot: here nothing of Till's touches keeper.
  const packed = found(`${DOOR('address public logic; bool public shut; uint256 public n; address public keeper;')}contract Till { address public last; bool public open; function sell() external { last = msg.sender; } }`).find((x) => x.id === 'storage-collision')!;
  assert.match(packed.why, /Till's last overwrites logic, and its open overwrites shut/);
  assert.doesNotMatch(packed.why, /overwrites keeper/);
  // The same records first, in the same order, is the safe way to do it.
  assert.ok(!ids(`${DOOR('address public logic; address public keeper;')}contract Till { address public logic; address public keeper; uint256 public sold; function sell() external { sold += 1; } }`).includes('storage-collision'));
  // An order that cannot be worked out is not guessed.
  const unknown = found(`${DOOR('address public logic; address public keeper;')}contract Till is Base { uint256 public sold; function sell() external { sold += 1; } }`).find((x) => x.id === 'storage-collision')!;
  assert.doesNotMatch(unknown.why, /Till's/);
});

test('asked about overflow in code for 0.8, the answer says why there is none', async () => {
  const r = await audit.run({ question: 'Audit this Solidity 0.8 function for integer overflow', source: 'function sell(uint n) external { require(n < 5); sold += n; }' });
  assert.match(r.answer, /^The rules found no unchecked overflow in the code: from version 0\.8 on, Solidity itself reverts/);
  assert.doesNotMatch((await audit.run({ question: 'Is there an overflow in this?', source: 'pragma solidity ^0.4.24; contract A { function f() public pure returns (uint) { return 1; } }' })).answer, /itself reverts/);
});

test('a modifier that checks the caller through a helper counts as a check', () => {
  const book = (check: string) => `pragma solidity ^0.8.0; contract Book { mapping(address => address) owners; function own() private view { ${check} } modifier allowed() { own(); _; } function drop(address p, address o) public allowed { owners[p] = owners[o]; owners[o] = address(0); } }`;
  assert.ok(!ids(book('require(msg.sender == address(this));')).includes('open-owner'));
  assert.ok(ids(book('require(block.number > 5);')).includes('open-owner'), 'a helper that does not look at the caller is no check');
});

test('a function that only checks a signature is not blamed, the one that acts on it is', () => {
  const desk = (act: string) => `pragma solidity ^0.8.0; contract Desk { address signer; uint nonce; mapping(address => uint) paid; function check(bytes32 h, uint8 v, bytes32 r, bytes32 s) public view { require(ecrecover(h, v, r, s) == signer); } function run(uint a, uint8 v, bytes32 r, bytes32 s) external { ${act} } }`;
  assert.ok(!ids(desk('check(keccak256(abi.encode(a, nonce++)), v, r, s); paid[msg.sender] += a;')).includes('replay'));
  const f = found(desk('check(keccak256(abi.encode(a)), v, r, s); paid[msg.sender] += a;')).find((x) => x.id === 'replay')!;
  assert.equal(f.function, 'run');
  assert.ok(!ids('pragma solidity ^0.8.0; contract V { address signer; function check(bytes32 h, uint8 v, bytes32 r, bytes32 s) public view returns (bool) { return ecrecover(h, v, r, s) == signer; } }').includes('replay'));
});

test('a delegatecall is open only when the caller can choose what runs and its effects stay', () => {
  const pool = (body: string) => `pragma solidity ^0.8.0; contract Pool { address helper; function go(address t, uint a, bytes4 s, bytes calldata d) external { ${body} } }`;
  const open = (body: string) => ids(pool(body)).includes('open-delegatecall');
  assert.ok(!open("(bool ok,) = helper.delegatecall(abi.encodeWithSignature('sell(uint256)', a)); require(ok);"), 'the code names the function');
  assert.ok(!open('(bool ok,) = helper.delegatecall(abi.encodeWithSelector(IHelper.sell.selector, a)); require(ok);'));
  assert.ok(open('(bool ok,) = helper.delegatecall(abi.encodeWithSelector(s, a)); require(ok);'), 'the caller names the function');
  assert.ok(open('(bool ok,) = helper.delegatecall(d); require(ok);'));
  assert.ok(!open('(bool ok, bytes memory r) = t.delegatecall(d); revert Result(ok, r);'), 'everything is undone');
  assert.ok(open('(bool ok,) = t.delegatecall(d); if (!ok) { revert Failed(); }'));
  assert.ok(open('(bool ok,) = t.delegatecall(d); if (ok) { return; } revert Failed();'));
});

test('minting is open only when the function itself makes tokens for nothing', () => {
  const coin = (mint: string, more = '') => `pragma solidity ^0.8.0; contract Coin { mapping(address => uint) held; IERC20 asset; address desk; function mint(address to, uint a) external { ${mint} } ${more} }`;
  const open = (mint: string, more?: string) => ids(coin(mint, more)).includes('open-mint');
  assert.ok(open('held[to] += a;'));
  assert.ok(open('_make(to, a);', 'function _make(address to, uint a) internal { held[to] += a; }'));
  assert.ok(open('_mint(to, a);'));
  assert.ok(!open('_make(to, a);', 'function _make(address to, uint a) internal { _take(a); held[to] += a; } function _take(uint a) internal { asset.transferFrom(msg.sender, address(this), a); }'), 'it is paid for further down');
  assert.ok(!open('_pass(abi.encodeWithSelector(IDesk.mint.selector, IDesk.MintParams({ to: to, a: a })));', 'function _pass(bytes memory d) internal { (bool ok,) = desk.call(d); require(ok); }'), 'another contract decides');
});

test('a pool price that is compared with its average is not called open to manipulation', () => {
  const desk = (body: string) => `pragma solidity ^0.8.0; contract Desk { IPool pool; function price(uint a) public view returns (uint) { ${body} } }`;
  assert.ok(ids(desk('(uint160 p,,,,,,) = pool.slot0(); return a * p;')).includes('spot-price'));
  assert.ok(!ids(desk('(uint160 p,,,,,,) = pool.slot0(); (int56[] memory t,) = pool.observe(ago); require(near(p, (t[1] - t[0]) / 600)); return a * p;')).includes('spot-price'));
});
