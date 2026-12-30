import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inventory } from '../entry/inventory.ts';
import { docs } from '../src/docs.ts';
import { page } from '../src/page.ts';
import { services } from '../src/services/index.ts';

test('the packaged site answers requests and carries every setup file unchanged', async () => {
  const out = mkdtempSync(join(tmpdir(), 'lm-build-'));
  const s = createServer();
  try {
    execFileSync(process.execPath, ['scripts/build-vercel.ts', out]);
    const fn = join(out, 'functions/api.func');
    const conf = JSON.parse(readFileSync(join(fn, '.vc-config.json'), 'utf8'));
    s.on('request', (await import(pathToFileURL(join(fn, conf.handler)).href)).default);
    await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    assert.equal(((await (await fetch(`${base}/health`)).json()) as any).services.length, services.length);
    const r = await fetch(`${base}/v1/unemployment?country=NG&year=2020`);
    assert.equal(r.status, 200);
    assert.ok(((await r.json()) as any).rate_pct > 0);
    for (const x of services) assert.equal(readFileSync(join(out, 'static/yaml', `${x.id}.yaml`), 'utf8'), readFileSync(`public/yaml/${x.id}.yaml`, 'utf8'));
    const page = readFileSync(join(out, 'static/index.html'), 'utf8') + readFileSync(join(out, 'static/docs/index.html'), 'utf8');
    assert.equal(Object.keys(JSON.parse(readFileSync(join(out, 'static/openapi.json'), 'utf8')).paths).length, services.length);
    assert.match(readFileSync(join(out, 'static/llms.txt'), 'utf8'), /^# Last Mile/);
    for (const x of services) assert.ok(page.includes(`/v1/${x.id}?`), x.id);
    for (const [, file] of (page + readFileSync(join(out, 'static/style.css'), 'utf8') + readFileSync(join(out, 'static/docs.css'), 'utf8')).matchAll(/(?:src|href|url)(?:="|\(["']?)(\/[\w./-]+\.\w+)["')]/g)) assert.ok(existsSync(join(out, 'static', file)), file);
    assert.ok(existsSync(join(out, 'config.json')));
    assert.doesNotMatch(page + readFileSync(join(fn, conf.handler), 'utf8'), /\/Users\/|@gmail/); // nothing personal in what we publish
  } finally { s.closeAllConnections(); s.close(); rmSync(out, { recursive: true }); }
});

test('the front page shows the film with its captions once there is one', () => {
  const html = page(services, new Map(), true);
  assert.match(html, /<video[^>]* controls[^>]* preload="none"[^>]* poster="\/film\.jpg"[^>]*>\s*<source src="\/demo\.mp4" type="video\/mp4">\s*<track kind="captions" src="\/demo\.vtt" srclang="en" label="English">/);
  assert.ok(existsSync(new URL('../public/film.jpg', import.meta.url)), 'the poster is there');
  assert.doesNotMatch(page(services, new Map()), /<video/);
});

test('every page links to the code on GitHub', () => {
  for (const html of [page(services, new Map()), docs(inventory())]) assert.match(html, /<footer>[\s\S]*<a href="https:\/\/github\.com\/martinvibes\/last-mile">GitHub<\/a>[\s\S]*<\/footer>/);
});
