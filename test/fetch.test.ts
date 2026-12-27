import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { cached, getJson, firstOf } from '../src/kit/fetch.ts';
import { SourcesDown } from '../src/kit/types.ts';

async function serve(fn: (path: string, headers: Record<string, unknown>) => [number, string] | null) {
  const s = createServer((req, res) => {
    const r = fn(req.url ?? '', req.headers);
    if (r) { res.writeHead(r[0]); res.end(r[1]); }
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, close: () => { s.closeAllConnections(); s.close(); } };
}

test('getJson reads JSON and says who is asking, without personal details', async () => {
  let agent = '';
  const s = await serve((_p, h) => { agent = String(h['user-agent']); return [200, '{"a":1}']; });
  try {
    assert.deepEqual(await getJson(s.url), { a: 1 });
    assert.match(agent, /^LastMile\/1\.0 \(\+https?:\/\/[^@]+\)$/);
  } finally { s.close(); }
});

test('getJson fails on an error status, on text that is not JSON, and on a slow source', async () => {
  const s = await serve((p) => p === '/500' ? [500, 'no'] : p === '/html' ? [200, '<html>'] : null);
  try {
    await assert.rejects(getJson(`${s.url}/500`), /500/);
    await assert.rejects(getJson(`${s.url}/html`), /not JSON/);
    await assert.rejects(getJson(`${s.url}/slow`, { timeoutMs: 40 }));
  } finally { s.close(); }
});

test('cached shares one call, keeps it for its time, and forgets failures', async () => {
  let calls = 0;
  const work = async () => { calls++; return calls; };
  assert.deepEqual(await Promise.all([cached('k', 1000, work), cached('k', 1000, work)]), [1, 1]);
  assert.equal(await cached('k', 1000, work), 1);
  assert.equal(await cached('k2', 0, work), 2);
  assert.equal(await cached('k2', 0, work), 3);
  await assert.rejects(cached('f', 1000, async () => { throw new Error('x'); }));
  assert.equal(await cached('f', 1000, async () => 'ok'), 'ok');
});

test('firstOf tries sources in order and throws SourcesDown when all fail', async () => {
  const bad = { name: 'A', run: async () => { throw new Error('timeout'); } };
  const good = { name: 'B', run: async () => 7 };
  assert.deepEqual(await firstOf([bad, good]), { value: 7, name: 'B', failed: ['A'] });
  await assert.rejects(firstOf([bad, { ...bad, name: 'C' }]), (e: Error) => e instanceof SourcesDown && /A.*C/.test(e.message));
});

test('a dropped connection or a busy source is tried once more; a plain refusal is not', async () => {
  const seen: Record<string, number> = {};
  const s = createServer((req, res) => {
    const n = (seen[req.url!] = (seen[req.url!] ?? 0) + 1);
    if (req.url === '/drop' && n === 1) return void req.socket.destroy();
    res.writeHead(req.url === '/busy' && n === 1 ? 503 : req.url === '/no' ? 404 : req.url === '/limit' ? 429 : 200);
    res.end('{"n":1}');
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  try {
    assert.deepEqual(await getJson(`${url}/drop`), { n: 1 });
    assert.deepEqual(await getJson(`${url}/busy`), { n: 1 });
    await assert.rejects(getJson(`${url}/no`), /404/);
    await assert.rejects(getJson(`${url}/limit`), /429/);
    assert.deepEqual([seen['/no'], seen['/limit']], [1, 1]);
  } finally { s.closeAllConnections(); s.close(); }
});
