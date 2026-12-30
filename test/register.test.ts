import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

/** Runs the script with a made-up wallet, and with `curl` and `cast` replaced, so nothing leaves this computer. */
function withFakes(args: string[], file = readFileSync('public/yaml/dns.yaml', 'utf8')) {
  const dir = mkdtempSync(join(tmpdir(), 'lm-reg-'));
  const at = (n: string) => join(dir, n);
  const program = (n: string, body: string) => { writeFileSync(at(n), `#!/bin/bash\n${body}\n`); chmodSync(at(n), 0o755); };
  try {
    writeFileSync(at('registry.json'), JSON.stringify({ dns: { state: 'rejected', registration_id: '7432', slug: 'last-mile-dns' } }));
    writeFileSync(at('env'), 'KEY=made-up\n');
    writeFileSync(at('dns.yaml'), file);
    program('curl', `case "$*" in *yaml/dns.yaml*) cat '${at('dns.yaml')}';; *http_code*) printf 400;; *validator/v1/miners*) echo '{"RegistrationID":7432,"x":1}';; *) echo '{"lifecycle":{"state":"active"}}';; esac`);
    program('cast', `case "$1" in wallet) echo 0xabc;; call) echo 0x;; send) echo "$3 $4 $5" >> '${at('sent')}'; echo '{"status":"0x1","transactionHash":"0xfeed"}';; esac`);
    const r = spawnSync('scripts/register.sh', args, { env: { ...process.env, REGISTRY: at('registry.json'), ENV_FILE: at('env'), YAML_DIR: dir, PATH: `${dir}:/usr/bin:/bin:${join(process.execPath, '..')}` }, encoding: 'utf8', timeout: 20_000 });
    let sent = ''; try { sent = readFileSync(at('sent'), 'utf8'); } catch { /* nothing was sent */ }
    return { ...r, sent, entry: JSON.parse(readFileSync(at('registry.json'), 'utf8')).dns };
  } finally { rmSync(dir, { recursive: true }); }
}

test('an approved update of a rejected service is sent once and written down; without approval nothing is sent', () => {
  const r = withFakes(['update', 'dns', '--approved']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.sent, /^updateMiner\(uint256,string,bytes32,address,uint256,string\[\]\) 7432 https:\/\/\S+\/yaml\/dns\.yaml\n$/);
  assert.equal(r.entry.state, 'sent');
  assert.equal(r.entry.update_tx, '0xfeed');
  const no = withFakes(['update', 'dns']);
  assert.equal(no.status, 3);
  assert.equal(no.sent, '');
});

test('a file without intent_mapping is not sent', () => {
  const r = withFakes(['update', 'dns', '--approved'], readFileSync('public/yaml/dns.yaml', 'utf8').replace(/^intent_mapping:\n(?: .*\n)+/m, ''));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL.*intent_mapping/);
  assert.equal(r.sent, '');
});
