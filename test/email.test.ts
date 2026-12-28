import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { email } from '../src/services/email.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const TYPES: Record<string, number> = { A: 1, MX: 15, TXT: 16 };
type Zone = Record<string, string[] | number>;
/** A small DNS. Keys are "name TYPE"; a number is a DNS error code; a missing name does not exist. */
const zone = (t: any, z: Zone) => stubFetch(t, Object.fromEntries(['cloudflare-dns.com', 'dns.google'].map((h) => [h, (_: unknown, url: string) => {
  const p = new URL(url).searchParams, name = p.get('name')!, type = p.get('type')!;
  const v = z[`${name} ${type}`];
  if (typeof v === 'number') return { Status: v };
  if (v) return { Status: 0, Answer: v.map((data) => ({ name, type: TYPES[type], TTL: 300, data })) };
  return { Status: Object.keys(z).some((k) => k.split(' ')[0] === name || k.split(' ')[0].endsWith(`.${name}`)) ? 0 : 3 };
}])));
const good: Zone = {
  'shop.com MX': ['10 mail.shop.com.'],
  'shop.com TXT': ['"other=1"', '"v=spf1 ip4:192.0.2.1 include:_spf.mail.net -all"'],
  '_spf.mail.net TXT': ['"v=spf1 ip4:192.0.2.9 ~all"'],
  '_dmarc.shop.com TXT': ['"v=DMARC1; p=reject; rua=mailto:a@shop.com"'],
  'google._domainkey.shop.com TXT': ['"v=DKIM1; k=rsa; p=MIGf"'],
};

test('a protected domain: the lookup worked and forged mail is refused', async (t) => {
  zone(t, good);
  const r = await email.run({ domain: 'shop.com', record_type: 'MX' });
  assert.equal(r.fields.lookup_ok, true);
  assert.equal(r.fields.dns_status, 'NOERROR');
  assert.deepEqual(r.fields.records, ['10 mail.shop.com.']);
  assert.equal(r.fields.spoofing_protection, 'strong');
  assert.equal((r.fields.dmarc as any).policy, 'reject');
  assert.equal((r.fields.spf as any).ends_with, '-all');
  assert.equal((r.fields.spf as any).dns_lookups, 1);
  assert.deepEqual((r.fields.dkim as any).selectors, ['google']);
  assert.match(r.answer, /^The MX lookup for shop\.com succeeded/);
  assert.match(r.answer, /reject/);
});

test('DMARC that only watches does not stop forged mail', async (t) => {
  zone(t, { ...good, '_dmarc.shop.com TXT': ['"v=DMARC1; p=none; rua=mailto:a@shop.com"'] });
  const r = await email.run({ domain: 'shop.com', record_type: 'TXT' });
  assert.equal(r.fields.spoofing_protection, 'weak');
  assert.match(r.answer, /does not stop|only asks for reports/i);
});

test('a policy applied to part of the mail is partial, and no records at all is none', async (t) => {
  zone(t, { ...good, '_dmarc.shop.com TXT': ['"v=DMARC1;p=quarantine;pct=20"'] });
  assert.equal((await email.run({ domain: 'shop.com', record_type: 'MX' })).fields.spoofing_protection, 'partial');
  forgetAll();
  t.mock.restoreAll();
  zone(t, { 'bare.com A': ['192.0.2.4'] });
  const r = await email.run({ domain: 'bare.com', record_type: 'MX' });
  assert.equal(r.fields.spoofing_protection, 'none');
  assert.equal(r.fields.lookup_ok, true, 'the name exists, so the lookup itself succeeded');
  assert.match(r.answer, /no MX record/i);
});

test('a domain that does not exist fails the lookup', async (t) => {
  zone(t, good);
  const r = await email.run({ domain: 'no-such-shop.com', record_type: 'MX' });
  assert.equal(r.fields.lookup_ok, false);
  assert.equal(r.fields.dns_status, 'NXDOMAIN');
  assert.ok(!('spoofing_protection' in r.fields));
  assert.match(r.answer, /does not exist/i);
});

test('failing name servers fail the lookup with their code', async (t) => {
  zone(t, { 'broken.com MX': 2, 'broken.com TXT': 2, '_dmarc.broken.com TXT': 2 });
  const r = await email.run({ domain: 'broken.com', record_type: 'MX' });
  assert.equal(r.fields.lookup_ok, false);
  assert.equal(r.fields.dns_status, 'SERVFAIL');
  assert.ok(!('spoofing_protection' in r.fields), 'an unread policy is not a missing one');
});

test('the DMARC name itself, an address and plain words are all understood', async (t) => {
  zone(t, good);
  const direct = await email.run({ domain: '_dmarc.shop.com', record_type: 'TXT' });
  assert.equal(direct.fields.lookup_ok, true);
  assert.match((direct.fields.records as string[])[0], /^v=DMARC1/);
  assert.equal(direct.fields.spoofing_protection, 'strong');
  const words = await email.run({ domain: 'sales@shop.com', record_type: 'DMARC' });
  assert.match((words.fields.records as string[])[0], /^v=DMARC1/);
  assert.match(((await email.run({ domain: 'https://shop.com/', record_type: 'SPF' })).fields.records as string[]).join(), /spf1/);
  assert.match(((await email.run({ domain: 'shop.com', record_type: 'DKIM' })).fields.records as string[])[0], /DKIM1/);
  assert.equal((await email.run({ domain: 'shop.com' })).fields.record_type, 'MX');
});

test('a subdomain follows its parent, using the subdomain policy when there is one', async (t) => {
  zone(t, { ...good, 'news.shop.com MX': ['10 m.shop.com.'], '_dmarc.shop.com TXT': ['"v=DMARC1; p=reject; sp=none"'] });
  const r = await email.run({ domain: 'news.shop.com', record_type: 'MX' });
  assert.equal((r.fields.dmarc as any).policy, 'none');
  assert.equal((r.fields.dmarc as any).found_at, '_dmarc.shop.com');
  assert.equal(r.fields.spoofing_protection, 'none', 'no SPF of its own, and the parent only watches subdomains');
});

test('broken SPF is called out: two records, too many lookups, or anyone allowed', async (t) => {
  zone(t, { ...good, 'shop.com TXT': ['"v=spf1 -all"', '"v=spf1 mx -all"'] });
  assert.match(((await email.run({ domain: 'shop.com', record_type: 'MX' })).fields.spf as any).problem, /two|more than one/i);
  forgetAll(); t.mock.restoreAll();
  zone(t, { ...good, 'shop.com TXT': [`"v=spf1 ${Array.from({ length: 11 }, (_, i) => `include:s${i}.net`).join(' ')} -all"`], ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`s${i}.net TXT`, ['"v=spf1 ip4:192.0.2.1 -all"']])) });
  assert.match(((await email.run({ domain: 'shop.com', record_type: 'MX' })).fields.spf as any).problem, /10/);
  forgetAll(); t.mock.restoreAll();
  zone(t, { ...good, 'shop.com TXT': ['"v=spf1 +all"'] });
  assert.match(((await email.run({ domain: 'shop.com', record_type: 'MX' })).fields.spf as any).problem, /any/i);
});

test('no DKIM found is not the same as no DKIM', async (t) => {
  zone(t, { ...good, 'google._domainkey.shop.com TXT': 3 as any, 'zz9._domainkey.shop.com TXT': ['"v=DKIM1; p=A"'] });
  const some = (await email.run({ domain: 'shop.com', record_type: 'MX' })).fields.dkim as any;
  assert.deepEqual(some.selectors, []);
  assert.match(some.note, /does not mean|may/i);
});

test('unreadable input and no resolver', async (t) => {
  zone(t, good);
  await assert.rejects(email.run({ domain: 'not a domain', record_type: 'MX' }), BadInput);
  await assert.rejects(email.run({ domain: 'shop.com', record_type: 'BANANA' }), BadInput);
  t.mock.restoreAll();
  stubFetch(t, { 'cloudflare-dns.com': 'down', 'dns.google': 'down' });
  await assert.rejects(email.run({ domain: 'shop.com', record_type: 'MX' }), SourcesDown);
});

test('a domain that says it takes no mail is described in words', async (t) => {
  zone(t, { 'quiet.com MX': ['0 .'], 'quiet.com TXT': ['"v=spf1 -all"'], '_dmarc.quiet.com TXT': ['"v=DMARC1; p=reject"'] });
  const r = await email.run({ domain: 'quiet.com', record_type: 'MX' });
  assert.match(r.answer, /succeeded \(NOERROR\): one null MX record \("0 \."\), which means the domain accepts no mail\./);
  assert.ok(!/no usable MX/.test(r.answer));
});

test('a broken SPF record reads as one sentence', async (t) => {
  zone(t, { ...good, 'shop.com TXT': ['"v=spf1 ' + 'abcdefghijkl'.split('').map((c) => `a:${c}.net`).join(' ') + ' -all"'] });
  assert.match((await email.run({ domain: 'shop.com' })).answer, /SPF needs 12 DNS lookups when the limit is 10, so receivers may treat it as broken/);
});

test('a server name that ends in "all" is not the all rule', async (t) => {
  zone(t, { ...good, 'shop.com TXT': ['"v=spf1 include:mall.net -all"'], 'mall.net TXT': ['"v=spf1 -all"'] });
  const spf = (await email.run({ domain: 'shop.com' })).fields.spf as any;
  assert.equal(spf.ends_with, '-all');
  assert.equal(spf.problem, undefined);
});

test('slow name servers cannot hold up the lookup that was asked for', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const z = (_: unknown, url: string) => { const p = new URL(url).searchParams; return p.get('name') === 'slow.com' && p.get('type') === 'MX' ? { Status: 0, Answer: [{ name: 'slow.com', type: 15, TTL: 60, data: '10 mx.slow.com.' }] } : 'hang'; };
  stubFetch(t, { 'cloudflare-dns.com': z, 'dns.google': z });
  const work = email.run({ domain: 'slow.com', record_type: 'MX' });
  for (let i = 0; i < 20; i++) { await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(500); }
  const r = await Promise.race([work, new Promise<null>((ok) => setImmediate(() => ok(null)))]);
  assert.ok(r, 'still waiting after 10 seconds');
  assert.equal(r.fields.lookup_ok, true);
  assert.match(r.answer, /could not all be read/);
});

test('a DKIM key that could not be read is not reported as missing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const z = (_: unknown, url: string) => {
    const p = new URL(url).searchParams, name = p.get('name')!, type = p.get('type')!;
    if (name.includes('_domainkey')) return 'hang';
    const data = type === 'MX' ? '10 mx.half.com.' : name.startsWith('_dmarc') ? '"v=DMARC1; p=reject"' : type === 'TXT' ? '"v=spf1 -all"' : '192.0.2.1';
    return { Status: 0, Answer: [{ name, type: type === 'MX' ? 15 : type === 'TXT' ? 16 : 1, TTL: 60, data }] };
  };
  stubFetch(t, { 'cloudflare-dns.com': z, 'dns.google': z });
  const work = email.run({ domain: 'half.com', record_type: 'MX' });
  for (let i = 0; i < 20; i++) { await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(500); }
  const r = await Promise.race([work, new Promise<null>((ok) => setImmediate(() => ok(null)))]);
  assert.ok(r, 'still waiting after 10 seconds');
  assert.equal(r.fields.spoofing_protection, 'strong');
  assert.match(r.answer, /DKIM keys could not be read/);
});

test('a missing DMARC record is not called a missing domain', async (t) => {
  zone(t, { 'plain.com MX': ['10 mx.plain.com.'], 'plain.com A': ['192.0.2.1'] });
  const r = await email.run({ domain: 'plain.com', record_type: 'DMARC' });
  assert.match(r.answer, /_dmarc\.plain\.com does not exist/);
  assert.match(r.answer, /plain\.com itself (does )?exists?/);
});

test('SPF that points to another record is judged by that record', async (t) => {
  zone(t, { ...good, 'shop.com TXT': ['"v=spf1 redirect=_spf.big.com"'], '_spf.big.com TXT': ['"v=spf1 ip4:192.0.2.0/24 ~all"'] });
  const r = await email.run({ domain: 'shop.com', record_type: 'SPF' });
  assert.equal((r.fields.spf as any).ends_with, '~all');
  assert.equal((r.fields.spf as any).redirects_to, '_spf.big.com');
  assert.match(r.answer, /SPF ends in ~all/);
});

test('a withdrawn DKIM key is reported as withdrawn', async (t) => {
  zone(t, { ...good, 'google._domainkey.shop.com TXT': ['"v=DKIM1; k=rsa; p="'] });
  const r = await email.run({ domain: 'shop.com', record_type: 'DKIM', selector: 'google' });
  assert.deepEqual((r.fields.dkim as any).withdrawn, ['google']);
  assert.match(r.answer, /withdrawn/);
});

test('a domain with an address but no MX record may still take mail', async (t) => {
  zone(t, { 'old.com A': ['192.0.2.1'], 'old.com TXT': ['"v=spf1 -all"'], '_dmarc.old.com TXT': ['"v=DMARC1; p=reject"'] });
  const r = await email.run({ domain: 'old.com', record_type: 'SPF' });
  assert.ok(!/does not receive mail/.test(r.answer));
  assert.match(r.answer, /no MX record.*address/i);
});

test('other email records and general requests are answered', async (t) => {
  zone(t, { ...good, 'default._bimi.shop.com TXT': ['"v=BIMI1; l=https://shop.com/l.svg"'], '_mta-sts.shop.com TXT': ['"v=STSv1; id=1"'] });
  assert.match((await email.run({ domain: 'shop.com', record_type: 'BIMI' })).answer, /v=BIMI1/);
  assert.match((await email.run({ domain: 'shop.com', record_type: 'MTA-STS' })).answer, /v=STSv1/);
  for (const all of ['all', 'email security', 'ANY']) assert.equal((await email.run({ domain: 'shop.com', record_type: all })).fields.record_type, 'MX', all);
  const other = await email.run({ domain: 'shop.com', record_type: 'DNSKEY' });
  assert.equal(other.fields.record_type, 'MX');
  assert.match(other.answer, /does not read DNSKEY/);
});

test('the domain is found inside a question, and the first of several is used and named', async (t) => {
  zone(t, good);
  assert.equal((await email.run({ domain: 'Is shop.com protected against spoofing?' })).fields.domain, 'shop.com');
  const r = await email.run({ domain: 'shop.com, other.com', record_type: 'MX' });
  assert.equal(r.fields.domain, 'shop.com');
  assert.ok(r.limits!.some((l) => /other\.com/.test(l)));
});

test('a domain that answers for every DKIM name is described that way', async (t) => {
  const every = Object.fromEntries('google selector1 selector2 default k1 k2 k3 s1 s2 mail dkim smtp fm1 zoho sig1 protonmail'.split(' ').map((s) => [`${s}._domainkey.shop.com TXT`, ['"v=DKIM1; p="']]));
  zone(t, { ...good, ...every });
  const r = await email.run({ domain: 'shop.com' });
  assert.match(r.answer, /every DKIM name .*withdrawn/);
  assert.ok(!/protonmail/.test(r.answer));
});
