import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unemployment } from '../src/services/unemployment.ts';
import { BadInput } from '../src/kit/types.ts';

const data = JSON.parse(readFileSync('data/unemployment.json', 'utf8'));
const ask = (country: string, year = '', indicator = 'unemployment rate') => unemployment.run({ country, year, indicator });

test('the same country is found by name and by code', async () => {
  for (const c of ['Nigeria', 'NG', 'NGA', 'nigeria ']) {
    const r = await ask(c, '2020');
    assert.equal(r.fields.rate_pct, data.areas.NGA.rates['2020'], c);
    assert.equal(r.fields.country_code, 'NGA');
  }
  assert.equal((await ask('South Korea', '2020')).fields.country_code, 'KOR');
  assert.equal((await ask('USA', '2020')).fields.country_code, 'USA');
});

test('no year means the latest year, and the answer says which', async () => {
  const last = Object.keys(data.areas.DEU.rates).sort().at(-1)!;
  for (const y of ['', 'latest']) {
    const r = await ask('Germany', y);
    assert.equal(r.fields.year, Number(last));
    assert.equal(r.fields.rate_pct, data.areas.DEU.rates[last]);
    assert.match(r.answer, new RegExp(`Germany.*${last}`));
  }
});

test('a year with no figure gives none, and names the nearest years that have one', async () => {
  const r = await ask('Nigeria', '1965');
  assert.equal('rate_pct' in r.fields, false);
  assert.match(r.answer, /1965/);
  assert.match(r.answer, /1991/);
  assert.equal('rate_pct' in (await ask('Nigeria', '2090')).fields, false);
});

test('other indicators, and narrower kinds of unemployment, are not answered with the total', async () => {
  for (const i of ['inflation', 'GDP growth', 'youth unemployment rate', 'female unemployment', 'long-term unemployment']) {
    const r = await ask('Nigeria', '2020', i);
    assert.equal('rate_pct' in r.fields, false, i);
    assert.match(r.answer, /not covered|does not cover/, i);
  }
  for (const i of ['Unemployment', 'SL.UEM.TOTL.ZS', 'unemployment_rate', '']) assert.ok('rate_pct' in (await ask('Nigeria', '2020', i)).fields, i);
});

test('a country without figures, and a name that is not a country, are told apart', async () => {
  assert.match((await ask('Monaco')).answer, /no unemployment.*Monaco/i);
  assert.match((await ask('Taiwan')).answer, /no unemployment.*Taiwan/i);
  assert.match((await ask('Narnia')).answer, /No country called/);
});

test('world and regional totals work', async () => {
  assert.equal((await ask('World', '2020')).fields.rate_pct, data.areas.WLD.rates['2020']);
  assert.equal((await ask('EU', '2020')).fields.country_code, 'EUU');
  assert.equal((await ask('Sub-Saharan Africa', '2020')).fields.country_code, 'SSF');
});

test('part of a country is answered for the whole country, and says so', async () => {
  assert.match((await ask('Scotland', '2020')).limits!.join(' '), /United Kingdom as a whole/);
});

test('a year that is not a year is refused', async () => {
  await assert.rejects(ask('Nigeria', 'soon'), BadInput);
});

test('a month is read as its year, and more country names are known', async () => {
  assert.equal((await unemployment.run({ country: 'Nigeria', year: '2023-12' })).fields.year, 2023);
  for (const country of ['Palestine', 'Macau', 'Congo', 'OECD', 'Hong Kong SAR']) assert.equal(typeof (await unemployment.run({ country })).fields.rate_pct, 'number', country);
});

test('the reply gives the figure for the year asked and no other figure, and names the indicator in words', async () => {
  const r = await ask('Germany', '2023');
  assert.equal(r.answer, `The unemployment rate in Germany in 2023 was ${data.areas.DEU.rates['2023']}% of the labour force (World Bank series SL.UEM.TOTL.ZS, an ILO modelled estimate).`);
  assert.doesNotMatch(JSON.stringify([r.fields, r.checks]), /previous/);
  assert.deepEqual([r.fields.indicator, r.fields.series_code], ['unemployment, total (% of total labour force, ILO modelled estimate)', 'SL.UEM.TOTL.ZS']);
});

test('claims, benefits and other counts that only mention unemployment are not answered with the rate', async () => {
  for (const i of ['initial jobless claims', 'U-6 unemployment rate', 'black unemployment rate', 'unemployment benefits', 'unemployment insurance claims', 'change in unemployment', 'graduate unemployment', 'number of unemployed', 'unemployment duration']) {
    const r = await ask('United States', '2020', i);
    assert.equal('rate_pct' in r.fields, false, i);
    assert.match(r.answer, /not covered/, i);
  }
  for (const i of ['unemployment rate, total (% of total labor force) (modeled ILO estimate)', 'jobless rate', 'the national unemployment rate', 'annual unemployment rate in the United States for 2020', 'overall unemployment', 'unemployment_rate_pct', 'US unemployment rate', 'SL.UEM.TOTL.ZS unemployment rate']) assert.ok('rate_pct' in (await ask('United States', '2020', i)).fields, i);
});
