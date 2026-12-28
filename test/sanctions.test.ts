import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOwners, sanctions, screen } from '../src/services/sanctions.ts';
import { BadInput } from '../src/kit/types.ts';

const run = (name: string, owners?: string) => sanctions.run({ name, ...(owners ? { owners } : {}) });

test('listed people and companies are found under common spellings', async () => {
  for (const name of ['Vladimir Putin', 'Putin, Vladimir', 'VLADIMIR PUTIN', 'Vladmir Putin', 'Igor Sechin', 'Sberbank', 'PJSC Sberbank', 'Rosneft', 'Wagner Group', 'Kim Jong Un', 'Ramzan Kadyrov', 'Is Alisher Usmanov sanctioned?', 'Banco Nacional de Cuba', 'Hezbollah', 'Al-Qaida', 'Lazarus Group']) {
    const r = await run(name);
    assert.equal(r.fields.matched, true, `${name}: ${r.answer}`);
    assert.ok((r.fields.match_score as number) >= 0.85, name);
    assert.ok((r.fields.lists as string[]).length > 0, name);
  }
});

test('ordinary companies and people are not flagged', async () => {
  for (const name of ['Siemens AG', 'Apple Inc', 'Apple', 'Microsoft Corporation', 'Toyota Motor Corporation', 'Deutsche Bank', 'Bank', 'Trading Company LLC', 'Marie Curie', 'Greta Thunberg', 'Serena Williams', 'Ada Lovelace', 'Nestlé S.A.', 'Dangote Cement', 'Unilever', 'Telegraph Protocol']) {
    const r = await run(name);
    assert.equal(r.fields.matched, false, `${name}: ${r.answer}`);
    assert.deepEqual(r.fields.lists, []);
  }
});

test('a match is called possible, says where, and gives the date of each list', async () => {
  const r = await run('Igor Sechin');
  assert.match(r.answer, /possible match/i);
  assert.doesNotMatch(r.answer, /is sanctioned/i);
  assert.match(r.answer, /UK/);
  const top = (r.fields.matches as any[])[0];
  assert.match(top.name, /sechin/i);
  assert.ok(top.restricts && top.reference && top.list);
  assert.equal((r.checks as any).list_dates.UK, '2026-12-23');
  const clear = await run('Siemens AG');
  assert.match(clear.answer, /no match/i);
  assert.match(clear.answer, /2026-12/);
});

test('a listing with narrower limits is not described as a full block', async () => {
  const gazprom = screen('Gazprom').find((m) => m.list === 'US-NONSDN');
  assert.ok(gazprom);
  assert.match(gazprom.restricts, /not a full block/);
});

test('owners and shares are read from text or JSON', () => {
  const want = [{ name: 'Igor Sechin', percent: 30 }, { name: 'Gennady Timchenko', percent: 30.5 }];
  assert.deepEqual(parseOwners('Igor Sechin 30%, Gennady Timchenko 30.5%'), want);
  assert.deepEqual(parseOwners('Igor Sechin: 30; Gennady Timchenko: 30.5'), want);
  assert.deepEqual(parseOwners('Igor Sechin (30%) and Gennady Timchenko (30.5%)'), want);
  assert.deepEqual(parseOwners(JSON.stringify([{ name: 'Igor Sechin', percent: 30 }, { name: 'Gennady Timchenko', share: '30.5%' }])), want);
  assert.throws(() => parseOwners('Igor Sechin'), BadInput);
  assert.throws(() => parseOwners('A Person 80%, B Person 40%'), BadInput);
});

test('shares of listed owners are added up, with the US and EU counting exactly half and the UK not', async () => {
  const half = await run('Example Trading Ltd', 'Igor Sechin 25%, Gennady Timchenko 25%, Jane Example 50%');
  assert.deepEqual(half.fields.listed_ownership_pct, { US: 50, UK: 50, EU: 50 });
  assert.deepEqual(half.fields.over_ownership_threshold, { US: true, UK: false, EU: true });
  const more = await run('Example Trading Ltd', 'Igor Sechin 30%, Gennady Timchenko 30%, Jane Example 40%');
  assert.deepEqual(more.fields.over_ownership_threshold, { US: true, UK: true, EU: true });
  assert.match(more.answer, /60%/);
  assert.equal(more.fields.matched, false);
  const none = await run('Example Trading Ltd', 'Jane Example 100%');
  assert.deepEqual(none.fields.over_ownership_threshold, { US: false, UK: false, EU: false });
});

test('a name with no letters we can compare is refused', async () => {
  await assert.rejects(run('???'), BadInput);
});

const best = (n: string) => screen(n)[0]?.score ?? 0;

test('titles, initials, roles and countries around a name do not hide a match', () => {
  for (const n of ['Mr Igor Sechin', 'President Vladimir Putin', 'Vladimir Putin, Russia', 'Vladimir Putin (Russia)', 'Vladimir V. Putin', 'Dr. Bashar al-Assad', 'Igor Sechin, CEO of Rosneft', 'Igor Sechin CEO of Rosneft', 'PUTIN, Vladimir']) assert.ok(best(n) >= 0.95, `${n}: ${best(n)}`);
});

test('common ways of spelling a name are the same name', async () => {
  for (const n of ['Wladimir Putin', 'Vladimir Poutine', 'Usama bin Ladin']) assert.ok(best(n) >= 0.85, `${n}: ${best(n)}`);
  const r = await sanctions.run({ name: 'Hezbollah' });
  assert.ok((r.fields.lists as string[]).some((l) => /US OFAC/.test(l)) && (r.fields.lists as string[]).some((l) => /UK/.test(l)));
});

test('the one distinctive word of a company name is a possible match', async () => {
  const r = await sanctions.run({ name: 'Huawei' });
  assert.equal(r.fields.matched, true);
  assert.match(r.answer, /HUAWEI TECHNOLOGIES/);
  for (const n of ['Apple', 'Shell', 'Delta', 'Oracle', 'Orange', 'Total', 'Visa', 'Sony']) assert.ok(best(n) < 0.85, `${n}: ${best(n)}`);
});

test('only lists that hold the best match are named, not lists of other people with that name', async () => {
  const r = await sanctions.run({ name: 'Hezbollah' });
  const wing = (r.fields.matches as any[]).find((m) => /military wing/i.test(m.name));
  assert.match(wing.list, /^EU/);
  assert.ok(!(r.fields.lists as string[]).some((l) => /^EU/.test(l)), String(r.fields.lists));
  assert.match(r.answer, /other listed name is also close, such as Hizballah Military Wing \(EU\)/);
});

test('a name that is near but not close enough is mentioned', async () => {
  const r = await sanctions.run({ name: 'Zenith Bank' });
  assert.equal(r.fields.matched, false);
  assert.match(r.answer, /nearest listed name is BANK ZENIT/i);
});

test('a country or a question around a name does not hide a match', async () => {
  for (const name of ['Is President Vladimir Putin of Russia sanctioned?', 'Has Igor Sechin been sanctioned?', 'Is Igor Sechin on the OFAC SDN list?', 'Does Igor Sechin appear on any sanctions list?', 'Igor Sechin from Russia', 'Igor Sechin (born 1960)', 'sanctions check for Igor Sechin']) {
    const r = await run(name);
    assert.equal(r.fields.matched, true, `${name}: ${r.answer}`);
    assert.match((r.fields.matches as any[])[0].name, /putin|sechin/i);
  }
  for (const name of ['Bank of America', 'Central Bank of Nigeria', 'Development Bank of Nigeria', 'Government of Canada']) assert.equal((await run(name)).fields.matched, false, name);
});

test('owners are read with their titles too', async () => {
  const r = await sanctions.run({ name: 'Example Holdings', owners: 'Mr Igor Sechin 60%, Jane Doe 40%' });
  assert.equal((r.fields.listed_ownership_pct as any).US, 60);
});

test('a well-known company is not flagged for one word that only looks like a listed one', () => {
  for (const n of ['Tesla', 'Samsung', 'Petrobras', 'Zenith Bank', 'Kraken', 'Dell', 'Titan Company', 'Global Trading LLC', 'Meta']) assert.ok(best(n) < 0.85, `${n}: ${best(n)} ${screen(n)[0]?.name}`);
});

test('a common name inside a longer listed name is not enough', () => {
  for (const n of ['Juan Perez', 'Maria Garcia', 'Mohamed Salah', 'Jose Hernandez']) assert.ok(best(n) < 0.85, `${n}: ${best(n)} ${screen(n)[0]?.name}`);
});
