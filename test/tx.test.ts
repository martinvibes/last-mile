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
