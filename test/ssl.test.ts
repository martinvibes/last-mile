import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as tcp, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { createServer as tlsServer } from 'node:tls';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addressesOf, explain, issuerName, makeSsl, readCertificate, revokedOn, type Certificate } from '../src/services/ssl.ts';
import { BadInput } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

let dir = '';
let server: Server;
let port = 0;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lm-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=self.test'], { stdio: 'ignore' });
  server = tlsServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  port = (server.address() as AddressInfo).port;
});
after(() => { server.close(); rmSync(dir, { recursive: true }); });

const good: Certificate = { trusted: true, error: null, subject: 'github.com', issuer: 'Some CA', valid_from: '2026-01-01T00:00:00.000Z', valid_to: '2099-01-01T00:00:00.000Z', names: ['github.com'], protocol: 'TLSv1.3', fingerprint: 'AA', serial: '0A1B', lists: ['http://ca.example/1.crl'] };
const clean = async () => null;
const publicIp = async () => ['140.82.121.3'];

test('a real self-signed certificate is read and not trusted', async () => {
  const c = await readCertificate('127.0.0.1', port, 'self.test');
  assert.equal(c.trusted, false);
  assert.equal(c.error, 'DEPTH_ZERO_SELF_SIGNED_CERT');
  assert.equal(c.subject, 'self.test');
  assert.ok(Date.parse(c.valid_to) > Date.now());
});

test('a server that hangs up is an error, not a verdict', async () => {
  const s = tcp((c) => c.destroy());
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  await assert.rejects(readCertificate('127.0.0.1', (s.address() as AddressInfo).port, 'x.test'));
  s.close();
});

test('each kind of problem has a plain explanation', () => {
  assert.match(explain('CERT_HAS_EXPIRED'), /expired/);
  assert.match(explain('DEPTH_ZERO_SELF_SIGNED_CERT'), /self-signed/);
  assert.match(explain('ERR_TLS_CERT_ALTNAME_INVALID'), /different name/);
  assert.match(explain('SELF_SIGNED_CERT_IN_CHAIN'), /not trusted/);
  assert.match(explain('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), /chain/);
  assert.match(explain('SOMETHING_NEW'), /SOMETHING_NEW/);
});

test('a valid certificate gives true with its issuer and end date', async () => {
  const r = await makeSsl(publicIp, async () => good, clean).run({ host: 'https://github.com/' });
  assert.equal(r.fields.certificate_valid, true);
  assert.match(r.answer, /^Yes.*github\.com.*Some CA.*2099-01-01/);
});

test('an expired certificate gives false and says why', async () => {
  const r = await makeSsl(publicIp, async () => ({ ...good, trusted: false, error: 'CERT_HAS_EXPIRED', valid_to: '2015-04-12T00:00:00.000Z' }), clean).run({ host: 'expired.badssl.com' });
  assert.equal(r.fields.certificate_valid, false);
  assert.match(r.answer, /^No.*expired.*2015-04-12/);
});

test('a host that is, or points to, a private address is refused without connecting', async () => {
  let connected = false;
  const spy = async () => { connected = true; return good; };
  await assert.rejects(makeSsl(async () => ['10.0.0.5'], spy, clean).run({ host: 'sneaky.example.com' }), BadInput);
  await assert.rejects(makeSsl(async () => ['140.82.121.3', '127.0.0.1'], spy, clean).run({ host: 'mixed.example.com' }), BadInput);
  await assert.rejects(makeSsl(publicIp, spy, clean).run({ host: '169.254.169.254' }), BadInput);
  await assert.rejects(makeSsl(publicIp, spy, clean).run({ host: '[::1]' }), BadInput);
  assert.equal(connected, false);
});

test('connects to the address that was checked', async () => {
  const seen: unknown[] = [];
  await makeSsl(publicIp, async (...a) => { seen.push(a); return good; }, clean).run({ host: 'github.com' });
  assert.deepEqual(seen, [['140.82.121.3', 443, 'github.com']]);
});

test('a dropped connection is tried three times, then reported without a verdict', async () => {
  let n = 0;
  const r = await makeSsl(publicIp, async () => { n++; throw Object.assign(new Error('reset'), { code: 'ECONNRESET' }); }, clean, 1).run({ host: 'x.example.com' });
  assert.equal(n, 3);
  assert.equal('certificate_valid' in r.fields, false);
  assert.match(r.answer, /could not be confirmed/);
});

test('a name that does not exist is reported without a verdict', async () => {
  const r = await makeSsl(async () => { throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); }, async () => good, clean).run({ host: 'nope.example.com' });
  assert.equal('certificate_valid' in r.fields, false);
  assert.match(r.answer, /does not exist|no address/);
});

test('a real cancellation list is read for the exact serial number', () => {
  const at = (f: string) => join(dir, f);
  writeFileSync(at('index'), ['7F01020304', 'F001020304'].map((n) => `R\t301231235959Z\t261117210134Z\t${n}\tunknown\t/CN=x\n`).join(''));
  writeFileSync(at('conf'), `[ca]\ndefault_ca=d\n[d]\ndatabase=${at('index')}\ndefault_md=sha256\ndefault_crl_days=1\n`);
  execFileSync('openssl', ['ca', '-gencrl', '-config', at('conf'), '-keyfile', at('k'), '-cert', at('c'), '-out', at('crl.pem')], { stdio: 'ignore' });
  execFileSync('openssl', ['crl', '-in', at('crl.pem'), '-outform', 'DER', '-out', at('crl')], { stdio: 'ignore' });
  const list = readFileSync(at('crl'));
  assert.equal(revokedOn(list, '7F01020304'), '2026-11-17');
  assert.equal(revokedOn(list, 'F001020304'), '2026-11-17');
  assert.equal(revokedOn(list, '7F01020305'), null);
  assert.equal(revokedOn(list, '01020304'), null);
  assert.throws(() => revokedOn(Buffer.from('<html>not a list</html>'), '01'));
});

test('a cancelled certificate is not valid', async () => {
  const r = await makeSsl(publicIp, async () => good, async () => '2026-11-17').run({ host: 'github.com' });
  assert.equal(r.fields.certificate_valid, false);
  assert.match(r.answer, /^No.*revoked.*2026-11-17/);
});

test('when the list cannot be read, the verdict stands and the gap is stated', async () => {
  const r = await makeSsl(publicIp, async () => good, async () => { throw new Error('timed out'); }).run({ host: 'github.com' });
  assert.equal(r.fields.certificate_valid, true);
  assert.equal(r.fields.revocation, 'not checked');
  assert.match(r.limits!.join(' '), /revoked/);
  const none = await makeSsl(publicIp, async () => ({ ...good, lists: [] }), clean).run({ host: 'github.com' });
  assert.equal(none.fields.revocation, 'not checked');
});

test('the list address inside an untrusted certificate is never fetched', async () => {
  let asked = false;
  await makeSsl(publicIp, async () => ({ ...good, trusted: false, error: 'DEPTH_ZERO_SELF_SIGNED_CERT', lists: ['http://169.254.169.254/x.crl'] }), async () => { asked = true; return null; }).run({ host: 'x.example.com' });
  assert.equal(asked, false);
});

test('when the host computer cannot look a name up, public DNS decides whether it exists', async (t) => {
  const busy = async () => { throw Object.assign(new Error('x'), { code: 'EBUSY' }); };
  forgetAll();
  stubFetch(t, { 'nope.example': { Status: 3 }, 'real.example': { Status: 0, Answer: [{ type: 5, data: 'x.' }, { type: 1, data: '140.82.121.3' }] }, 'broken.example': 'down' });
  await assert.rejects(addressesOf('nope.example', busy), { code: 'ENOTFOUND' });
  assert.deepEqual(await addressesOf('real.example', busy), ['140.82.121.3']);
  await assert.rejects(addressesOf('broken.example', busy), { code: 'EBUSY' });
});

test('a certificate with an unreadable date is an error, not a crash', async () => {
  const der = readFileSync(join(dir, 'c'), 'utf8');
  const raw = Buffer.from(der.replace(/-----[^-]+-----|\s/g, ''), 'base64');
  const at = raw.indexOf(Buffer.from([0x17, 0x0d]));
  raw.write('99999999999', at + 2, 'latin1'); // the start date becomes nonsense; the signature no longer matters here
  const pem = `-----BEGIN CERTIFICATE-----\n${raw.toString('base64').replace(/.{64}/g, '$&\n')}\n-----END CERTIFICATE-----\n`;
  let s: Server;
  try { s = tlsServer({ key: readFileSync(join(dir, 'k')), cert: pem }); } catch { return; }
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  try { await assert.rejects(readCertificate('127.0.0.1', (s.address() as AddressInfo).port, 'self.test')); } finally { s.close(); }
});

test('the same host is checked once a minute, and a failing server is not asked again once time is up', async () => {
  let reads = 0;
  const one = makeSsl(publicIp, async () => { reads++; return good; }, clean, 0);
  const [a, b] = await Promise.all([one.run({ host: 'github.com' }), one.run({ host: 'https://github.com/x' })]);
  assert.equal(reads, 1);
  assert.equal(a.as_of, b.as_of);
  assert.ok((one.perMinute ?? 600) <= 120);

  let tries = 0;
  const slow = makeSsl(publicIp, async () => { tries++; await new Promise((ok) => setTimeout(ok, 60)); throw Object.assign(new Error('x'), { code: 'ETIMEDOUT' }); }, clean, 0, 50);
  const r = await slow.run({ host: 'slow.example' });
  assert.equal(tries, 1);
  assert.equal('certificate_valid' in r.fields, false);
  await slow.run({ host: 'slow.example' });
  assert.equal(tries, 2, 'a failed check is not remembered');
});

test('a slow server gets a second connection beside the first, and the first answer counts', async () => {
  let n = 0;
  const never = new Promise<Certificate>(() => {});
  const second = await makeSsl(publicIp, async () => (n++ ? good : never), clean, 0, 500, 10).run({ host: 'busy.example.com' });
  assert.deepEqual([second.fields.certificate_valid, n], [true, 2]);
  n = 0;
  const first = await makeSsl(publicIp, async () => (n++ ? never : new Promise<Certificate>((ok) => setTimeout(() => ok(good), 60))), clean, 0, 500, 10).run({ host: 'late.example.com' });
  assert.deepEqual([first.fields.certificate_valid, n], [true, 3]);
  const none = await makeSsl(publicIp, () => never, clean, 0, 60, 10).run({ host: 'dead.example.com' });
  assert.equal('certificate_valid' in none.fields, false);
  assert.match(none.answer, /could not be confirmed: 3 connections to port 443 failed \(ETIMEDOUT\)/);
});

test('an issuer whose name repeats its company is said once', () => {
  assert.equal(issuerName('Amazon', 'Amazon ECDSA 384 S28'), 'Amazon ECDSA 384 S28');
  assert.equal(issuerName('Google Trust Services', 'WR2'), 'Google Trust Services WR2');
  assert.equal(issuerName('Let\'s Encrypt', undefined), 'Let\'s Encrypt');
});
