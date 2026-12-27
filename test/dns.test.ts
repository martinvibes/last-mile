import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { dns, parseName, parseType, reverseName } from '../src/services/dns.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const ans = (...a: [number, string][]) => ({ Status: 0, AD: true, Answer: a.map(([type, data]) => ({ name: 'x', type, TTL: 300, data })) });

test('names and types are understood in common forms', () => {
  assert.equal(parseName('https://GitHub.com/x'), 'github.com');
  assert.equal(parseName('_dmarc.google.com.'), '_dmarc.google.com');
  assert.equal(parseName('münchen.de'), 'xn--mnchen-3ya.de');
  assert.equal(parseType('mx records'), 'MX');
  assert.equal(parseType('AAAA'), 'AAAA');
  assert.throws(() => parseType('ANYTHING'), BadInput);
  for (const s of ['', 'two words', '-', 'a..b']) assert.throws(() => parseName(s), BadInput, s);
});

test('an address is turned round for a PTR lookup', () => {
  assert.equal(reverseName('8.8.4.4'), '4.4.8.8.in-addr.arpa');
  assert.equal(reverseName('2001:4860:4860::8888'), '8.8.8.8.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.6.8.4.0.6.8.4.1.0.0.2.ip6.arpa');
  assert.equal(reverseName('dns.google'), 'dns.google');
});

test('records of the requested type are returned', async (t) => {
  stubFetch(t, { cloudflare: ans([15, '10 mail.example.com.']) });
  const r = await dns.run({ name: 'example.com', record_type: 'MX' });
  assert.equal(r.fields.has_record, true);
  assert.deepEqual(r.fields.records, ['10 mail.example.com.']);
  assert.match(r.answer, /^Yes.*MX.*mail\.example\.com\.$/);
});

test('a CNAME on the way to an address does not count as an address', async (t) => {
  stubFetch(t, { cloudflare: ans([5, 'other.example.net.']), google: ans([5, 'other.example.net.']) });
  const r = await dns.run({ name: 'www.example.com', record_type: 'A' });
  assert.equal(r.fields.has_record, false);
  assert.match(r.answer, /other\.example\.net/);
});

test('a name that does not exist gives false and says so', async (t) => {
  stubFetch(t, { cloudflare: { Status: 3 }, google: { Status: 3 } });
  const r = await dns.run({ name: 'nope.example', record_type: 'A' });
  assert.equal(r.fields.has_record, false);
  assert.match(r.answer, /does not exist/);
});

test('long text records are joined and unquoted', async (t) => {
  stubFetch(t, { cloudflare: ans([16, '"v=spf1 include:a " "~all"']) });
  assert.deepEqual((await dns.run({ name: 'example.com', record_type: 'TXT' })).fields.records, ['v=spf1 include:a ~all']);
});

test('the second resolver is used when the first is down', async (t) => {
  stubFetch(t, { cloudflare: 'down', google: ans([1, '1.2.3.4']) });
  const r = await dns.run({ name: 'example.com', record_type: 'A' });
  assert.deepEqual(r.fields.records, ['1.2.3.4']);
  assert.match(r.sources[0].name, /Google/);
});

test('a domain whose own servers fail gives no verdict; both resolvers down is an outage', async (t) => {
  stubFetch(t, { cloudflare: { Status: 2 }, google: { Status: 2 } });
  const r = await dns.run({ name: 'broken.example', record_type: 'A' });
  assert.equal('has_record' in r.fields, false);
  assert.match(r.answer, /servers|DNSSEC/);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { cloudflare: 'down', google: 'down' });
  await assert.rejects(dns.run({ name: 'example.com', record_type: 'A' }), SourcesDown);
});

test('"a TXT record" is TXT and "quad A" is AAAA', () => {
  assert.equal(parseType('a TXT record'), 'TXT');
  assert.equal(parseType('quad A'), 'AAAA');
  assert.equal(parseType('an A record'), 'A');
});

test('an alias that leads nowhere exists itself', async (t) => {
  stubFetch(t, { cloudflare: { ...ans([5, 'gone.example.net.']), Status: 3 } });
  const r = await dns.run({ name: 'www.example.com', record_type: 'A' });
  assert.equal(r.fields.has_record, false);
  assert.equal(r.fields.name_exists, true);
  assert.match(r.answer, /alias for gone\.example\.net/);
});
