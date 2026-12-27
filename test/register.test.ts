import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a service that was already sent is refused before anything else happens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lm-reg-'));
  try {
    const file = join(dir, 'registry.json');
    writeFileSync(file, JSON.stringify({ dns: { state: 'sending', sent_at: '2026-12-28T00:00:00Z' } }));
    const r = spawnSync('scripts/register.sh', ['check', 'dns'], { env: { ...process.env, REGISTRY: file, PATH: '/usr/bin:/bin:' + join(process.execPath, '..') }, encoding: 'utf8', timeout: 20_000 });
    assert.equal(r.status, 4);
    assert.match(r.stderr, /already/);
  } finally { rmSync(dir, { recursive: true }); }
});
