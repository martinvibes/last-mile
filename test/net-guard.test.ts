import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, parseHost } from '../src/kit/net-guard.ts';
import { BadInput } from '../src/kit/types.ts';

test('private, local and reserved addresses are not public', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '198.18.0.1',
    '::1', '::', 'fe80::1', 'fc00::1', 'fd12::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'not an address']) assert.equal(isPublicAddress(ip), false, ip);
});

test('ordinary addresses are public', () => {
  for (const ip of ['1.1.1.1', '8.8.8.8', '172.32.0.1', '140.82.121.3', '2606:4700:4700::1111', '2a00:1450:4001::1', '::ffff:8.8.8.8']) assert.equal(isPublicAddress(ip), true, ip);
});

test('hosts are read from names, web addresses and ports', () => {
  assert.deepEqual(parseHost('GitHub.com'), { host: 'github.com', port: 443 });
  assert.deepEqual(parseHost('https://github.com/a/b?c=d'), { host: 'github.com', port: 443 });
  assert.deepEqual(parseHost('github.com:8443'), { host: 'github.com', port: 8443 });
  assert.deepEqual(parseHost('github.com.'), { host: 'github.com', port: 443 });
  assert.deepEqual(parseHost('https://[2606:4700:4700::1111]/'), { host: '2606:4700:4700::1111', port: 443 });
  assert.deepEqual(parseHost('münchen.de'), { host: 'xn--mnchen-3ya.de', port: 443 });
  assert.deepEqual(parseHost('user:pw@example.com'), { host: 'example.com', port: 443 });
});

test('disguised local addresses are turned into plain ones, so the guard sees them', () => {
  for (const s of ['127.1', '0x7f.0.0.1', '2130706433', 'http://0177.0.0.1/']) assert.equal(isPublicAddress(parseHost(s).host), false, s);
});

test('things that are not public hosts, and other ports, are refused', () => {
  for (const s of ['', 'localhost', 'intranet', 'two words.com', 'example.com:22', 'example.com:99999', 'http://', 'ftp://x']) assert.throws(() => parseHost(s), BadInput, s);
});
