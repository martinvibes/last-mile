import { barAway } from '../src/front/bar.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, type Result } from '../src/page.ts';
import { services } from '../src/services/index.ts';
import { groups } from '../src/front/words.ts';
import { questions, problem, sourceLinks } from '../src/front/questions.ts';

const result = (service: string, more: Partial<Result> = {}): Result => ({ service, right: 20, of: 20, impossible_questions_right: 3, impossible_questions: 3, compared_with: 'a second source', tested_at: '2026-12-30T10:00:00Z', file: `2026-12-30-${service}.json`, ...more });
const q = (label: string) => questions.find((x) => x.label === label)!;

test('the front page names every service once, with its question, a live example and its setup file', () => {
  assert.deepEqual(groups.flatMap((g) => g.services.map((s) => s.id)).sort(), services.map((s) => s.id).sort());
  const html = page(services, new Map());
  for (const s of groups.flatMap((g) => g.services)) {
    assert.ok(html.includes(`>${s.name}</button>`), s.id);
    assert.ok(html.includes(s.question.replace(/'/g, '&#39;')) || html.includes(s.question), s.id);
    assert.ok(html.includes(`href="/yaml/${s.id}.yaml"`), s.id);
    assert.ok(html.includes(`href="/v1/${s.id}?`), s.id);
  }
});

test('the front page adds up the test results and shows every miss', () => {
  const html = page(services, new Map([['cve', result('cve', { right: 19 })], ['dns', result('dns')], ['ssl', result('ssl', { impossible_questions_right: 2 })]]));
  assert.match(html, /60 questions/);
  assert.match(html, /59 matched/);
  assert.match(html, /9 questions that have no true answer/);
  assert.match(html, /8 of them were refused/);
  assert.equal(html.match(/class="tick"/g)?.length, 59);
  assert.equal(html.match(/class="tick miss"/g)?.length, 1);
  assert.match(html, /href="\/evidence\/2026-12-30-cve\.json"/);
});

test('without test results the front page claims none', () => {
  assert.doesNotMatch(page(services, new Map()), /class="tick|matched/);
});

test('text from a result file cannot add markup to the front page', () => {
  assert.doesNotMatch(page(services, new Map([['cve', result('cve', { compared_with: '<img src=x>', file: '"><script>alert(1)</script>' })]])), /<img|<script>alert/);
});

test('the front page keeps the notices its sources ask for', () => {
  const html = page(services, new Map());
  for (const s of ['MET Norway (CC BY 4.0)', 'GeoNames (CC BY 4.0)', 'World Bank (CC BY 4.0)', 'uses the NVD API but is not endorsed or certified by the NVD', 'European Central Bank', 'CoinGecko']) assert.ok(html.includes(s), s);
});

test('each question on the front page asks one of our services, with what it needs', () => {
  for (const x of questions) {
    const s = services.find((y) => y.id === x.service)!;
    const sent = x.inputs(x.value);
    for (const p of s.params.filter((y) => y.required)) assert.ok(sent[p.name], `${x.label}: ${p.name}`);
    for (const k of Object.keys(sent)) assert.ok(s.params.some((p) => p.name === k), `${x.label}: ${k}`);
  }
});

test('a sanctions verdict says yes, possible or no as the service does', () => {
  const v = q('Sanctions').verdict;
  const lists = ['US OFAC Specially Designated Nationals (SDN) list', 'UK sanctions list', 'EU consolidated financial sanctions list'];
  assert.equal(v({ matched: true, answer: 'Yes, the name "Garantex" is on the US…', lists }), 'Yes, on the US, UK and EU lists.');
  assert.equal(v({ matched: true, answer: 'Yes, the name "X" is on the UN…', lists: ['UN Security Council consolidated list'] }), 'Yes, on the UN list.');
  assert.equal(v({ matched: true, answer: 'Possible match: "Igor Setchin" is close to Igor SECHIN…', lists }), 'Possibly. Compare the details.');
  assert.equal(v({ matched: false, answer: 'No, the name "Apple" is not on…' }), 'No, not on the US, UK, EU or UN lists.');
  assert.equal(v({ answer: 'Something else.' }), undefined);
});

test('a company verdict is only given for an exact, active match', () => {
  const v = q('Company').verdict, r = { legal_name: 'Siemens Aktiengesellschaft', active: true, name_match: 'exact' };
  assert.equal(v({ company_register: r }), 'Yes. Siemens Aktiengesellschaft, active.');
  assert.equal(v({ company_register: { ...r, name_match: 'similar' } }), undefined);
  assert.equal(v({ company_register: { ...r, active: false } }), undefined);
  assert.equal(v({ vendor: 'Zzyqx' }), undefined);
});

test('a rain verdict follows the amount, and does not call snow rain', () => {
  const v = q('Weather').verdict;
  assert.equal(v({ precipitation_mm: 3.9, temp_min_c: 27, window_hours: 24 }), 'Yes, 3.9 mm in the next 24 hours.');
  assert.equal(v({ precipitation_mm: 0, temp_min_c: 9, window_hours: 24 }), 'No, it stays dry for the next 24 hours.');
  assert.equal(v({ precipitation_mm: 2, temp_min_c: -4, window_hours: 24 }), '2 mm of rain or snow in the next 24 hours.');
  assert.equal(v({ location: 'Narnia' }), 'It won’t guess.');
});

test('price, severity and temperature verdicts give the number, or say there is none', () => {
  assert.equal(q('Coin price').verdict({ price_usd: 48946.122 }), '$48,946.12');
  assert.equal(q('Coin price').verdict({ price_usd: 0.00001234 }), '$0.00001234');
  assert.equal(q('Coin price').verdict({ symbol: 'ZZQX' }), 'It won’t guess.');
  assert.equal(q('Vulnerability').verdict({ cvss_score: 10, severity: 'CRITICAL' }), '10 out of 10, critical.');
  assert.equal(q('Vulnerability').verdict({ found: false }), 'It won’t guess.');
  assert.equal(q('Trick question').verdict({ temperature_c: 24.3 }), '24.3 °C');
  assert.equal(q('Trick question').verdict({ location: 'Narnia' }), 'It won’t guess.');
});

test('a failed question says what to do next', () => {
  assert.equal(problem(400, { error: "Missing 'name': Name of the person." }), "Missing 'name': Name of the person.");
  assert.match(problem(429, {}), /wait a minute/i);
  assert.match(problem(503, { error: 'x' }), /sources did not answer/i);
  assert.match(problem(0, undefined), /try again/i);
});

test('sources are listed once each, with web addresses only and the time each was read', () => {
  assert.deepEqual(sourceLinks({ sources: [
    { name: 'Kraken', url: 'https://api.kraken.com/x', read_at: '2026-12-30T14:27:12Z' },
    { name: 'Kraken', url: 'https://api.kraken.com/x', read_at: '2026-12-30T14:27:12Z' },
    { name: 'UK sanctions list', url: 'https://www.gov.uk/x', read_at: '2026-12-27T00:00:00Z' },
    { name: 'Bad', url: 'javascript:alert(1)', read_at: 'soon' },
  ] }, new Date('2026-12-30T20:00:00Z')), [
    { name: 'Kraken', url: 'https://api.kraken.com/x', read: '14:27 UTC' },
    { name: 'UK sanctions list', url: 'https://www.gov.uk/x', read: '27 Dec 2026' },
    { name: 'Bad', url: undefined, read: '' },
  ]);
  assert.deepEqual(sourceLinks({}, new Date()), []);
});

test('the menu bar leaves while you read down and comes back when you scroll up', () => {
  assert.equal(barAway(false, 300, 340), true, 'reading down');
  assert.equal(barAway(true, 340, 300), false, 'scrolling up');
  assert.equal(barAway(true, 340, 338), true, 'a two-pixel wobble changes nothing');
  assert.equal(barAway(false, 340, 343), false, 'a small move down changes nothing');
  assert.equal(barAway(true, 90, 100), false, 'near the top it is always there');
});
