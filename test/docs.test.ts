import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { docs } from '../src/docs.ts';
import { llms, openapi } from '../src/machine.ts';
import { samples } from '../src/front/samples.ts';
import { page } from '../src/page.ts';
import { createApp } from '../src/router.ts';
import { services } from '../src/services/index.ts';
import { allReturns } from '../src/services/returns.ts';
import { groups } from '../src/front/words.ts';
import { inventory, type Row } from '../entry/inventory.ts';

const rows = inventory(), html = docs(rows);
const text = (h: string) => h.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const section = (id: string, h = html) => { const at = h.indexOf(`<section class="one" id="${id}"`); assert.ok(at >= 0, id); return h.slice(at, h.indexOf('</section>', at)); };

test('the docs explain every service: what to send, what comes back and what it does not do', () => {
  for (const r of rows) {
    const part = section(r.id), said = text(part);
    for (const p of r.service.params) assert.ok(said.includes(p.name) && said.includes(p.description), `${r.id} ${p.name}`);
    for (const [name, [, what]] of Object.entries(allReturns(r.id))) assert.ok(said.includes(name) && said.includes(what), `${r.id} ${name}`);
    for (const l of r.limits) assert.ok(said.includes(l), `${r.id}: ${l}`);
    assert.ok(said.includes(`${r.right} of ${r.of}`), r.id);
    assert.ok(part.includes(`href="/yaml/${r.id}.yaml"`) && part.includes(`href="/evidence/${r.evidence}"`), r.id);
  }
});

test('each service in the docs can be run there with its own example', () => {
  for (const r of rows) {
    const part = section(r.id);
    assert.ok(part.includes(`action="/v1/${r.id}" method="get"`), r.id);
    for (const p of r.service.params) assert.match(part, new RegExp(`<(input|textarea)[^>]* name="${p.name}"${p.required ? '[^>]* required' : ''}`), `${r.id} ${p.name}`);
    for (const v of Object.values(r.service.example)) assert.ok(text(part).includes(v) || part.includes(`value="${v}"`), `${r.id}: ${v}`);
  }
});

test('the index of the docs leads to every part, and no link inside the page is dead', () => {
  for (const s of groups.flatMap((g) => g.services)) assert.ok(html.includes(`<a href="#${s.id}">${s.name}</a>`), s.id);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'an id is used twice');
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), id);
});

test('the docs show each registration with its transaction, and say which one still waits', () => {
  for (const r of rows) assert.ok(html.includes(`href="https://sepolia.etherscan.io/tx/${r.tx}"`) && html.includes(r.registration_id), r.id);
  const waiting = docs(rows.map((r): Row => (r.id === 'currency' ? { ...r, state: 'pending' } : { ...r, state: 'active' })));
  assert.equal(waiting.match(/waiting for Telegraph’s check/g)?.length, 1);
  assert.doesNotMatch(docs(rows.map((r): Row => ({ ...r, state: 'active' }))), /waiting for/);
});

test('the refusals in the docs are the ones the services give', async () => {
  const broken = { ...services.find((s) => s.id === 'dns')!, id: 'down', run: async () => { throw new (await import('../src/kit/types.ts')).SourcesDown('The sources took too long to answer. Try again shortly.'); } };
  const app = createApp([...services, broken], { perMinute: 3 }), ask = (p: string) => app(new Request(`http://x${p}`));
  const seen = [await ask('/v1/nothing'), await ask('/v1/dns?name=a.com'), await ask('/v1/down?name=a.com&record_type=A'), await ask('/v1/dns?name=a.com'), await ask('/v1/dns?name=a.com')];
  assert.deepEqual(seen.map((r) => r.status), [404, 400, 503, 400, 429]);
  const said = text(html);
  for (const r of seen) assert.ok(said.includes(String(r.status)) && said.includes(((await r.json()) as { error: string }).error), String(r.status));
  assert.ok(said.includes('600 requests a minute'));
});

test('text from the records cannot add markup to the docs', () => {
  const bad = '<img src=x onerror=alert(1)>"\'';
  assert.doesNotMatch(docs(rows.map((r): Row => ({ ...r, limits: [bad], sources: bad, use: bad, evidence: `"><img src=x>`, tx: `"><img src=x>` }))), /<img/);
});

test('a code sample sends exactly the values given, in every language', () => {
  const get = samples({ id: 'dns' }, { name: "o'neil & co", record_type: 'MX', extra: '' });
  assert.equal(get.curl, `curl 'https://last-mile-services.vercel.app/v1/dns?name=o%27neil+%26+co&record_type=MX'`);
  assert.match(get.JavaScript, /new URLSearchParams\(\{"name":"o'neil & co","record_type":"MX"\}\)/);
  assert.match(get.Python, /params=\{"name": "o'neil & co", "record_type": "MX"\}/);
  assert.deepEqual(JSON.parse(get.Telegraph.replace(/^\S+\s/, '')), { miner: 'last-mile-dns', endpoint: '/dns', method: 'GET', payload: { name: "o'neil & co", record_type: 'MX' } });
  const post = samples({ id: 'invoice', method: 'POST' }, { invoice: "it's $5" });
  assert.equal(post.curl, `curl -X POST 'https://last-mile-services.vercel.app/v1/invoice' -H 'content-type: application/json' -d '{"invoice":"it'\\''s $5"}'`);
  assert.match(post.Python, /requests\.post\(.*json=\{"invoice": "it's \$5"\}/s);
  assert.match(post.JavaScript, /method: 'POST'/);
});

test('the machine-readable description names every service, input and reply field', () => {
  const api = JSON.parse(JSON.stringify(openapi(rows)));
  assert.equal(api.openapi, '3.1.0');
  assert.deepEqual(Object.keys(api.paths).sort(), services.map((s) => `/v1/${s.id}`).sort());
  for (const s of services) {
    const op = api.paths[`/v1/${s.id}`][(s.method ?? 'GET').toLowerCase()];
    const inputs = s.method ? op.requestBody.content['application/json'].schema : { required: op.parameters.filter((p: any) => p.required).map((p: any) => p.name), properties: Object.fromEntries(op.parameters.map((p: any) => [p.name, p])) };
    assert.deepEqual(Object.keys(inputs.properties), s.params.map((p) => p.name), s.id);
    assert.deepEqual(inputs.required, s.params.filter((p) => p.required).map((p) => p.name), s.id);
    assert.deepEqual(Object.keys(op.responses['200'].content['application/json'].schema.properties), Object.keys(allReturns(s.id)), s.id);
  }
});

test('the text for agents gives every service with an address that can be called', () => {
  const t = llms(rows);
  for (const s of services) assert.ok(t.includes(`https://last-mile-services.vercel.app/v1/${s.id}?${new URLSearchParams(s.example)}`) && t.includes(s.description), s.id);
  assert.match(t, /^# Last Mile\n\n> /);
});

test('the front page leads to the docs, from the top and from each service', () => {
  const front = page(services, new Map());
  assert.match(front, /<nav[^>]*>.*<a href="\/docs">Docs<\/a>.*<\/nav>/s);
  for (const s of services) assert.ok(front.includes(`href="/docs#${s.id}"`), s.id);
});

test('when a code tab is open, the form behind it is not shown', () => {
  const css = readFileSync(new URL('../src/front/docs.css', import.meta.url), 'utf8') + readFileSync(new URL('../src/front/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.address\{display:flex/, 'the form sets its own display, which beats the browser’s rule for hidden elements');
  assert.match(css, /\.address\[hidden\]\{display:none\}/);
});
