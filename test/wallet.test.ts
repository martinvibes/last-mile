import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { findCoin } from '../src/kit/tokens.ts';
import { wallet } from '../src/services/wallet.ts';
import { selector } from '../src/kit/evm.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const V = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const hex = (n: bigint | number) => `0x${n.toString(16)}`;
const text = (s: string) => '0x' + '20'.padStart(64, '0') + s.length.toString(16).padStart(64, '0') + Buffer.from(s).toString('hex').padEnd(64, '0');
const chain = (answers: Record<string, string>, native = 0n) => rpcStub({
  eth_blockNumber: () => hex(1000), eth_getBlockByNumber: (p) => ({ number: p[0], timestamp: hex(1798329600) }), eth_getBalance: () => hex(native), eth_getCode: () => '0x60', eth_getLogs: () => [],
  eth_call: (p) => { const k = Object.keys(answers).find((s) => p[0].data.startsWith(selector(s))); if (!k) throw new Error('execution reverted'); return answers[k]; },
});

test('a native balance is exact and names the block', async (t) => {
  stubFetch(t, { publicnode: chain({}, 1234567890123456789n) });
  const r = await wallet.run({ address: V, chain: 'Ethereum' });
  assert.equal(r.fields.balance, 1.2345678901234568);
  assert.equal(r.fields.balance_exact, '1.234567890123456789');
  assert.equal(r.fields.token_symbol, 'ETH');
  assert.equal(r.fields.chain, 'Ethereum');
  assert.equal(r.fields.block, 998);
  assert.match(r.answer, /1\.234567.* ETH.*Ethereum.*998/);
});

test('a token balance uses the decimals of the contract, by symbol or address', async (t) => {
  stubFetch(t, { publicnode: chain({ 'balanceOf(address)': hex(2500000n).replace('0x', '0x' + '0'.repeat(58)), 'decimals()': '0x' + '6'.padStart(64, '0'), 'symbol()': text('USDC') }) });
  for (const token of ['USDC', 'usdc', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'USD Coin']) {
    const r = await wallet.run({ address: V, chain: 'ethereum', token });
    assert.equal(r.fields.balance, 2.5, token);
    assert.equal(r.fields.token_symbol, 'USDC');
  }
});

test("asking for the chain's own coin by name is the native balance", async (t) => {
  stubFetch(t, { publicnode: chain({}, 5n * 10n ** 18n) });
  for (const token of ['ETH', 'native', 'ether']) assert.equal((await wallet.run({ address: V, chain: 'base', token })).fields.balance, 5, token);
});

test('zero is reported as zero, and an unknown token as unknown', async (t) => {
  stubFetch(t, { publicnode: chain({}, 0n) });
  assert.equal((await wallet.run({ address: V, chain: 'ethereum' })).fields.balance, 0);
  const r = await wallet.run({ address: V, chain: 'ethereum', token: 'NOTATOKEN99' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /NOTATOKEN99/);
});

test('an address that is not a token contract gives no balance', async (t) => {
  stubFetch(t, { publicnode: chain({}) });
  const r = await wallet.run({ address: V, chain: 'ethereum', token: '0x1111111111111111111111111111111111111111' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /not a token contract/);
});

test('other chains, broken addresses and mismatched addresses are explained', async (t) => {
  stubFetch(t, { publicnode: chain({}) });
  const r = await wallet.run({ address: V, chain: 'Dogecoin' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /not supported/);
  await assert.rejects(wallet.run({ address: '0x123', chain: 'ethereum' }), BadInput);
  await assert.rejects(wallet.run({ address: V, chain: 'solana' }), BadInput);
});

test('a Solana wallet without the token holds zero of it', async (t) => {
  stubFetch(t, { solana: rpcStub({ getTokenAccountsByOwner: () => ({ context: { slot: 77 }, value: [] }), getBlockTime: () => 1798329600, getAccountInfo: () => ({ context: { slot: 77 }, value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { decimals: 6 } } } } }) }) });
  const r = await wallet.run({ address: '3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL', chain: 'solana devnet', token: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' });
  assert.equal(r.fields.balance, 0);
  assert.match(r.answer, /no token account/);
});

test('every node down is an outage', async (t) => {
  stubFetch(t, { http: 'down' });
  await assert.rejects(wallet.run({ address: V, chain: 'ethereum' }), SourcesDown);
});

test('common tokens are known on every chain people use them on', () => {
  for (const [symbol, chains] of Object.entries({ USDT: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'avalanche', 'solana'], USDC: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'avalanche', 'solana', 'sepolia', 'solana-devnet'], WETH: ['ethereum', 'base', 'arbitrum', 'sepolia'] })) for (const c of chains) assert.ok(findCoin(symbol, c)?.at[c], `${symbol} on ${c}`);
});

test('a bitcoin address is read from a second explorer when the first is down', async (t) => {
  stubFetch(t, { 'mempool.space': 'down', 'blockstream.info': { chain_stats: { funded_txo_sum: 250000000, spent_txo_sum: 100000000 } } });
  const r = await wallet.run({ address: '34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo', chain: 'bitcoin' });
  assert.equal(r.fields.balance, 1.5);
  assert.match(r.sources[0].url, /blockstream/);
});
