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
