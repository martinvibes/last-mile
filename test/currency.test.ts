import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { currency, parseAmount, parseCurrency } from '../src/services/currency.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const ecb = { base: 'EUR', date: '2026-12-24', rates: { USD: 1.07, GBP: 0.856, JPY: 173.34, SEK: 11 } };
const er = { result: 'success', time_last_update_unix: 1798329751, rates: { USD: 1, EUR: 0.935, GBP: 0.8, JPY: 162, NGN: 1500, KES: 130 } };
const live = { error: [], result: { ZEURZUSD: { b: ['1.0698'], a: ['1.0702'] }, ZGBPZUSD: { b: ['1.2499'], a: ['1.2501'] }, ZUSDZJPY: { b: ['161.9'], a: ['162.1'] } } };
const ok = { frankfurter: ecb, 'er-api': er, kraken: live };

test('codes, names and signs are understood', () => {
  const want = { USD: 'USD', usd: 'USD', 'US dollars': 'USD', dollar: 'USD', '$': 'USD', '€': 'EUR', euros: 'EUR', Euro: 'EUR', naira: 'NGN', 'Nigerian Naira': 'NGN', '₦': 'NGN', yen: 'JPY', 'British pounds': 'GBP', 'Swiss franc': 'CHF', 'Canadian dollar': 'CAD', 'euro (EUR)': 'EUR' };
  for (const [k, v] of Object.entries(want)) assert.equal(parseCurrency(k), v, k);
  for (const s of ['', '12', 'moon rocks']) assert.throws(() => parseCurrency(s), BadInput, s);
});

test('amounts with commas, signs and words are understood', () => {
  const want = { '1,000': 1000, '$2,500.50': 2500.5, '10k': 10000, '1.5 million': 1500000, '0': 0, '100 USD': 100, '1e3': 1000 };
  for (const [k, v] of Object.entries(want)) assert.equal(parseAmount(k), v, k);
  for (const s of ['-5', 'abc', '1e99', '1.2.3']) assert.throws(() => parseAmount(s), BadInput, s);
});

test('uses the published reference rate, and shows the live market rate beside it', async (t) => {
  stubFetch(t, { ...ok, frankfurter: { ...ecb, date: '2026-12-29' }, kraken: { error: [], result: { ZEURZUSD: { b: ['1.0640'], a: ['1.0644'] } } } });
  const r = await currency.run({ from_currency: 'USD', to_currency: 'EUR', amount: '100' });
  assert.equal(r.fields.converted_amount, 93.4579);
  assert.equal(r.fields.rate, 0.934579);
  assert.match(r.answer, /100 USD is 93\.4579 EUR at the European Central Bank reference rate for 2026-12-29/);
  assert.match(r.answer, /live market.*93\.9673/);
  assert.equal((r.checks as { live_market_rate: number }).live_market_rate, 0.939673);
  assert.equal((r.checks as { difference_pct: number }).difference_pct, 0.545);
  assert.equal(r.sources.length, 2);
  assert.match(r.sources[0].name, /European Central Bank/);
});

test('without the live market the published rate still answers, and with only the live market that one does', async (t) => {
  stubFetch(t, { ...ok, kraken: 'down' });
  const r = await currency.run({ from_currency: 'USD', to_currency: 'EUR', amount: '100' });
  assert.equal(r.fields.converted_amount, 93.4579);
  assert.doesNotMatch(r.answer, /live/);
  forgetAll();
  t.mock.restoreAll();
  stubFetch(t, { frankfurter: 'down', 'er-api': 'down', kraken: live });
  const only = await currency.run({ from_currency: 'EUR', to_currency: 'USD', amount: '100' });
  assert.equal(only.fields.converted_amount, 107);
  assert.match(only.answer, /live market rate/);
  assert.match((only.limits ?? []).join(' '), /could not be reached/);
});

test('a live rate far from the published one is reported as unusual, not as a cross-check', async (t) => {
  stubFetch(t, { ...ok, kraken: { error: [], result: { ZEURZUSD: { b: ['2'], a: ['2'] } } } });
  const r = await currency.run({ from_currency: 'EUR', to_currency: 'USD' });
  assert.equal(r.fields.converted_amount, 1.07);
  assert.match((r.limits ?? []).join(' '), /market/i);
  assert.doesNotMatch(r.answer, /live/);
});

test('other currencies use the official rate, then open.er-api.com', async (t) => {
  stubFetch(t, ok);
  const sek = await currency.run({ from_currency: 'EUR', to_currency: 'SEK', amount: '10' });
  assert.equal(sek.fields.converted_amount, 110);
  const ngn = await currency.run({ from_currency: 'USD', to_currency: 'naira', amount: '2' });
  assert.equal(ngn.fields.converted_amount, 3000);
  assert.match(ngn.sources[0].url, /exchangerate-api/);
});

test('small results keep their digits', async (t) => {
  stubFetch(t, ok);
  const r = await currency.run({ from_currency: 'NGN', to_currency: 'USD', amount: '1' });
  assert.equal(r.fields.converted_amount, 0.000666667);
});

test('an amount written with the currency is used, and the default is 1', async (t) => {
  stubFetch(t, ok);
  assert.equal((await currency.run({ from_currency: '50 EUR', to_currency: 'SEK' })).fields.amount, 50);
  assert.equal((await currency.run({ from_currency: 'EUR', to_currency: 'SEK' })).fields.amount, 1);
});

test('the same currency gives the amount back without asking anyone', async (t) => {
  const calls = stubFetch(t, {});
  assert.equal((await currency.run({ from_currency: 'USD', to_currency: 'usd', amount: '5' })).fields.converted_amount, 5);
  assert.equal(calls.length, 0);
});

test('a real currency nobody publishes is "not covered"; everything down is an outage', async (t) => {
  stubFetch(t, ok);
  const r = await currency.run({ from_currency: 'USD', to_currency: 'KPW' });
  assert.equal('converted_amount' in r.fields, false);
  forgetAll();
  t.mock.restoreAll();
  stubFetch(t, { frankfurter: 'down', 'er-api': 500, kraken: 'down' });
  await assert.rejects(currency.run({ from_currency: 'USD', to_currency: 'EUR' }), SourcesDown);
});

test('a live quote with a wide gap between buy and sell is not used', async (t) => {
  stubFetch(t, { ...ok, 'er-api': 'down', kraken: { error: [], result: { ZEURZUSD: { b: ['1.060'], a: ['1.080'] } } } });
  const r = await currency.run({ from_currency: 'EUR', to_currency: 'USD', amount: '100' });
  assert.equal(r.fields.converted_amount, 107);
  assert.equal(r.checks, undefined);
});

test('decimal commas are read as decimals, and unclear amounts are refused', () => {
  const want = { '0,5': 0.5, '12,50': 12.5, '1.000,50': 1000.5, '1,00,000': 100000, '1,234,567.89': 1234567.89, '1.234.567': 1234567, '1,000': 1000 };
  for (const [k, v] of Object.entries(want)) assert.equal(parseAmount(k), v, k);
  for (const s of ['1,0000', '1,2,3', '1,000,5']) assert.throws(() => parseAmount(s), BadInput, s);
});

test('an amount may carry any currency code, and K in KRW is not a thousand', async (t) => {
  for (const s of ['100 CAD', '100 CHF', '100KRW', 'NGN 100', '₹100']) assert.equal(parseAmount(s), 100, s);
  stubFetch(t, ok);
  const r = await currency.run({ from_currency: '100 KES', to_currency: 'USD' });
  assert.equal(r.fields.amount, 100);
  assert.equal(r.fields.from_currency, 'KES');
});

test('when the official rate is days old and a newer daily rate is known, the newer one is used', async (t) => {
  stubFetch(t, { frankfurter: { ...ecb, date: '2026-12-20' }, 'er-api': { ...er, rates: { ...er.rates, JPY: 163 } }, kraken: 'down' });
  const r = await currency.run({ from_currency: 'USD', to_currency: 'JPY', amount: '1' });
  assert.equal(r.fields.converted_amount, 163);
});

test('the central bank rate stays in use over a weekend or a holiday, when the other table is a few days newer', async (t) => {
  for (const date of ['2026-12-25', '2026-12-22']) {
    forgetAll();
    t.mock.restoreAll();
    stubFetch(t, { frankfurter: { ...ecb, date }, 'er-api': { ...er, rates: { ...er.rates, EUR: 0.95 } }, kraken: 'down' });
    const r = await currency.run({ from_currency: 'USD', to_currency: 'EUR', amount: '100' });
    assert.equal(r.fields.converted_amount, 93.4579, date);
    assert.match(r.answer, new RegExp(`European Central Bank reference rate for ${date}`));
  }
});
