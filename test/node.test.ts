import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { toNode } from '../src/kit/node.ts';

const raw = (port: number, text: string, hangUp = false) => new Promise<string>((ok) => {
  let got = '';
  const s = connect(port, '127.0.0.1', () => { s.write(text); if (hangUp) setTimeout(() => s.destroy(), 30); });
  s.setTimeout(2000, () => s.destroy());
  s.on('data', (d) => { got += d; }).on('error', () => {}).on('close', () => ok(got));
});

test('strange, forbidden or broken-off requests get an answer or are dropped; the server lives on', async (t) => {
  const crashes: unknown[] = [];
  const note = (e: unknown) => crashes.push(e);
  process.on('unhandledRejection', note);
  t.mock.method(console, 'warn', () => {});
  const seen: string[] = [];
  const server = createServer(toNode(async (r) => { seen.push(new URL(r.url).pathname); return new Response('fine'); }));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  const end = ' HTTP/1.1\r\nhost: x\r\nconnection: close\r\n';
  try {
    assert.match(await raw(port, `GET //${end}\r\n`), /^HTTP\/1\.1 200/);
    assert.match(await raw(port, `TRACE /health${end}\r\n`), /^HTTP\/1\.1 400/);
    await raw(port, `POST /v1/x${end}content-length: 100\r\n\r\nhalf`, true);
    assert.match(await raw(port, `GET /v1/x?q=1${end}\r\n`), /^HTTP\/1\.1 200[^]*fine/);
    assert.deepEqual(crashes, []);
  } finally { process.off('unhandledRejection', note); server.close(); }
});
