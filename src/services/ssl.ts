import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { connect } from 'node:tls';
import { setTimeout as wait } from 'node:timers/promises';
import { cached, getJson } from '../kit/fetch.ts';
import { isPublicAddress, parseHost } from '../kit/net-guard.ts';
import { nowIso } from '../kit/num.ts';
import { BadInput, SourcesDown, type Reply, type Service } from '../kit/types.ts';

export const issuerName = (company?: string, name?: string) => (company && name?.startsWith(`${company} `) ? name : [company, name].filter(Boolean).join(' '));
export type Certificate = {
  trusted: boolean; error: string | null;
  subject: string; issuer: string; valid_from: string; valid_to: string;
  names: string[]; protocol: string | null; fingerprint: string;
  serial: string; /** Where the issuer publishes its cancelled certificates. */ lists: string[];
};

/** Connects to one address and reads the certificate shown for a name. Node checks the chain, the name and the dates. */
export function readCertificate(address: string, port: number, name: string): Promise<Certificate> {
  return new Promise((ok, fail) => {
    // An untrusted certificate must be read too, so the check result is reported instead of closing the connection.
    const s = connect({ host: address, port, servername: isIP(name) ? '' : name, rejectUnauthorized: false, timeout: 12_000 });
    s.once('error', fail);
    s.once('timeout', () => s.destroy(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' })));
    s.once('close', () => fail(Object.assign(new Error('connection closed'), { code: 'ECONNRESET' })));
    s.once('secureConnect', () => { try { report(); } catch (e) { s.destroy(); fail(e); } }); // a stranger's certificate can hold anything
    const report = () => {
      const c = s.getPeerCertificate();
      if (!c?.valid_to) { s.destroy(); return fail(new Error('no certificate was shown')); }
      const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
      const e = s.authorizationError as unknown as string | Error | null;
      ok({
        trusted: s.authorized, error: s.authorized ? null : String((e as Error)?.message ?? e),
        subject: first(c.subject?.CN), issuer: issuerName(first(c.issuer?.O), first(c.issuer?.CN)),
        valid_from: new Date(c.valid_from).toISOString(), valid_to: new Date(c.valid_to).toISOString(),
        names: (c.subjectaltname ?? '').split(', ').filter(Boolean).map((n) => n.replace(/^(DNS|IP Address):/, '')),
        protocol: s.getProtocol(), fingerprint: c.fingerprint256, serial: c.serialNumber,
        lists: [...new Set(c.raw.toString('latin1').match(/http:\/\/[\x21-\x7e]+?\.crl/g) ?? [])],
      });
      s.destroy();
    };
  });
}

/** Looks for a serial number in an issuer's list of cancelled certificates (a DER CRL). Gives the date, or null when it is not listed. */
export function revokedOn(list: Buffer, serial: string): string | null {
  if (list[0] !== 0x30 || !(list[1] & 0x80)) throw new Error('not a certificate revocation list');
  let n = Buffer.from(serial.length % 2 ? `0${serial}` : serial, 'hex');
  if (n[0] & 0x80) n = Buffer.concat([Buffer.from([0]), n]);
  const entry = Buffer.concat([Buffer.from([2, n.length]), n]);
  for (let at = list.indexOf(entry); at >= 0; at = list.indexOf(entry, at + 1)) {
    const date = list.subarray(at + entry.length, at + entry.length + 17).toString('latin1');
    const m = /^(?:\x17\x0d(\d\d)|\x18\x0f\d\d(\d\d))(\d\d)(\d\d)/.exec(date); // each entry is a number followed by a date
    if (m) return `20${m[1] ?? m[2]}-${m[3]}-${m[4]}`;
  }
  return null;
}

/** Reads the issuer's list and looks the certificate up in it. Call only for certificates a trusted authority issued: the address comes from the certificate. */
const lookUpRevocation = (url: string, serial: string): Promise<string | null> => cached(`${url} ${serial}`, 10 * 60_000, async () => {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
  if (!res.ok || Number(res.headers.get('content-length')) > 20_000_000) throw new Error(`list answered ${res.status} or is too large`);
  return revokedOn(Buffer.from(await res.arrayBuffer()), serial);
});

const reasons: Record<string, string> = {
  CERT_HAS_EXPIRED: 'it has expired',
  CERT_NOT_YET_VALID: 'it is not valid yet',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'it is self-signed, so no trusted authority vouches for it',
  SELF_SIGNED_CERT_IN_CHAIN: 'it was issued by an authority that is not trusted',
  ERR_TLS_CERT_ALTNAME_INVALID: 'it was issued for a different name',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'its chain is incomplete or leads to an unknown authority',
  UNABLE_TO_GET_ISSUER_CERT: 'its chain is incomplete or leads to an unknown authority',
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'its chain is incomplete or leads to an unknown authority',
};
export const explain = (code: string): string => reasons[code] ?? `the check failed with ${code}`;

/** Up to three connections: the next one starts when the last one failed, or beside it when it is slow. The first answer counts. */
function patiently<T>(open: (i: number) => Promise<T>, pauseMs: number, besideMs: number, giveUpMs: number): Promise<T> {
  return new Promise((ok, fail) => {
    let started = 0, failed = 0, over = false;
    const end = (say: () => void) => { if (over) return; over = true; clearTimeout(limit); say(); };
    const limit = setTimeout(() => end(() => fail(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }))), giveUpMs);
    const start = () => {
      if (over || started === 3) return;
      const beside = setTimeout(start, besideMs);
      open(started++).then((v) => { clearTimeout(beside); end(() => ok(v)); }, (e) => {
        clearTimeout(beside);
        console.warn(`certificate connection failed: ${e.code ?? e.message}`);
        if (++failed === 3) end(() => fail(e)); else setTimeout(start, pauseMs);
      });
    };
    start();
  });
}

let made = 0;
const LIMIT = 'Checks the chain against the Mozilla list of authorities, the name and the dates.';
const NOT_CHECKED = 'Whether the issuer has revoked it could not be checked.';
const system = async (host: string) => (await lookup(host, { all: true, order: 'ipv4first' })).map((a) => a.address);

/** Looks a name up on this computer. Some hosts report a missing name as a general failure, so public DNS then decides. */
export async function addressesOf(host: string, find = system): Promise<string[]> {
  try {
    return await find(host);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOTFOUND') throw e;
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`;
    const a = await getJson<{ Status: number; Answer?: { type: number; data: string }[] }>(url, { headers: { accept: 'application/dns-json' }, timeoutMs: 4000 }).catch(() => null);
    const found = a?.Answer?.filter((x) => x.type === 1).map((x) => x.data) ?? [];
    if (found.length) return found;
    if (a?.Status === 0 || a?.Status === 3) throw Object.assign(new Error(`${host} has no address`), { code: 'ENOTFOUND' });
    throw e;
  }
}

export const makeSsl = (find: (host: string) => Promise<string[]>, read: typeof readCertificate, revocation: typeof lookUpRevocation, pauseMs = 300, giveUpMs = 12_000, besideMs = 2500): Service => {
 const recent = `certificate check ${++made}`;
 return {
  id: 'ssl',
  perMinute: 120,
  intent: 'SSL_VERIFICATION_CERT',
  title: 'Last Mile Certificate Check',
  description: 'Connects to a host, reads its TLS certificate and says whether it is valid now: trusted chain, matching name, dates, and whether the issuer has revoked it.',
  params: [{ name: 'host', type: 'string', required: true, description: 'Host name or https address, such as example.com or example.com:8443.', aliases: ['domain', 'hostname', 'url', 'key', 'name', 'query', 'q'] }],
  example: { host: 'github.com' },
  mapping: { input: { host: { from: 'host' } }, output: { certificate_valid: { path: 'certificate_valid' } } },
  async run(q) {
    const { host, port } = parseHost(q.host);
    // Remembered for a minute when there is a verdict, so repeated questions do not mean repeated connections.
    return cached(`${recent} ${host} ${port}`, (r) => ('certificate_valid' in r.fields ? 60_000 : 0), () => check(host, port));
  },
 };

 async function check(host: string, port: number): Promise<Reply> {
    const as_of = nowIso();
    const sources = [{ name: `TLS connection to ${host}`, url: `https://${host.includes(':') ? `[${host}]` : host}${port === 443 ? '' : `:${port}`}`, read_at: as_of }];

    let addresses: string[];
    try {
      addresses = isIP(host) ? [host] : await find(host);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? '';
      if (code !== 'ENOTFOUND' && code !== 'ENODATA') throw new SourcesDown('The name could not be looked up just now. Try again shortly.');
      return { fields: { host }, answer: `${host} does not exist or has no address, so there is no certificate to check.`, as_of, sources };
    }
    if (!addresses.length || !addresses.every(isPublicAddress)) throw new BadInput(`${host} does not point to a public address, so it was not contacted.`);

    let tries = 0;
    let c: Certificate;
    try {
      c = await patiently((i) => { tries = i + 1; return read(addresses[i % addresses.length], port, host); }, pauseMs, besideMs, giveUpMs);
    } catch (e) {
      const failure = (e as NodeJS.ErrnoException).code ?? (e as Error).message;
      return { fields: { host, port }, answer: `The certificate for ${host} could not be confirmed: ${tries} connection${tries > 1 ? 's' : ''} to port ${port} failed (${failure}), so this is not a verdict either way.`, as_of, sources, limits: [LIMIT] };
    }
    let status = 'not checked';
    let revoked: string | null = null;
    if (c.trusted && c.lists.length) {
      try {
        revoked = await revocation(c.lists[0], c.serial);
        status = revoked ? 'revoked' : 'not revoked';
      } catch (e) { console.warn(`source failed: revocation list: ${(e as Error).message}`); }
    }
    const valid = c.trusted && !revoked;
    const days = Math.floor((Date.parse(c.valid_to) - Date.now()) / 86_400_000);
    const until = c.valid_to.slice(0, 10);
    return {
      fields: { certificate_valid: valid, host, port, ...(valid ? {} : { problem: revoked ? 'CERT_REVOKED' : c.error }), revocation: status, ...(revoked ? { revoked_on: revoked } : {}), issuer: c.issuer, subject: c.subject, valid_from: c.valid_from, valid_to: c.valid_to, days_left: days, names: c.names.slice(0, 20), protocol: c.protocol, sha256_fingerprint: c.fingerprint },
      answer: valid
        ? `Yes, the certificate for ${host} is valid. It was issued by ${c.issuer} and runs until ${until}, ${days} days from now.`
        : `No, the certificate for ${host} is not valid: ${revoked ? `its issuer, ${c.issuer}, revoked it on ${revoked}` : explain(c.error ?? 'an unknown error')}. ${days < 0 ? `It ended on ${until}.` : `Its dates run until ${until}.`}`,
      as_of,
      sources: status === 'not checked' ? sources : [...sources, { name: 'Revocation list from the issuer', url: c.lists[0], read_at: nowIso() }],
      limits: c.trusted && status === 'not checked' ? [LIMIT, NOT_CHECKED] : [LIMIT],
    };
 }
};

export const ssl = makeSsl(addressesOf, readCertificate, lookUpRevocation);
