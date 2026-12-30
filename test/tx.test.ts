import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { transaction } from '../src/services/transaction.ts';
import { BadInput } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const H = `0x${'ab'.repeat(32)}`;
const [A, B] = [`0x${'11'.repeat(20)}`, `0x${'22'.repeat(20)}`];
const node = (tx: object | null, receipt: object | null = null) => rpcStub({
  eth_getTransactionByHash: () => tx, eth_getTransactionReceipt: () => receipt, eth_blockNumber: () => '0x100', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }),
});
const mined = { hash: H, from: A, to: B, value: '0xde0b6b3a7640000', blockNumber: '0xf0', input: '0x' };

test('a confirmed transfer has every field', async (t) => {
  stubFetch(t, { http: node(mined, { status: '0x1', blockNumber: '0xf0', logs: [], gasUsed: '0x5208', effectiveGasPrice: '0x3b9aca00' }) });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.deepEqual([r.fields.status, r.fields.block_number, r.fields.value_eth, r.fields.from, r.fields.to], ['confirmed', 240, 1, A, B]);
  assert.match(r.answer, /confirmed.*block 240.*1 ETH/);
});

test('the first sentence holds status, chain, block, sender, recipient and amount, and the fee follows', async (t) => {
  stubFetch(t, { http: node(mined, { status: '0x1', blockNumber: '0xf0', logs: [], gasUsed: '0x5208', effectiveGasPrice: '0x3b9aca00' }) });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.ok(r.answer.startsWith(`Transaction ${H} on Ethereum is confirmed in block 240, from ${A} to ${B}, with a value of 1 ETH.`), r.answer);
  assert.match(r.answer, /It was mined at 2026-\d\d-\d\dT[\d:]+Z and cost 0\.000021 ETH in fees\./);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { http: node(mined, { status: '0x0', blockNumber: '0xf0', logs: [] }) });
  assert.ok((await transaction.run({ tx_hash: H, chain: 'ethereum' })).answer.startsWith(`Transaction ${H} on Ethereum failed and was reverted in block 240, from ${A} to ${B}, so its value of 1 ETH did not move.`));
});

test('on Base and Optimism the fee includes the part paid for Ethereum', async (t) => {
  stubFetch(t, { http: node(mined, { status: '0x1', blockNumber: '0xf0', logs: [], gasUsed: '0x5208', effectiveGasPrice: '0x3b9aca00', l1Fee: '0x9184e72a000' }) });
  assert.equal((await transaction.run({ tx_hash: H, chain: 'base' })).fields.fee_exact, '0.000031');
});

test('a failed transaction is reverted, a waiting one is pending without a block', async (t) => {
  stubFetch(t, { http: node(mined, { status: '0x0', blockNumber: '0xf0', logs: [] }) });
  assert.equal((await transaction.run({ tx_hash: H, chain: 'ethereum' })).fields.status, 'reverted');
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { http: node({ ...mined, blockNumber: null }) });
  const p = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.equal(p.fields.status, 'pending');
  assert.equal('block_number' in p.fields, false);
});

test('an unknown hash is not_found, and other chains are searched', async (t) => {
  stubFetch(t, { http: node(null) });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.equal(r.fields.status, 'not_found');
  assert.equal('block_number' in r.fields, false);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { 'base-rpc': node(mined, { status: '0x1', blockNumber: '0xf0', logs: [] }), http: node(null) });
  assert.match((await transaction.run({ tx_hash: H, chain: 'ethereum' })).answer, /does exist on Base/);
});

test('one node missing it is not enough to say not found', async (t) => {
  stubFetch(t, { 'ethereum-rpc.publicnode': node(null), 'eth.drpc': node(mined, { status: '0x1', blockNumber: '0xf0', logs: [] }), http: node(null) });
  assert.equal((await transaction.run({ tx_hash: H, chain: 'ethereum' })).fields.status, 'confirmed');
});

test('token transfers inside it are read', async (t) => {
  const pad = (a: string) => `0x${a.slice(2).padStart(64, '0')}`;
  const log = { address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', pad(A), pad(B)], data: `0x${(5000000).toString(16).padStart(64, '0')}` };
  stubFetch(t, { http: (b: any) => b.method === 'eth_call'
    ? { result: b.params[0].data === '0x313ce567' ? `0x${'6'.padStart(64, '0')}` : `0x${Buffer.from('USDC').toString('hex').padEnd(64, '0')}` }
    : node({ ...mined, value: '0x0' }, { status: '0x1', blockNumber: '0xf0', logs: [log] })(b) });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.deepEqual((r.fields.token_transfers as any[])[0], { token: 'USDC', amount: '5', from: A, to: B, contract: log.address });
  assert.match(r.answer, /5 USDC/);
});

test('a hash without 0x works; something that is not a hash is refused; other chains are named', async (t) => {
  stubFetch(t, { http: node(null) });
  assert.equal((await transaction.run({ tx_hash: H.slice(2), chain: 'base' })).fields.tx_hash, H);
  await assert.rejects(transaction.run({ tx_hash: '0x1234', chain: 'ethereum' }), BadInput);
  assert.match((await transaction.run({ tx_hash: H, chain: 'dogecoin' })).answer, /not supported/);
});

test('a chain that could not be read is named, not counted as "not there"', async (t) => {
  stubFetch(t, { 'mainnet.base.org': node(null), base: node(null), 'ethereum-rpc': 500, 'eth.drpc': 500, '1rpc.io/eth': 500, http: node(null) });
  const r = await transaction.run({ tx_hash: H, chain: 'base' });
  assert.equal(r.fields.status, 'not_found');
  assert.match(r.answer, /could not be checked on Ethereum/i);
  assert.doesNotMatch(r.answer, /other supported chains either/);
});

test('another chain gets a second node before it is said not to have the transaction', async (t) => {
  stubFetch(t, { 'base': node(null), 'ethereum-rpc': node(null), 'eth.drpc': node(mined), http: node(null) });
  assert.match((await transaction.run({ tx_hash: H, chain: 'base' })).answer, /does exist on Ethereum/);
});

const wide = (n: number | bigint | string) => (typeof n === 'string' ? n.slice(2) : n.toString(16)).padStart(64, '0');
const topic = (a: string) => `0x${wide(a)}`;
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const reads = (receipt: object, symbol = 'KITTY') => (b: any) => b.method !== 'eth_call' ? node({ ...mined, value: '0x0' }, receipt)(b)
  : b.params[0].data === '0x313ce567' && symbol === 'KITTY' ? { error: { code: 3, message: 'execution reverted' } }
  : { result: b.params[0].data === '0x313ce567' ? `0x${wide(6)}` : `0x${Buffer.from(symbol).toString('hex').padEnd(64, '0')}` };
const NFT = `0x${'33'.repeat(20)}`;

test('NFT transfers are read, in both kinds of NFT contract', async (t) => {
  const logs = [
    { address: NFT, topics: [TRANSFER, topic(A), topic(B), `0x${wide(4321)}`], data: '0x' },
    { address: NFT, topics: ['0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62', topic(A), topic(A), topic(B)], data: `0x${wide(77)}${wide(3)}` },
    { address: NFT, topics: ['0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb', topic(A), topic(A), topic(B)], data: `0x${wide(64)}${wide(160)}${wide(2)}${wide(5)}${wide(6)}${wide(2)}${wide(1)}${wide(9)}` },
  ];
  stubFetch(t, { http: reads({ status: '0x1', blockNumber: '0xf0', logs }) });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.deepEqual((r.fields.token_transfers as any[]).map((m) => [m.token, m.token_id, m.amount]), [['KITTY', '4321', '1'], ['KITTY', '77', '3'], ['KITTY', '5', '1'], ['KITTY', '6', '9']]);
  assert.match(r.answer, /KITTY #4321 from 0x1111/);
});

test('every token transfer is counted, though only ten are listed', async (t) => {
  const log = { address: NFT, topics: [TRANSFER, topic(A), topic(B)], data: `0x${wide(5000000)}` };
  stubFetch(t, { http: reads({ status: '0x1', blockNumber: '0xf0', logs: Array(45).fill(log) }, 'USDC') });
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.equal(r.fields.token_transfer_count, 45);
  assert.equal((r.fields.token_transfers as any[]).length, 10);
  assert.match(r.answer, /and 43 more/);
});

test('a receipt from before 2017 has no status, so success is worked out or left open, never assumed', async (t) => {
  const old = { blockNumber: '0xf0', logs: [], root: '0x5e', gasUsed: '0x186a0' };
  const run = async (first: object, tx: object, second: object = first) => { t.mock.restoreAll(); forgetAll(); stubFetch(t, { 'ethereum-rpc': node({ ...mined, ...tx }, first), http: node({ ...mined, ...tx }, second) }); return transaction.run({ tx_hash: H, chain: 'ethereum' }); };
  assert.equal((await run(old, { gas: '0x186a0', input: '0x3ccfd60b' }, { ...old, status: '0x0' })).fields.status, 'reverted', 'another node knows');
  assert.equal((await run(old, { gas: '0x30d40', input: '0x3ccfd60b' })).fields.status, 'confirmed', 'gas was left over, so it did not fail');
  const open = await run(old, { gas: '0x186a0', input: '0x3ccfd60b' });
  assert.equal('status' in open.fields, false);
  assert.match(open.answer, /in block 240.*does not say whether it succeeded/i);
  assert.equal((await run({ ...old, gasUsed: '0x5208' }, { gas: '0x5208', input: '0x' })).fields.status, 'confirmed', 'a plain payment');
});

test('a hash is found inside a link or a sentence', async (t) => {
  const calls = stubFetch(t, { http: node(mined, { status: '0x1', blockNumber: '0xf0', logs: [] }) });
  for (const s of [`https://etherscan.io/tx/${H}#eventlog`, `https://etherscan.io/tx/${H}/`, `status of ${H}`, `${H}?`, H.toUpperCase().replace('0X', '0x')]) assert.equal((await transaction.run({ tx_hash: s, chain: 'ethereum' })).fields.tx_hash, H, s);
  assert.ok(calls.length);
});

const SIG = '2nFNpeaBo32rxpJYV2aRpvPBojAFKvh725Aeoonoitadwa4g41ThBas51juJHb2JEi5hizXYzSSa8Y7VDpqHRJPe';
const OWNER = 'GBXtickacTmG5NL5kGszuZrvpd5yMU5r1yDNeuf4ERdT';
const solana = (meta: object, version: number | string = 0) => rpcStub({
  getTransaction: ([, o]) => { if (typeof version === 'number' && version > o.maxSupportedTransactionVersion) throw new Error(`Transaction version (${version}) is not supported by the requesting client`); return { slot: 486923086, blockTime: 1798445053, version, meta: { err: null, fee: 5000, innerInstructions: [], preTokenBalances: [], postTokenBalances: [], ...meta }, transaction: { signatures: [SIG], message: { accountKeys: [{ pubkey: OWNER, signer: true }, { pubkey: 'tickUcsEQegChaAuo9VYQQztB4ZGApY6ZT4FkULWY6N', signer: false }], instructions: [] } } }; },
});

test('a Solana transaction of the newest version is read', async (t) => {
  stubFetch(t, { http: solana({ preBalances: [100000, 5], postBalances: [95000, 5] }, 1) });
  const r = await transaction.run({ tx_hash: `https://solscan.io/tx/${SIG}`, chain: 'solana' });
  assert.deepEqual([r.fields.status, r.fields.tx_hash], ['confirmed', SIG]);
  assert.match(r.answer, /moved no SOL apart from fees/);
});

test('a Solana swap says how much SOL its signer gained or paid', async (t) => {
  const usdc = (amount: string) => [{ owner: OWNER, mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', uiTokenAmount: { amount, decimals: 6 } }];
  stubFetch(t, { http: solana({ preBalances: [5000000000, 5], postBalances: [2999995000, 2000000005], preTokenBalances: usdc('0'), postTokenBalances: usdc('250500000') }) });
  const r = await transaction.run({ tx_hash: SIG, chain: 'solana' });
  assert.equal(r.fields.signer_sol_change, '-2');
  assert.match(r.answer, /GBXt\w+ ended with 2 SOL less, not counting the fee/);
  assert.doesNotMatch(r.answer, /moved no SOL/);
  assert.doesNotMatch(r.answer, /  /);
  assert.match(r.answer, /\+250\.5 USDC/);
});

test('a Solana transaction names who paid the fee, and how much', async (t) => {
  stubFetch(t, { http: solana({ preBalances: [100000, 5], postBalances: [95000, 5] }) });
  const r = await transaction.run({ tx_hash: SIG, chain: 'solana' });
  assert.ok(r.answer.startsWith(`Transaction ${SIG} on Solana is confirmed in slot 486923086`), r.answer);
  assert.match(r.answer, new RegExp(`The fee of 0\\.000005 SOL was paid by ${OWNER}\\.`));
  assert.equal(r.fields.fee_exact, '0.000005');
  assert.equal(r.checks!.fee_payer, OWNER);
});

test('a token that only calls itself USDC is not told as a payment in USDC', async (t) => {
  const pad = (a: string) => `0x${a.slice(2).padStart(64, '0')}`, FAKE = `0x${'ba'.repeat(20)}`;
  const log = { address: FAKE, topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', pad(A), pad(B)], data: `0x${(1000000000).toString(16).padStart(64, '0')}` };
  const read = (symbol: string) => ({ http: (b: any) => b.method === 'eth_call'
    ? { result: b.params[0].data === '0x313ce567' ? `0x${'6'.padStart(64, '0')}` : `0x${Buffer.from(symbol).toString('hex').padEnd(64, '0')}` }
    : node({ ...mined, value: '0x0' }, { status: '0x1', blockNumber: '0xf0', logs: [log] })(b) });
  stubFetch(t, read('USDC'));
  const r = await transaction.run({ tx_hash: H, chain: 'ethereum' });
  assert.doesNotMatch(r.answer, /1,000 USDC/);
  assert.match(r.answer, new RegExp(`calls itself USDC but is not the USDC listed for Ethereum.*0xa0b86991`, 'i'));
  assert.ok(r.answer.includes(FAKE));
  assert.equal((r.fields.token_transfers as any[])[0].listed_contract.toLowerCase(), '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48');
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, read('NEWCOIN')); // not on the token list, so the reader gets its address
  assert.match((await transaction.run({ tx_hash: H, chain: 'ethereum' })).answer, new RegExp(`1,000 NEWCOIN \\(contract ${FAKE}\\)`));
});
