import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { splitToken, supply } from '../src/services/supply.ts';
import { selector } from '../src/kit/evm.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { findCoin } from '../src/kit/tokens.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const w = (n: bigint | number) => `0x${n.toString(16).padStart(64, '0')}`;
const sym = (s: string) => `0x${Buffer.from(s).toString('hex').padEnd(64, '0')}`;
const chain = (answers: Record<string, string>) => rpcStub({
  eth_blockNumber: () => '0x3e8', eth_getBlockByNumber: () => ({ timestamp: '0x6b30d000' }),
  eth_call: (p) => { const k = Object.keys(answers).find((s) => p[0].data.startsWith(selector(s))); if (!k) throw new Error('execution reverted'); return answers[k]; },
});

test('the token and its chain are read from one text', () => {
  const U = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
  assert.deepEqual(splitToken('USDC on Ethereum'), { token: 'USDC', chain: 'ethereum' });
  assert.deepEqual(splitToken('USDC (Base)'), { token: 'USDC', chain: 'base' });
  assert.deepEqual(splitToken(`${U}, arbitrum`), { token: U, chain: 'arbitrum' });
  assert.deepEqual(splitToken(`${U} ethereum`), { token: U, chain: 'ethereum' });
  assert.deepEqual(splitToken('ethereum:USDT'), { token: 'USDT', chain: 'ethereum' });
  assert.deepEqual(splitToken('PEPE'), { token: 'PEPE', chain: null });
  assert.deepEqual(splitToken('Shiba Inu'), { token: 'Shiba Inu', chain: null });
  assert.deepEqual(splitToken('the total supply of $UNI token on mainnet'), { token: 'UNI', chain: 'ethereum' });
});

test('decimals are applied and the block is named', async (t) => {
  stubFetch(t, { publicnode: chain({ 'totalSupply()': w(45_000_000_123456n), 'decimals()': w(6), 'symbol()': sym('USDC') }), coingecko: 'down' });
  const r = await supply.run({ token: 'USDC on Ethereum' });
  assert.equal(r.fields.total_supply, 45_000_000.123456);
  assert.equal(r.fields.block, 998);
  assert.match(r.answer, /45,000,000\.123456 USDC on Ethereum/);
});

test('a coin with its own chain comes from CoinGecko, and says so', async (t) => {
  stubFetch(t, { coingecko: [{ id: 'cardano', symbol: 'ada', name: 'Cardano', total_supply: 45e9, last_updated: '2026-12-27T00:00:00Z' }] });
  const r = await supply.run({ token: 'ADA' });
  assert.equal(r.fields.total_supply, 45e9);
  assert.match(r.sources[0].name, /CoinGecko/);
});

test('an unknown token, and a contract that is not a token, give no number', async (t) => {
  stubFetch(t, { publicnode: chain({}) });
  const a = await supply.run({ token: 'NOTATOKEN99' });
  assert.equal('total_supply' in a.fields, false);
  const b = await supply.run({ token: '0x1111111111111111111111111111111111111111 ethereum' });
  assert.equal('total_supply' in b.fields, false);
  assert.match(b.answer, /not a token contract/);
});

test('an address without a chain is looked for on every chain', async (t) => {
  stubFetch(t, { 'base-rpc': chain({ 'totalSupply()': w(7n * 10n ** 18n), 'decimals()': w(18), 'symbol()': sym('ABC') }), http: chain({}) });
  const r = await supply.run({ token: '0x1111111111111111111111111111111111111111' });
  assert.equal(r.fields.total_supply, 7);
  assert.match(r.answer, /Base/);
});

test('a coin with its own chain is not answered with the small copy of it on another chain', async (t) => {
  const calls = stubFetch(t, { coingecko: [{ total_supply: 136_000_000, circulating_supply: 136_000_000, last_updated: '2026-12-27T00:00:00Z' }] });
  for (const token of ['BNB', 'BNB on BSC', 'ETH on Ethereum', 'AVAX']) assert.equal((await supply.run({ token })).fields.total_supply, 136_000_000, token);
  assert.ok(calls.every((c) => c.includes('coingecko')));
});

test('when CoinGecko counts fewer tokens than the contract, other chains are not given as the reason', async (t) => {
  stubFetch(t, { publicnode: chain({ 'totalSupply()': w(1000n * 10n ** 18n), 'decimals()': w(18), 'symbol()': sym('UNI') }), coingecko: [{ total_supply: 880, circulating_supply: 600, last_updated: '2026-12-27T00:00:00Z' }] });
  const r = await supply.run({ token: 'UNI on Ethereum' });
  assert.equal(r.fields.total_supply, 1000);
  assert.match(r.answer, /CoinGecko reports 880.*burned/);
  assert.doesNotMatch(r.answer, /every chain/);
});

test('when CoinGecko cannot be reached, CoinPaprika answers and is named', async (t) => {
  stubFetch(t, { coingecko: 429, '/search': { currencies: [{ id: 'fake-bnb', symbol: 'BNB', rank: 900 }, { id: 'bnb-binance-coin', symbol: 'BNB', rank: 5 }] }, '/tickers/bnb-binance-coin': { total_supply: 131507789, last_updated: '2026-12-28T00:08:05Z' } });
  const r = await supply.run({ token: 'BNB' });
  assert.equal(r.fields.total_supply, 131507789);
  assert.match(r.answer, /CoinPaprika/);
  assert.match(r.sources[0].name, /CoinPaprika/);
});

test('wrapped and staked tokens are known on their chains', () => { for (const [s, c] of [['WBTC', 'ethereum'], ['stETH', 'ethereum'], ['cbBTC', 'base'], ['WMATIC', 'polygon']]) assert.ok(findCoin(s, c)?.at[c], s); });

test('a token issued on several chains defaults to Ethereum when that is where it lives', () => {
  for (const symbol of ['WBTC', 'WETH', 'CBBTC']) assert.equal(Object.keys(findCoin(symbol)!.at)[0], 'ethereum', symbol);
});

test('without a chain, a small wrapped copy on Ethereum is not taken for the whole coin', async (t) => {
  const routes = { publicnode: chain({ 'totalSupply()': w(9_000_000n * 10n ** 9n), 'decimals()': w(9), 'symbol()': sym('TON') }), coingecko: [{ id: 'the-open-network', symbol: 'gram', name: 'Gram', total_supply: 5.3e9, last_updated: '2026-12-28T00:00:00Z' }] };
  stubFetch(t, routes);
  assert.equal((await supply.run({ token: 'TON' })).fields.total_supply, 5.3e9);
  assert.equal((await supply.run({ token: 'TON on Ethereum' })).fields.total_supply, 9_000_000);
});

test('on a test network the supply is not compared with the real coin, and the answer says it is a test token', async (t) => {
  const gecko = [{ id: 'usd-coin', total_supply: 69e9, last_updated: '2026-12-27T00:00:00Z' }];
  stubFetch(t, { 'sepolia-rpc.publicnode': chain({ 'totalSupply()': w(900_000_000_000_000000n), 'decimals()': w(6), 'symbol()': sym('USDC') }), coingecko: gecko });
  const r = await supply.run({ token: 'USDC on Sepolia' });
  assert.equal(r.fields.total_supply, 900_000_000_000);
  assert.doesNotMatch(r.answer, /CoinGecko/);
  assert.match(r.answer, /test network/);
  assert.deepEqual(r.sources.map((s) => s.name).filter((n) => /CoinGecko/.test(n)), []);
  assert.equal(r.checks, undefined);
});
