import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { BadInput, SourcesDown, type Service } from '../src/kit/types.ts';

const echo: Service = {
  id: 'echo', intent: 'ECHO', title: 'Echo', description: 'Says it back.',
  params: [
    { name: 'word', type: 'string', required: true, description: 'A word.', aliases: ['q'] },
    { name: 'times', type: 'integer', required: false, description: 'How often.' },
  ],
  example: { word: 'hi' },
  async run(q) {
    if (q.word === 'bad') throw new BadInput('That is not a word.');
    if (q.word === 'down') throw new SourcesDown('The dictionary is down.');
    if (q.word === 'bug') throw new Error('secret detail');
    return {
      limits: ['none'], checks: { length: q.word.length },
      sources: [{ name: 'Test', url: 'https://example.com', read_at: '2026-12-27T00:00:00Z' }],
      as_of: '2026-12-27T00:00:00Z', answer: `You said ${q.word}.`,
      fields: { said: q.word, times: q.times, gone: null, missing: undefined, no: false, zero: 0 },
    };
  },
};
const get = (app: (r: Request) => Promise<Response>, path: string, init?: RequestInit) =>
  app(new Request(`http://local${path}`, init));

test('an unknown address gives 404', async () => {
  assert.equal((await get(createApp([echo]), '/v1/nope')).status, 404);
});

test('fields come first, then answer, as_of, sources, checks, limits', async () => {
  const res = await get(createApp([echo]), '/v1/echo?word=hi');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /application\/json/);
  assert.deepEqual(Object.keys(JSON.parse(await res.text())),
    ['said', 'no', 'zero', 'answer', 'as_of', 'sources', 'checks', 'limits']);
});

test('null and undefined fields are left out, false and 0 are kept', async () => {
  const body = await (await get(createApp([echo]), '/v1/echo?word=hi')).json();
  assert.equal('gone' in body, false);
  assert.equal('missing' in body, false);
  assert.equal(body.no, false);
  assert.equal(body.zero, 0);
});

test('a missing required input gives 400 with an example', async () => {
  const res = await get(createApp([echo]), '/v1/echo');
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /word/);
  assert.equal(body.example, '/v1/echo?word=hi');
});

test('unreadable input gives 400, sources down gives 503', async () => {
  const app = createApp([echo]);
  assert.equal((await get(app, '/v1/echo?word=bad')).status, 400);
  const down = await get(app, '/v1/echo?word=down');
  assert.equal(down.status, 503);
  assert.match((await down.json()).error, /dictionary is down/);
});

test('a bug gives 500 without leaking the detail', async (t) => {
  t.mock.method(console, 'error', () => {});
  const res = await get(createApp([echo]), '/v1/echo?word=bug');
  assert.equal(res.status, 500);
  assert.doesNotMatch(await res.text(), /secret detail/);
});

test('POST JSON, other names and other letter case work like a normal request', async () => {
  const app = createApp([echo]);
  const post = await get(app, '/v1/echo', { method: 'POST', body: JSON.stringify({ word: 'hi', times: 3 }), headers: { 'content-type': 'application/json' } });
  const body = await post.json();
  assert.equal(body.said, 'hi');
  assert.equal(body.times, '3');
  assert.equal((await (await get(app, '/v1/echo?q=hi')).json()).said, 'hi');
  assert.equal((await (await get(app, '/v1/echo?WORD=hi')).json()).said, 'hi');
});

test('broken JSON gives 400', async () => {
  const res = await get(createApp([echo]), '/v1/echo', { method: 'POST', body: '{oops' });
  assert.equal(res.status, 400);
});

test('an oversized input gives 400', async () => {
  assert.equal((await get(createApp([echo]), `/v1/echo?word=${'a'.repeat(20_001)}`)).status, 400);
});

test('more than the allowed requests a minute gives 429, and it clears', async () => {
  let now = 0;
  const app = createApp([echo], { perMinute: 3, now: () => now });
  const hit = (ip: string) => get(app, '/v1/echo?word=hi', { headers: { 'x-forwarded-for': ip } });
  for (let i = 0; i < 3; i++) assert.equal((await hit('1.1.1.1')).status, 200);
  assert.equal((await hit('1.1.1.1')).status, 429);
  assert.equal((await hit('2.2.2.2')).status, 200);
  now = 61_000;
  assert.equal((await hit('1.1.1.1')).status, 200);
});

test('a service that hangs is stopped and gives 503', async () => {
  const slow: Service = { ...echo, id: 'slow', run: () => new Promise(() => {}) };
  assert.equal((await get(createApp([slow], { stopAfterMs: 20 }), '/v1/slow?word=x')).status, 503);
});

test('/health lists every service', async () => {
  const body = await (await get(createApp([echo]), '/health')).json();
  assert.equal(body.ok, true);
  assert.deepEqual(body.services, [{ id: 'echo', intent: 'ECHO', example: '/v1/echo?word=hi' }]);
});

test('long fields come after the answer, so the answer is near the top', async () => {
  const long: Service = { ...echo, async run() { return { fields: { score: 9.8, description: 'x'.repeat(900), references: ['a', 'b'] }, answer: 'The score is 9.8.', sources: [] }; } };
  const keys = Object.keys(await (await get(createApp([long]), '/v1/echo?word=hi')).json());
  assert.deepEqual(keys, ['score', 'answer', 'sources', 'description', 'references']);
});

test('a service can have its own lower limit', async () => {
  const app = createApp([{ ...echo, perMinute: 1 }], { now: () => 0 });
  assert.equal((await get(app, '/v1/echo?word=hi')).status, 200);
  assert.equal((await get(app, '/v1/echo?word=hi')).status, 429);
});

test('empty limits and checks are left out', async () => {
  const bare: Service = { ...echo, async run() { return { fields: { a: 1 }, answer: 'x', sources: [], limits: [], checks: {} }; } };
  assert.deepEqual(Object.keys(await (await get(createApp([bare]), '/v1/echo?word=hi')).json()), ['a', 'answer', 'sources']);
});

test("what Telegraph's node asks is logged, short, and never a private document", async () => {
  const lines: string[] = [], log = (s: string) => void lines.push(s);
  const node = { 'user-agent': 'Go-http-client/1.1' };
  const app = createApp([echo, { ...echo, id: 'bill', documents: true }], { log });
  await get(app, '/v1/echo?word=hi', { headers: node });
  await get(app, '/v1/echo', { method: 'POST', headers: node, body: JSON.stringify({ word: 'x'.repeat(200), other: 'y'.repeat(5000) }) });
  await get(app, '/v1/echo?wrong=1', { headers: node });
  await get(app, '/v1/bill?word=secret', { headers: node });
  await get(app, '/v1/echo?word=private', { headers: { 'user-agent': 'curl/8' } });
  const seen = lines.map((l) => JSON.parse(l));
  assert.deepEqual(seen.map((l) => [l.asked, l.status]), [['echo', 200], ['echo', 200], ['echo', 400]]);
  assert.equal(seen[0].with, '?word=hi');
  assert.equal(seen[0].said, 'You said hi.');
  assert.match(seen[2].said, /^Missing 'word'/);
  assert.ok(lines.every((l) => l.length < 2500));
});

test('an input the service does not take is named in the limits, so nobody thinks it was used', async () => {
  const limits = async (path: string, init?: RequestInit) => (await (await get(createApp([echo]), path, init)).json()).limits;
  assert.deepEqual(await limits('/v1/echo?word=hi&date=1985-05-01&Times=2'), ['The input "date" was not used. This service takes: word, times.', 'none']);
  assert.deepEqual(await limits('/v1/echo', { method: 'POST', body: JSON.stringify({ q: 'hi', date: '1985', year: 1985 }) }), ['The inputs "date" and "year" were not used. This service takes: word, times.', 'none']);
  assert.deepEqual(await limits('/v1/echo?q=hi&TIMES=2&date='), ['none']);
  assert.doesNotMatch(JSON.stringify(await limits(`/v1/echo?word=hi&${'x'.repeat(500)}=1`)), /x{50}/);
});
