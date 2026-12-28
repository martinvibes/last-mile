import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { combine, cryptoPrice, median, parseSymbol } from '../src/services/crypto-price.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const kraken = (p: number) => ({ error: [], result: { X: { b: [String(p - 1)], a: [String(p + 1)] } } });
const coinbase = (p: number) => ({ data: { amount: String(p) } });
const book = (p: number) => ({ bid: String(p), ask: String(p) });

test('every common way to write bitcoin gives BTC', () => {
  for (const s of ['BTC', 'btc', '$btc', 'BTC/USD', 'BTC-USD', 'BTCUSDT', 'BTCUSD', 'xbt', 'Bitcoin', ' bitcoin ', 'Bitcoin (BTC)', 'BTC price']) assert.equal(parseSymbol(s), 'BTC', s);
});

test('names, stablecoins and short symbols are kept whole', () => {
  const want = { Ethereum: 'ETH', 'Bitcoin Cash': 'BCH', USDT: 'USDT', usdc: 'USDC', FDUSD: 'FDUSD', 'Shiba Inu': 'SHIB', TON: 'GRAM', S: 'S', dogecoin: 'DOGE', 'USDC/USD': 'USDC' };
  for (const [k, v] of Object.entries(want)) assert.equal(parseSymbol(k), v, k);
});

test('nonsense is refused', () => {
  for (const s of ['???', '/', 'x'.repeat(40)]) assert.throws(() => parseSymbol(s), BadInput, s);
});

test('median takes the middle, or the average of the middle two', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test('one wildly wrong price is dropped and does not move the answer', () => {
  const r = combine([{ name: 'A', price: 100 }, { name: 'B', price: 101 }, { name: 'C', price: 5000 }])!;
  assert.equal(r.price, 100.5);
  assert.deepEqual(r.used, ['A', 'B']);
  assert.deepEqual(r.dropped, ['C']);
});

test('gives the median of the exchanges that answered, and names them', async (t) => {
  stubFetch(t, { kraken: kraken(100), coinbase: coinbase(102), bitstamp: 'down', gemini: book(101) });
  const r = await cryptoPrice.run({ symbol: 'BTC' });
  assert.equal(r.fields.price_usd, 101);
  assert.equal(r.fields.symbol, 'BTC');
  assert.deepEqual(r.sources.map((s) => s.name), ['Kraken', 'Coinbase', 'Gemini']);
  assert.match(r.answer, /101/);
});

test('uses CoinGecko only when fewer than two exchanges list the coin', async (t) => {
  const calls = stubFetch(t, { kraken: { error: ['EQuery:Unknown asset pair'] }, coinbase: 404, bitstamp: 404, gemini: 400, coingecko: { pepe: { usd: 0.0000071 } } });
  const r = await cryptoPrice.run({ symbol: 'PEPE' });
  assert.equal(r.fields.price_usd, 0.0000071);
  assert.match(r.answer, /0\.0000071/);
  assert.ok(calls.some((c) => c.includes('coingecko')));
});

test('an unknown coin is a clear answer with no price', async (t) => {
  stubFetch(t, { kraken: { error: ['EQuery:Unknown asset pair'] }, coinbase: 404, bitstamp: 404, gemini: 400, coingecko: {} });
  const r = await cryptoPrice.run({ symbol: 'ZZZQ' });
  assert.equal('price_usd' in r.fields, false);
  assert.match(r.answer, /ZZZQ/);
});

test('no source reachable is an outage, not "unknown coin"', async (t) => {
  stubFetch(t, { kraken: 'down', coinbase: 'down', bitstamp: 503, gemini: 'down', coingecko: 429 });
  await assert.rejects(cryptoPrice.run({ symbol: 'BTC' }), SourcesDown);
});

test('Bitstamp answering with its whole price list is treated as "not listed"', async (t) => {
  stubFetch(t, { kraken: kraken(10), coinbase: coinbase(10), bitstamp: [book(5000), book(1)], gemini: 404 });
  const r = await cryptoPrice.run({ symbol: 'ABC' });
  assert.equal(r.fields.price_usd, 10);
  assert.deepEqual(r.sources.map((s) => s.name), ['Kraken', 'Coinbase']);
});

test('names of several words are looked up whole, never cut to their first word', () => {
  const want = { 'Bitcoin SV': 'BSV', 'Tether Gold': 'XAUT', 'Ethereum Name Service': 'ENS', 'The Graph': 'GRT', 'price of bitcoin': 'BTC', 'the current price of Ethereum in USD': 'ETH', 'Ripple USD': 'RLUSD', syrupUSDC: 'SYRUPUSDC', 'BTC USD': 'BTC', 'eth usdt': 'ETH', 'Solana price': 'SOL', Hyperliquid: 'HYPE', 'SOL/USD': 'SOL', 'bitcoin (BTC)': 'BTC', 'ETH in US dollars': 'ETH' };
  for (const [k, v] of Object.entries(want)) assert.equal(parseSymbol(k), v, k);
  for (const s of ['Bitcoin Gold', 'Solana Name Service', 'moon rocks today']) assert.throws(() => parseSymbol(s), BadInput, s);
});

test('with two quotes far apart, a third source decides which one is right', async (t) => {
  stubFetch(t, { kraken: kraken(5_000_000), coinbase: coinbase(50_000), bitstamp: [], gemini: 'down', coingecko: { bitcoin: { usd: 50_100 } } });
  const r = await cryptoPrice.run({ symbol: 'BTC' });
  assert.equal(r.fields.price_usd, 50_050);
  assert.deepEqual((r.checks as any).dropped_as_outliers, ['Kraken']);
});

test('no price is given when no two sources agree', async (t) => {
  stubFetch(t, { kraken: kraken(100), coinbase: coinbase(150), bitstamp: book(1000), gemini: 404, coingecko: {} });
  const r = await cryptoPrice.run({ symbol: 'BTC' });
  assert.equal('price_usd' in r.fields, false);
  assert.match(r.answer, /disagree/);
  assert.match(r.answer, /100.*150.*1,000/s);
});

test('a dollar is not a crypto asset', async (t) => {
  const calls = stubFetch(t, {});
  const r = await cryptoPrice.run({ symbol: 'USD' });
  assert.equal('price_usd' in r.fields, false);
  assert.equal(calls.length, 0);
});

test('CoinGecko is asked for the exact coin, not for whatever shares its symbol', async (t) => {
  const calls = stubFetch(t, { kraken: 'down', coinbase: 404, bitstamp: 404, gemini: 404, coingecko: { pepe: { usd: 7 } } });
  await cryptoPrice.run({ symbol: 'PEPE' });
  assert.ok(calls.some((c) => c.includes('ids=pepe')));
});

test('a renamed coin is asked for under its new symbol, then its old one, and both are named', async (t) => {
  const calls = stubFetch(t, { 'pair=GRAMUSD': { error: ['EQuery:Unknown asset pair'] }, 'pair=TONUSD': { error: [], result: { X: { a: ['0.71'], b: ['0.71'] } } }, 'prices/GRAM-USD': 404, 'prices/TON-USD': { data: { amount: '0.71' } }, bitstamp: { bid: '0.71', ask: '0.71' }, gemini: 404 });
  const r = await cryptoPrice.run({ symbol: 'TON' });
  assert.deepEqual([r.fields.symbol, r.fields.price_usd], ['GRAM', 0.71]);
  assert.match(r.answer, /^GRAM \(formerly TON\) is \$0\.71 .*Kraken, Coinbase, Bitstamp/);
  assert.ok(calls.some((c) => c.includes('TONUSD')));
});
