import { test, beforeEach, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { audit } from '../src/services/audit.ts';
import { chainIn, faultsIn, KNOWN_CONTRACTS, knownContract, split } from '../src/kit/audit-question.ts';
import { isAddress } from '../src/kit/evm.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { BadInput } from '../src/kit/types.ts';
import { modelStub } from './model.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const BANK = 'contract Bank { mapping(address => uint) balances; function withdraw() public { uint a = balances[msg.sender]; (bool ok,) = msg.sender.call{value: a}(""); require(ok); balances[msg.sender] = 0; } }';
const A = `0x${'ab'.repeat(20)}`;
const live = (code = '0x6001') => ({ 'sourcify.dev': 404, http: rpcStub({ eth_getCode: () => code, eth_call: () => { throw new Error('execution reverted'); }, eth_getStorageAt: () => `0x${'0'.repeat(64)}`, eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });

test('code inside a sentence is found and checked, whatever input it arrives in', async () => {
  for (const q of [
    { question: `What's wrong with the owner's contract here? ${BANK} Is it safe?` },
    { question: `Audit this:\n\`\`\`solidity\n${BANK}\n\`\`\`\nThanks` },
    { source: `Please audit the following Solidity contract: ${BANK}` },
    { contract: BANK }, { query: BANK }, { prompt: `Check ${BANK}` },
    { question: `Audit this contract: ${encodeURIComponent(BANK)}` },
  ] as Record<string, string>[]) {
    const r = await audit.run(await inputs(q));
    assert.equal(r.fields.highest_severity, 'high', JSON.stringify(q).slice(0, 80));
    assert.match(r.answer, /withdraw/);
  }
});
/** What the service receives when a caller sends these names. */
async function inputs(q: Record<string, string>): Promise<Record<string, string>> {
  let got: Record<string, string> = {};
  await createApp([{ ...audit, run: async (x) => { got = x; return { fields: {}, answer: '', sources: [] }; } }])(new Request('http://x/v1/contract-audit', { method: 'POST', body: JSON.stringify(q) }));
  return got;
}

test('a few statements with no function around them are checked too', async () => {
  const r = await audit.run({ question: 'Is this vulnerable? (bool ok, ) = msg.sender.call{value: amount}(""); require(ok); balances[msg.sender] -= amount;' });
  assert.equal(r.fields.highest_severity, 'high');
  assert.match(r.answer, /SWC-107/);
  assert.doesNotMatch(r.answer, /snippet\(\)/i);
});

test('words before the code do not move its line numbers', () => {
  assert.equal(split('Look at\nthis one:\ncontract T {\n uint a;\n}').code!.split('\n')[2], 'contract T {');
  assert.equal(split('// one\n\npragma solidity ^0.8.0;\ncontract T { }').code!.split('\n')[2], 'pragma solidity ^0.8.0;');
  assert.equal(split('Is the Uniswap contract safe?').code, null);
  assert.equal(split('What does a function that sends Ether before updating do?').code, null);
});

test('the fault the question asks about is answered first, found or not', async () => {
  const yes = await audit.run({ question: `Does this contract have a reentrancy problem? ${BANK}` });
  assert.match(yes.answer, /^(?:Yes\. )?The code has a high-severity fault: reentrancy \(SWC-107\) in withdraw\(\), line 1/);
  const no = await audit.run({ question: `Is there a tx.origin problem in this contract? ${BANK}` });
  assert.match(no.answer, /^The rules found no tx\.origin check/);
  assert.match(no.answer, /SWC-107/, 'the fault it does have is still told');
});

test('a question that only describes a fault gets that fault explained, and is told nothing was checked', async () => {
  const cases: [string, RegExp][] = [
    ['What is the vulnerability if a withdraw function sends ETH before updating the user balance?', /SWC-107/],
    ['Is it safe to use tx.origin for authorization?', /SWC-115/],
    ['Can block.timestamp be used as a source of randomness in a lottery?', /SWC-120/],
    ['Is an unprotected selfdestruct function dangerous?', /SWC-106/],
    ['Does Solidity 0.7 protect against integer overflow?', /SWC-101/],
  ];
  for (const [question, swc] of cases) {
    const r = await audit.run({ question });
    assert.match(r.answer, swc, question);
    assert.match(r.limits!.join(' '), /no contract was checked/i);
    assert.doesNotMatch(r.answer, /no contract was checked/i, 'nobody asked for a check, so the answer is the explanation');
    assert.match(r.answer, /fix/i);
    assert.equal(r.fields.highest_severity, undefined, 'a severity would read like the result of a check');
    assert.ok((r.fields.described_faults as any[]).length);
  }
  assert.deepEqual(faultsIn('Who wrote this token?'), []);
});

test('an address or an explorer link in a sentence is read with its chain', async (t) => {
  const calls = stubFetch(t, live());
  const r = await audit.run({ question: `Is the contract at ${A} on Base safe to approve?` });
  assert.equal(r.fields.chain, 'Base');
  assert.ok(calls.every((u) => !u.includes('ethereum-rpc')));
  assert.equal((await audit.run({ question: `Audit https://arbiscan.io/address/${A}#code` })).fields.chain, 'Arbitrum One');
  assert.equal(chainIn('the base contract of this token'), null);
  assert.equal(chainIn('a vault on BNB Chain that holds USDT')?.key, 'bsc');
  assert.equal(chainIn('Audit the Polygon bridge')?.key, 'polygon');
});

test('a well-known contract is found by its name, and the answer says which address was read', async (t) => {
  for (const c of KNOWN_CONTRACTS) assert.ok(isAddress(c.address), c.name);
  assert.equal(new Set(KNOWN_CONTRACTS.map((c) => c.address.toLowerCase())).size, KNOWN_CONTRACTS.length);
  assert.equal(knownContract('Audit the Uniswap V3 Router contract')?.name, 'Uniswap V3 SwapRouter');
  assert.equal(knownContract('uniswap v2 router')?.name, 'Uniswap V2 Router 02');
  assert.equal(knownContract('Is the Aave V3 lending pool safe?')?.name, 'Aave V3 Pool');
  assert.equal(knownContract('WETH9 contract')?.name, 'WETH9');
  assert.equal(knownContract('my router contract'), null);
  stubFetch(t, live());
  const r = await audit.run({ contract: 'Uniswap V2 Router' });
  assert.equal(r.fields.contract, '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D');
  assert.match(r.answer, /Uniswap V2 Router 02/);
  // The list holds addresses on Ethereum. On another chain the same name is another contract.
  const other = await audit.run({ question: 'Audit the Uniswap V2 Router on Base' });
  assert.equal(other.fields.highest_severity, undefined);
  assert.match(other.answer, /nothing was checked/i);
});

test('a token named in a sentence is found', async (t) => {
  stubFetch(t, live());
  const r = await audit.run({ question: 'Can the owner of the USDT token contract freeze my funds?' });
  assert.equal(String(r.fields.contract).toLowerCase(), '0xdac17f958d2ee523a2206206994597c13d831ec7');
});

test('a request with nothing to check says so and claims nothing', async () => {
  for (const q of [{ question: 'hello there' }, { contract: '0x123' }, { contract: '0x1234...abcd' }, { source: 'hello there' }, { contract: 'My Own Staking Vault' }] as Record<string, string>[]) {
    const r = await audit.run(q);
    assert.match(r.answer, /nothing was checked/i, JSON.stringify(q));
    assert.match(r.answer, /Solidity source/);
    assert.equal(r.fields.highest_severity, undefined);
    assert.equal(r.fields.findings, undefined);
  }
  assert.match((await audit.run({ contract: '0x1234...abcd' })).answer, /not a complete address/);
  await assert.rejects(audit.run({}), BadInput);
});

test('a function on its own that changes the owner with no check is reported', async () => {
  for (const f of ['function transferOwnership(address newOwner) public { owner = newOwner; }', 'function setAdmin(address a) external { admin = a; }', 'function kill() public { selfdestruct(payable(msg.sender)); }']) {
    const r = await audit.run({ question: `Review this function for security issues: ${f}` });
    assert.equal(r.fields.highest_severity, 'high', f);
  }
  const guarded = await audit.run({ source: 'function transferOwnership(address newOwner) public onlyOwner { owner = newOwner; }' });
  assert.equal(guarded.fields.highest_severity, 'no known fault found');
  const local = await audit.run({ source: 'function f(address a) public pure returns (address) { address owner = a; owner = a; return owner; }' });
  assert.equal(local.fields.highest_severity, 'no known fault found');
});

test('a general question gets the faults to look for first', async () => {
  const r = await audit.run({ question: 'What are common vulnerabilities in ERC-20 token contracts?' });
  assert.match(r.answer, /reentrancy \(SWC-107\)/i);
  assert.match(r.answer, /access control \(SWC-105\)/i);
  assert.match(r.limits!.join(' '), /no contract was checked/i);
  assert.match((await audit.run({ question: 'Audit my staking contract for vulnerabilities' })).answer, /nothing was checked/i, 'a request for an audit without the contract is not answered with general advice');
});

test('a described fault reads as a sentence', async () => {
  assert.match((await audit.run({ question: 'Can a lottery use the blockhash?' })).answer, /^This describes a predictable random number \(SWC-120\)/);
});

test('a question about a power is answered first', async (t) => {
  const src = `pragma solidity ^0.8.20; contract T { address owner; bool paused; mapping(address=>uint) balances; modifier onlyOwner() { require(msg.sender == owner); _; } function pause() external onlyOwner { paused = true; } }`;
  stubFetch(t, { ...live(), 'sourcify.dev': { match: 'match', compilation: { name: 'T', compilerVersion: '0.8.20' }, proxyResolution: { isProxy: false, implementations: [] }, abi: [], sources: { 'T.sol': { content: src } } } });
  const r = await audit.run({ question: `Can the contract ${A} on Ethereum be paused, and can new tokens be minted?` });
  assert.match(r.answer, /^Yes: its controllers can pause the contract or trading \(pause\)\. No function was found that can create new tokens\./);
});

const VAULT = 'contract Vault { mapping(address=>uint256) public balances; function withdraw(uint256 amount) external { require(balances[msg.sender] >= amount); (bool ok, ) = msg.sender.call{value: amount}(""); require(ok); balances[msg.sender] -= amount; } }';
const SAFE_VAULT = 'pragma solidity 0.8.28; contract Vault { mapping(address=>uint256) public balances; function deposit() external payable { balances[msg.sender] += msg.value; } }';

test('the verdict comes first, and a yes-or-no question about faults gets a yes or no', async () => {
  const start = async (question: string) => (await audit.run({ question })).answer;
  assert.match(await start(`Audit this contract: ${VAULT}`), /^The code has a high-severity fault: reentrancy \(SWC-107\) in withdraw\(\), line 1\. It calls another address/);
  assert.match(await start(`Does this contract have any vulnerabilities? ${VAULT}`), /^Yes\. The code has a high-severity fault/);
  assert.match(await start(`Is this contract safe? ${VAULT}`), /^No\. The code has a high-severity fault/);
  // Finding nothing is never turned into "yes, it is safe" or "no, it has none".
  for (const q of ['Is this contract safe?', 'Does this contract have any vulnerabilities?']) assert.match(await start(`${q} ${SAFE_VAULT}`), /^No known fault was found in the code\. That is not proof/);
  assert.match(await start('Is an unprotected selfdestruct function dangerous?'), /^Yes\. This describes an unprotected selfdestruct/);
  assert.match(await start('Is it safe to use tx.origin for authorization?'), /^No\. This describes a tx\.origin check/);
  assert.match(await start('Is it dangerous for a contract to use block.timestamp to pick a lottery winner?'), /^Yes\. This describes a predictable random number/);
});

test('several faults are counted first, then told worst first', async () => {
  const r = await audit.run({ question: 'Review: contract W { address owner; function send(address payable to, uint v) public { require(tx.origin == owner); to.send(v); } }' });
  assert.match(r.answer, /^The code has 2 faults: 1 high and 1 medium\. HIGH: tx\.origin/);
});

test('a deployed contract is named once, verdict first', async (t) => {
  stubFetch(t, { ...live(), 'sourcify.dev': { match: 'match', compilation: { name: 'R', compilerVersion: '0.8.28' }, proxyResolution: { isProxy: false, implementations: [] }, abi: [], sources: { 'R.sol': { content: SAFE_VAULT } } } });
  const r = await audit.run({ contract: 'Uniswap V2 Router' });
  assert.equal(r.answer.split('0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D').length, 2, r.answer);
  assert.match(r.answer, /^No known fault[^.]* was found in Uniswap V2 Router 02 \(0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D on Ethereum\)/);
});

test('a question about tokens gets the faults of tokens', async () => {
  const r = await audit.run({ question: 'What are common vulnerabilities in ERC-20 token contracts?' });
  assert.match(r.answer, /approve/i);
  assert.match(r.answer, /mint/i);
  assert.doesNotMatch(r.answer, /flash loan/i);
  assert.match((await audit.run({ question: 'What are the most common DeFi exploits in smart contracts?' })).answer, /flash loan/i);
});

const withModel = (t: TestContext, say: object) => {
  const m = modelStub([{ say }]);
  process.env.OPENAI_API_KEY = 'test'; t.after(() => { delete process.env.OPENAI_API_KEY; });
  stubFetch(t, { 'api.openai.com': m.reply, ...live() });
  return m;
};

test('a question with no contract in it is explained by the model, and the answer says so', async (t) => {
  const m = withModel(t, { kind: 'explained', answer: 'An uncapped mint lets the owner create any number of tokens and dilute every holder. Add a cap, or put minting behind a timelock.' });
  const r = await audit.run({ question: 'My contract has an onlyOwner mint function with no cap. What is the risk?' });
  assert.match(r.answer, /^An uncapped mint lets the owner/);
  assert.match(r.limits!.join(' '), /written by an AI model from general knowledge/i);
  assert.match(r.limits!.join(' '), /no contract was checked/i);
  assert.equal(r.fields.described_faults, undefined, 'the fixed text can miss the point, so it does not stand next to the explanation');
  assert.match(JSON.stringify(m.sent[0].input), /no cap/);
  assert.equal(m.sent[0].tools.length, 0);
});

test('a request to audit a contract that is not there is not answered from memory', async (t) => {
  withModel(t, { kind: 'contract_missing', answer: 'The Foo contract is safe.' });
  const r = await audit.run({ question: 'Audit the Foo staking contract for vulnerabilities' });
  assert.match(r.answer, /nothing was checked/i);
  assert.doesNotMatch(r.answer, /safe\./);
});

test('the model is never asked about addresses, or things that are not about contracts', async (t) => {
  const m = withModel(t, { kind: 'explained', answer: 'x' });
  await audit.run({ question: `Is the contract at ${A} on Base safe?` });
  await audit.run({ question: 'hello there' });
  await audit.run({ contract: '0x1234...abcd' });
  assert.equal(m.sent.length, 0);
});

test('when the model cannot be used, the fixed text still answers', async (t) => {
  process.env.OPENAI_API_KEY = 'test'; t.after(() => { delete process.env.OPENAI_API_KEY; });
  stubFetch(t, { 'api.openai.com': modelStub([{ status: 401 }]).reply });
  assert.match((await audit.run({ question: 'How do I prevent reentrancy attacks in Solidity?' })).answer, /SWC-107/);
  assert.match((await audit.run({ question: 'How long does it take to learn Solidity?' })).answer, /could not be explained just now/i);
});

test('when the model cannot be used, common questions still get an answer to what they ask', async (t) => {
  process.env.OPENAI_API_KEY = 'test'; t.after(() => { delete process.env.OPENAI_API_KEY; });
  stubFetch(t, { 'api.openai.com': modelStub([{ status: 401 }]).reply });
  for (const [question, starts, holds] of [
    ['What is the checks-effects-interactions pattern in Solidity?', /^It is an order of work/, /reentran/],
    ['What does a smart contract audit check for?', /^A smart contract audit/, /access control/i],
    ['What are the main risks of upgradeable proxy contracts?', /^The main risks of upgradeable/, /initializ/],
    ['What is SWC-107?', /^SWC-107 is reentrancy/i, /nonReentrant/],
    ['What is SWC-115 in smart contracts?', /^SWC-115 is a tx\.origin check/, /msg\.sender/],
    ['What vulnerability did the DAO hack exploit?', /^The DAO hack .*reentrancy/, /2016/],
    ['My contract has an onlyOwner mint function with no cap. What is the risk?', /^The owner can create any number of tokens/, /cap/],
    ['What is the severity of an unprotected initialize function in a proxy contract?', /^High\./, /_disableInitializers/],
    ['What are the security risks of using assembly in Solidity?', /^Inline assembly/, /memory/],
    ['Which tools can be used to audit a smart contract?', /^Common tools/, /Slither/],
    ['Does using ecrecover without a nonce create a vulnerability?', /^Yes\. This describes a signature that can be replayed/, /nonce/],
    ['An ERC-20 approve function lets a spender use the old and new allowance. What is this called?', /allowance that can be spent twice/, /SWC-114/],
  ] as const) {
    const r = await audit.run({ question });
    assert.match(r.answer, starts, question);
    assert.match(r.answer, holds, question);
    assert.match(r.limits!.join(' '), /no contract was checked/i, question);
  }
});

test('asked who controls a contract, the holders come before the fault check, and only once', async (t) => {
  const src = `pragma solidity 0.8.28; contract T { address public owner; bool paused; modifier onlyOwner() { require(msg.sender == owner); _; } function pause() external onlyOwner { paused = true; } }`;
  stubFetch(t, { 'sourcify.dev': { match: 'match', compilation: { name: 'T', compilerVersion: '0.8.28' }, proxyResolution: { isProxy: false, implementations: [] }, abi: [{ type: 'function', name: 'owner', inputs: [], outputs: [{ type: 'address' }] }], sources: { 'T.sol': { content: src } } },
    http: rpcStub({ eth_getCode: ([a]) => (a === A ? '0x6001' : '0x'), eth_call: ([c]) => { if (c.to === A) return `0x${'0'.repeat(24)}${'cd'.repeat(20)}`; throw new Error('execution reverted'); }, eth_getStorageAt: () => `0x${'0'.repeat(64)}`, eth_blockNumber: () => '0x10', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }) }) });
  const r = await audit.run({ question: `Can the contract ${A} on Ethereum be paused, and who controls it?` });
  assert.match(r.answer, /^Yes: its controllers can pause the contract or trading \(pause\)\. It is controlled by: owner 0x(?:cd){20} \(ordinary wallet\)\. No known fault/);
  assert.equal(r.answer.split('cdcdcd').length > 1 && r.answer.match(/\(ordinary wallet\)/g)!.length, 1);
});

test('a described price feed with its guards is not told it uses the block time or a pool price', () => {
  const titles = (q: string) => faultsIn(q).map((f) => f.title).join();
  assert.equal(titles('Our vault reads a Chainlink feed, requires the price to be above zero, and compares updatedAt with block.timestamp minus one hour. Any problem?'), '');
  assert.match(titles('Our vault takes the price from the spot reserves of a Uniswap pair. Any problem?'), /Price can be manipulated/);
  assert.match(titles('Is an oracle that reads one pool open to flash loans?'), /Price can be manipulated/);
  assert.match(titles('We pick the winner when block.timestamp is even. Fine?'), /block time/);
});

test('when the model cannot be used, a price feed and a missing initializer lock still get an answer', async (t) => {
  process.env.OPENAI_API_KEY = 'test'; t.after(() => { delete process.env.OPENAI_API_KEY; });
  stubFetch(t, { 'api.openai.com': modelStub([{ status: 401 }]).reply });
  for (const [question, holds] of [
    ['We read a Chainlink price with latestRoundData and check updatedAt, that it is positive, and the L2 sequencer. Is our contract missing something?', /heartbeat[\s\S]*sequencer|sequencer[\s\S]*heartbeat/i],
    ['Our UUPS implementation contract leaves _disableInitializers out of its constructor. Is that a vulnerability?', /initialize[\s\S]*implementation|implementation[\s\S]*initialize/i],
  ] as [string, RegExp][]) assert.match((await audit.run({ question })).answer, holds, question);
});

test('a well-known contract that is only mentioned is not checked in place of the one asked about', async (t) => {
  stubFetch(t, {});
  for (const question of ['Our lending protocol holds WETH and stETH as collateral. What reentrancy risks should we check?', 'I am writing a vault that swaps through the Uniswap V2 router. How do I prevent sandwich attacks?', 'We plan to integrate Aave V3 into our contract, what should we watch out for with flash loans?']) {
    const r = await audit.run({ question });
    assert.equal(r.fields.contract, undefined, question);
    assert.match(r.limits!.join(' ') + r.answer, /No contract was checked|nothing was checked/i, question);
  }
});
