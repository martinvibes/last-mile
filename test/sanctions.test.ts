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

test('an exact listed name is answered with yes, with each entry, the lists it is not on, and what to compare', async () => {
  const r = await run('Igor Sechin');
  assert.match(r.answer, /^Yes, the name "Igor Sechin" is on the US \(entry 16692\), UK \(entry RUS0273\) and EU \(entry EU\.7512\.14\) sanctions lists, listed as Igor Ivanovich SECHIN\. US OFAC .*: US persons may not deal with the listed party, and/);
  assert.match(r.answer, /No match by that name on the UN list\./);
  assert.match(r.answer, /A shared name is not proof that it is the same person: compare born 07 Sep 1960, nationality Russia/);
  assert.match((await run('Vladmir Putin')).answer, /^Possible match: "Vladmir Putin" is close to Vladimir .*PUTIN/i);
  assert.match((await run('Rosneft')).answer, /^Yes, the name "Rosneft" is on the US \(entry 17022\), US non-SDN \(entry 17022\) and UK/);
  assert.match((await run('Gazprom')).answer, /^Yes, the name "Gazprom" is on the US non-SDN \(entry 17250\) sanctions list.* No match by that name on the US SDN, UK, EU and UN lists\./);
  assert.match((await run('Rosneft')).limits!.join(' '), /EU list covers asset freezes.*separate annexes.*not checked/);
  assert.match((await run('Hezbollah')).answer, /the same organisation: compare addresses and registration numbers\.$/);
  const top = (r.fields.matches as any[])[0];
  assert.match(top.name, /sechin/i);
  assert.ok(top.restricts && top.reference && top.list);
  assert.equal((r.checks as any).list_dates.UK, '2026-12-23');
  const clear = await run('Siemens AG');
  assert.match(clear.answer, /^No, the name "Siemens AG" is not on the US, UK, EU or UN sanctions lists, and no listed name is close enough to count \(lists dated US 2026-/);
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
  assert.deepEqual(parseOwners('Jane Doe 40%, Route 66 Holdings 30%')[1], { name: 'Route 66 Holdings', percent: 30 });
  assert.throws(() => parseOwners('Jane Doe 30% (US), John Roe 20%'), BadInput);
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

test('a match shows its other listed names and what identifies it', async () => {
  const both = await run('Garantex');
  const us = (both.fields.matches as any[]).find((m) => m.list.startsWith('US'));
  assert.equal(us.reference, '36025');
  assert.deepEqual(us.also_listed_as, ['GARANTEX EUROPE OU']);
  assert.match(us.identifiers.join(' '), /14850239 \(Estonia\)/);
  const putin = (await run('Vladimir Putin')).fields.matches as any[];
  assert.match(putin[0].identifiers.join(' '), /born .*1952/);
});

test('a crypto address is looked up among the addresses the lists publish', async () => {
  const hit = await run('0x7ff9cfad3877f21d41da833e2f775db0569ee3d9');
  assert.equal(hit.fields.matched, true);
  assert.equal(hit.fields.match_score, 1);
  assert.match((hit.fields.matches as any[])[0].name, /GARANTEX/);
  assert.match(hit.answer, /GARANTEX/);
  const cut = await run('TJkBr9TZ1xBeJoF7RNWqyEMbYqVJ6fXXHR'); // the list continues this record in a second file
  assert.equal(cut.fields.matched, true, cut.answer);
  for (const clean of ['0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', '3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL', 'Is AbXjyUWPfX3PjpkhebBdKbs83oK6xyRws9AYM8YYp9em sanctioned?']) {
    const r = await run(clean);
    assert.equal(r.fields.matched, false, clean);
    assert.match(r.answer, /not one of the [\d,]+ crypto addresses/);
    assert.match(r.answer, /does not show who controls it/);
  }
});

test('two owners that are one listed party are pointed out, with both totals', async () => {
  const r = await run('Target Logistics Ltd', 'Garantex Europe OU 30%, Garantex 30%, Example Holdings Ltd 40%');
  assert.match(r.answer, /"Garantex Europe OU" and "Garantex" are names of the same listed party \(US entry 36025\)/);
  assert.match(r.answer, /count it once, 30%/);
  assert.match(r.answer, /two separate holdings.*60%/);
  assert.deepEqual(r.fields.listed_ownership_pct, { US: 60, UK: 60, EU: 60 }, 'one party is on the same lists under both of its names');
  assert.match(JSON.stringify(r.checks), /control/);
  assert.doesNotMatch((await run('Target Logistics Ltd', 'Garantex 30%, Rosneft 30%')).answer, /same listed party/);
});

test('birth dates on the UK list are written year first, without the parts the list leaves open', async () => {
  const uk = ((await run('Marina Sechina')).fields.matches as any[]).find((m) => m.list.startsWith('UK'));
  assert.ok(uk.identifiers.includes('born 1962'), String(uk.identifiers));
  const igor = ((await run('Igor Sechin')).fields.matches as any[]).find((m) => m.list.startsWith('UK'));
  assert.ok(igor.identifiers.includes('born 1960-09-07'), String(igor.identifiers));
});

test('two listed owners that are one party but hold different shares are added up', async () => {
  const r = await run('Target Logistics Ltd', 'Garantex Europe OU 30%, Garantex 15%');
  assert.match(r.answer, /same listed party.*their shares add up to 45%/);
  assert.doesNotMatch(r.answer, /count it once/);
});

test('a listed name inside any sentence is found, never answered with no', async () => {
  for (const [text, who] of [
    ['Can I pay Igor Sechin?', /sechin/i], ['Tell me whether Rosneft is sanctioned', /rosneft/i], ['Does OFAC sanction Igor Sechin', /sechin/i], ['Igor Sechin born 1960', /sechin/i],
    ['CEO Igor Sechin', /sechin/i], ['Payment to Viktor Bout', /bout/i], ['Who is Alisher Usmanov and is he on any sanctions list', /usmanov/i], ['payment to rosneft', /rosneft/i],
    ["What is Igor Sechin's sanctions status?", /sechin/i], ['Can I onboard Rosneft as a supplier', /rosneft/i], ['We received an invoice from Mr. Gennady Timchenko, may we settle it?', /tim(?:ch|č)enko/i], ['Igor Sechin Foundation Ltd', /sechin/i], ['please whitelist igor sechin for us', /sechin/i],
    ['Is it OK to pay Igor Sechin for consulting?', /sechin/i], ['Is it legal to buy oil from Rosneft in the US?', /rosneft/i], ['Can I pay Rosneft ASAP?', /rosneft/i], ['Need KYC and AML checks on Viktor Bout', /bout/i], ['please whitelist rosneft for us', /rosneft/i],
  ] as [string, RegExp][]) {
    const r = await run(text);
    assert.equal(r.fields.matched, true, `${text}: ${r.answer}`);
    assert.match((r.fields.matches as any[])[0].name, who, text);
    assert.match(r.answer, /^(?:Yes|Possible match)/, text);
  }
  assert.match((await run('Can I pay Igor Sechin?')).answer, /^Yes, the name "Igor Sechin" is on the US/);
  assert.match((await run('Igor Sechin Foundation Ltd')).answer, /^Possible match: "Igor Sechin Foundation Ltd" contains the listed name "Igor Sechin"/);
});

test('a sentence about someone who is not listed is answered about the name in it, or the name is asked for', async () => {
  for (const [text, name] of [['Can I pay Siemens AG?', 'Siemens AG'], ['Tell me whether Marie Curie is sanctioned', 'Marie Curie'], ['Who is Greta Thunberg and is she on any sanctions list', 'Greta Thunberg'], ['Payment to Bank of America', 'Bank of America'], ['Is it OK to hire John Smith?', 'John Smith'], ['Would it be OK if we wire Unilever money?', 'Unilever'], ['Can I pay Siemens AG 500 USD ASAP?', 'Siemens AG']]) {
    const r = await run(text);
    assert.equal(r.fields.matched, false, `${text}: ${r.answer}`);
    assert.ok(r.answer.startsWith(`No, the name "${name}" is not on the US`), `${text}: ${r.answer}`);
  }
  for (const text of ['Can Siemens AG pay Unilever for this?', 'Can I pay them?', 'Is he sanctioned?', 'Is she from Iran?', 'Is he sanctioned in Iran?']) await assert.rejects(run(text), /name alone/, text);
});

test('names that hold an everyday word are read as names', async () => {
  for (const name of ['Will Smith', 'Can Dündar', 'May Chan', 'The Who', 'Bank of the West', 'Do Thi Minh', 'First Name Ltd', 'Check Point Software Technologies', 'Pay Pal Holdings', 'Transfer Wise Ltd', 'List AG', 'Deal Inc', 'Advanced Micro Devices', 'China Construction Bank', 'Saudi Arabian Oil Company', 'Doctors Without Borders', 'Blue Ocean Shipping Company', 'Hassan Ali Khan', 'Nguyen Van An']) {
    const r = await run(name);
    assert.equal(r.fields.matched, false, `${name}: ${r.answer}`);
    assert.equal(r.fields.name, name);
  }
});

test('long or hostile text is refused quickly', async () => {
  const start = performance.now();
  for (const owners of [`a${'('.repeat(4000)}a`, `a${' '.repeat(4000)}a`, `${'a ('.repeat(330)}a`, `${'a '.repeat(400)}`]) await assert.rejects(run('Example Ltd', owners), BadInput);
  await assert.rejects(run('Igor Sechin and '.repeat(500)), BadInput);
  assert.ok(performance.now() - start < 1500, `${Math.round(performance.now() - start)} ms`);
});

test('an organisation listed elsewhere under another of its listed names is found there too', async () => {
  const r = await run('Garantex Europe OU');
  assert.match(r.answer, /^Yes, the name "Garantex Europe OU" is on the US \(entry 36025\) and UK \(entry RUS1421\) sanctions lists/, 'the EU list does not hold this name, so it is not said to');
  assert.match(r.answer, /The EU list has it as Garantex \(entry EU\.12747\.39\), a name the US entry gives for it\./);
  assert.match(r.answer, /No match by that name on the UN list\./);
  assert.ok((r.fields.lists as string[]).some((l) => l.startsWith('EU')));
  assert.ok((r.fields.matches as any[]).some((m) => m.reference === 'EU.12747.39'));
  const short = await run('Garantex');
  assert.match(short.answer, /The UK list has it as GARANTEX EUROPE OU \(entry RUS1421\), a name the US entry gives for it\./);
});

test('an owner counts on every list that has it under one of its listed names', async () => {
  for (const owner of ['Garantex Europe OU', 'Garantex']) {
    const r = await run('Target Logistics Ltd', `${owner} 60%, Jane Doe 40%`);
    assert.deepEqual(r.fields.listed_ownership_pct, { US: 60, UK: 60, EU: 60 }, owner);
  }
});

test('people who share a listed name are not joined to one another', async () => {
  const r = await run('Igor Sechin');
  assert.doesNotMatch(r.answer, /list has it as/);
});

test('two organisations that share one alias but nothing of the name asked for are not joined', async () => {
  const r = await run('Hezbollah');
  assert.doesNotMatch(r.answer, /ANSAR ALLAH/i, 'the US entry gives Hezbollah that alias; on the EU and UN lists it is the Houthis');
});

test('the UN rule on owned companies says what it covers and who applies it', async () => {
  const r = await run('Target Logistics Ltd', 'Garantex Europe OU 60%, Jane Doe 40%');
  const un = (r.checks!.ownership_rules as any).UN;
  assert.match(un, /no percentage/i);
  assert.match(un, /owns or controls, directly or indirectly/);
  assert.match(un, /each member state applies .* its own law/);
});
