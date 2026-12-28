import { resolve, type Lookup } from '../kit/doh.ts';
import { BadInput, type Service } from '../kit/types.ts';
import { parseName, parseType } from './dns.ts';

/** Selector names used by the large mail providers. DNS has no way to list a domain's own. */
const SELECTORS = 'google selector1 selector2 default k1 k2 k3 s1 s2 mail dkim smtp fm1 zoho sig1 protonmail'.split(' ');
const MAX_LOOKUPS = 10; // RFC 7208, section 4.6.4

type Spf = { record: string; ends_with?: string; redirects_to?: string; dns_lookups: number; problem?: string };
type Dmarc = { record: string; policy: string; percent: number; found_at: string; reports_to?: string };

const isSpf = (r: string) => /^v=spf1(\s|$)/i.test(r);

/** How many DNS lookups a receiver must make to read this record, including the records it points to. */
async function countLookups(record: string, depth = 0): Promise<number> {
  const terms = record.split(/\s+/).slice(1).map((t) => t.replace(/^[+?~-]/, ''));
  const own = terms.filter((t) => /^(include:|a$|a[:/]|mx$|mx[:/]|ptr|exists:|redirect=)/i.test(t));
  if (own.length > MAX_LOOKUPS || depth > 5) return own.length;
  const next = own.map((t) => /^(?:include:|redirect=)(\S+)$/i.exec(t)?.[1]).filter((n): n is string => Boolean(n) && !n!.includes('%'));
  const inner = await Promise.all(next.map(async (n) => {
    const r = (await resolve(n.toLowerCase(), 'TXT').catch(() => null))?.records.find(isSpf);
    return r ? countLookups(r, depth + 1) : 0;
  }));
  return own.length + inner.reduce((a, b) => a + b, 0);
}

async function readSpf(txt: Lookup): Promise<Spf | null> {
  const found = txt.records.filter(isSpf);
  if (!found.length) return null;
  const record = found[0], rule = (r: string) => /\s([+?~-]?all)(?=\s|$)/i.exec(r)?.[1].toLowerCase().replace(/^all$/, '+all');
  let ends_with = rule(record), at = record, redirects_to: string | undefined;
  // "redirect=" hands the whole decision to another record. It counts only where there is no "all" rule.
  for (let i = 0; i < 5 && !ends_with; i++) {
    const to = /\sredirect=([^\s%]+)/i.exec(at)?.[1].toLowerCase();
    const next = to && (await resolve(to, 'TXT').catch(() => null))?.records.find(isSpf);
    if (!next) break;
    redirects_to ??= to; at = next; ends_with = rule(next);
  }
  const dns_lookups = await countLookups(record);
  const problem = found.length > 1 ? 'There is more than one SPF record, so receivers treat it as broken.'
    : ends_with === '+all' ? 'SPF allows any server in the world to send.'
      : dns_lookups > MAX_LOOKUPS ? `SPF needs ${dns_lookups} DNS lookups when the limit is 10, so receivers may treat it as broken.` : undefined;
  return { record, ...(ends_with ? { ends_with } : {}), ...(redirects_to ? { redirects_to } : {}), dns_lookups, ...(problem ? { problem } : {}) };
}

/** Looks at the domain, then at each parent, as receivers do. */
async function readDmarc(domain: string): Promise<Dmarc | null> {
  const labels = domain.split('.');
  for (let i = 0; i < labels.length - 1; i++) {
    const at = `_dmarc.${labels.slice(i).join('.')}`;
    const l = await resolve(at, 'TXT');
    if (l.refused) throw new Error(l.status);
    const record = l.records.find((r) => /^v=DMARC1\b/i.test(r));
    if (!record) continue;
    const tags = Object.fromEntries(record.split(';').map((t) => t.trim().split(/\s*=\s*/)).filter((t) => t.length === 2).map(([k, v]) => [k.toLowerCase(), v]));
    const policy = ((i > 0 ? tags.sp : undefined) ?? tags.p ?? 'none').toLowerCase();
    return { record, policy, percent: /^\d+$/.test(tags.pct ?? '') ? Number(tags.pct) : 100, found_at: at, ...(tags.rua ? { reports_to: tags.rua } : {}) };
  }
  return null;
}

async function readDkim(domain: string, selector?: string): Promise<{ selectors: string[]; withdrawn?: string[]; note?: string }> {
  // A name server says a name does not exist only when nothing sits below it either.
  if ((await resolve(`_domainkey.${domain}`, 'TXT')).code === 3 && !selector) return { selectors: [], note: 'No DKIM keys are published under this domain.' };
  const tried = selector ? [selector] : SELECTORS;
  const hits = await Promise.all(tried.map((s) => resolve(`${s}._domainkey.${domain}`, 'TXT').then((l) => (l.records.some((r) => /(^|;)\s*p\s*=\s*[^;\s]/i.test(r)) ? 'key' : l.records.some((r) => /(^|;)\s*p\s*=\s*(;|$)/i.test(r)) ? 'withdrawn' : ''), () => '')));
  const selectors = tried.filter((_, i) => hits[i] === 'key'), withdrawn = tried.filter((_, i) => hits[i] === 'withdrawn');
  if (withdrawn.length) return { selectors, withdrawn, note: `The key under ${withdrawn.join(', ')} was withdrawn: its record is still there with an empty key, so mail signed with it fails.` };
  return selectors.length ? { selectors } : { selectors, note: selector ? `No DKIM key was found for the selector ${selector}.` : 'No key was found under the usual selector names. That does not mean there is none, because a domain can use any name.' };
}

export const email: Service = {
  id: 'email-security',
  intent: 'EMAIL_SECURITY_GENERAL',
  title: 'Last Mile Email Security Check',
  description: "Looks up an email domain's MX, TXT, SPF, DKIM or DMARC record, says whether the DNS lookup succeeded, and judges whether forged mail in the domain's name would be stopped, with the reasons.",
  params: [
    { name: 'domain', type: 'string', required: true, description: 'Email domain, such as example.com. An email address also works.', aliases: ['name', 'host', 'email', 'key', 'query', 'q'] },
    { name: 'record_type', type: 'string', required: false, description: 'MX, TXT, SPF, DKIM, DMARC, BIMI, MTA-STS, A, AAAA, CNAME, NS, SOA or CAA. MX when left out.', aliases: ['type', 'record', 'rrtype'] },
    { name: 'selector', type: 'string', required: false, description: 'DKIM selector, when you know it. The usual names are tried otherwise.', aliases: ['dkim_selector'] },
  ],
  example: { domain: 'google.com', record_type: 'MX' },
  mapping: { input: { domain: { from: 'domain' }, record_type: { from: 'record_type' } }, output: { lookup_ok: { path: 'lookup_ok' } } },
  async run(q) {
    // A question, or a list, still names a domain.
    const said = [...new Set(q.domain.match(/(?:[\p{L}\p{N}_-]+\.)+\p{L}[\p{L}\p{N}-]+/gu) ?? [])], several = /[\s,;]/.test(q.domain.trim()) && said.length > 0;
    const asked = parseName((several ? said[0] : q.domain).replace(/^mailto:/i, '').replace(/^[^\s@]+@/, ''));
    const domain = asked.replace(/^(?:[a-z0-9_-]+\.)?_(?:dmarc|domainkey)\./, '');
    if (!domain.includes('.')) throw new BadInput(`"${q.domain}" is not an email domain. Send something like example.com.`);
    const selector = q.selector?.trim().toLowerCase();
    if (selector && !/^[a-z0-9._-]{1,63}$/.test(selector)) throw new BadInput(`"${q.selector}" is not a DKIM selector.`);
    const word = /\b(DMARC|SPF|DKIM|BIMI|MTA-STS)\b/i.exec(q.record_type ?? '')?.[1].toUpperCase();
    // Real record types that say nothing about mail, and requests for everything, get the overview that comes with MX.
    const unread = /\b(DNSKEY|DS|TLSA|SSHFP|NAPTR|HTTPS|SVCB|RRSIG|NSEC3?|TLS-RPT|TLSRPT)\b/i.exec(q.record_type ?? '')?.[1].toUpperCase();
    const overview = /^\W*(?:all|any|every(?:thing)?|full|e-?mail|security|auth\w*|spoof\w*|anti-?spoofing)\b/i.test(q.record_type ?? '');
    const type = word ?? parseType(unread || overview ? 'MX' : q.record_type ?? 'MX');

    // Everything about forged mail is extra: when it cannot be read, the lookup that was asked for still counts.
    // Slow name servers get eight seconds, so that they cannot hold it up either.
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<undefined>((ok) => { timer = setTimeout(() => ok(undefined), 8000); timer.unref?.(); });
    const extra = <T>(work: Promise<T>) => Promise.race([work.catch(() => undefined), late]);
    const dkimWork = extra(readDkim(domain, selector));
    const name = asked !== domain ? asked : word === 'DMARC' ? `_dmarc.${domain}` : word === 'BIMI' ? `default._bimi.${domain}` : word === 'MTA-STS' ? `_mta-sts.${domain}` : word === 'DKIM' ? `${selector ?? (await dkimWork)?.selectors[0] ?? ''}._domainkey.${domain}`.replace(/^\./, '') : domain;
    const [main, exists, spf, mx, dmarc, dkim] = await Promise.all([
      resolve(name, word ? 'TXT' : type), extra(resolve(domain, 'A')), extra(resolve(domain, 'TXT').then((l) => (l.refused ? undefined : readSpf(l)))), extra(resolve(domain, 'MX')), extra(readDmarc(domain)), dkimWork,
    ]);
    const records = word === 'SPF' ? main.records.filter(isSpf) : main.records;
    const ok = main.code === 0;
    const gone = exists?.code === 3 && (name === domain ? !ok : true);
    clearTimeout(timer);

    const label = `${type} lookup for ${asked === domain ? domain : asked}`;
    const refusesMail = (l?: Lookup) => l?.code === 0 && l.records.length === 1 && /^0 \.?$/.test(l.records[0]);
    const say = [...(unread ? [`This service does not read ${unread} records, so here is the mail record instead.`] : []), ok && type === 'MX' && refusesMail(main)
      ? `The ${label} succeeded (NOERROR): one null MX record ("0 ."), which means the domain accepts no mail.`
      : ok
      ? `The ${label} succeeded (NOERROR): ${records.length ? `${records.length} record${records.length > 1 ? 's' : ''}, ${records.slice(0, 3).map((r) => (r.length > 120 ? `${r.slice(0, 120)}…` : r.replace(/\.$/, ''))).join('; ')}${records.length > 3 ? '; and more' : ''}` : `no ${type} record is published, although the name exists`}.`
      : `The ${label} failed (${main.status}): ${main.code === 3 ? (name !== domain && exists?.code === 0 ? `${name} does not exist, so no ${type} record is published. ${domain} itself exists` : 'the name does not exist in DNS') : 'its name servers returned an error or its DNSSEC signatures do not check out'}.`];

    let protection: string | undefined;
    if (!gone && dmarc !== undefined && spf !== undefined) {
      const enforced = dmarc !== null && dmarc.policy !== 'none';
      protection = enforced ? (dmarc.percent >= 100 ? 'strong' : 'partial') : spf && !spf.problem ? 'weak' : 'none';
      const policy = !dmarc ? 'There is no DMARC record, so nothing tells receivers to refuse forged mail'
        : !enforced ? "The DMARC policy is p=none, which only asks for reports and does not stop anything"
          : `DMARC tells receivers to ${dmarc.policy} mail that fails the checks${dmarc.percent < 100 ? `, but only for ${dmarc.percent}% of it` : ''}`;
      const spfSays = !spf ? 'no SPF record' : spf.problem ? spf.problem.replace(/\.$/, '').replace(/^There/, 'there') : spf.ends_with ? `SPF ends in ${spf.ends_with}${spf.redirects_to ? ` (set by ${spf.redirects_to}, which it points to)` : ''}` : 'SPF has no "all" rule, so it does not say what to do with other senders';
      say.push(`Protection against forged mail is ${protection}. ${policy}; ${spfSays}; ${dkim?.selectors.length ? dkim.selectors.length === SELECTORS.length ? 'a DKIM key is returned for every name tried, so the domain answers for any name' : `DKIM key found (selector ${dkim.selectors.join(', ')})` : dkim?.withdrawn?.length === SELECTORS.length ? 'every DKIM name tried returns a withdrawn key, so no signature is valid' : dkim?.withdrawn ? `the DKIM key found (selector ${dkim.withdrawn.join(', ')}) has been withdrawn` : dkim ? 'no DKIM key found under the usual names' : 'the DKIM keys could not be read just now'}.`);
      if (type !== 'MX' && mx?.code === 0 && refusesMail(mx)) say.push('The domain does not receive mail: its MX record says so.');
      else if (mx?.code === 0 && !mx.records.length) say.push(exists?.records.length ? 'It has no MX record, so senders try its own address (A record) instead.' : 'The domain does not receive mail: it has no MX record and no address.');
    } else if (!gone) say.push('The records that stop forged mail could not all be read just now, so protection was not judged.');

    return {
      fields: {
        lookup_ok: ok, domain: asked, record_type: type, dns_status: main.status, records,
        ...(protection ? { spoofing_protection: protection } : {}),
        ...(spf ? { spf } : {}), ...(dmarc ? { dmarc } : {}), ...(dkim && !gone ? { dkim } : {}),
      },
      answer: say.join(' '),
      as_of: main.sources.at(-1)!.read_at,
      sources: main.sources,
      limits: [...(several && said.length > 1 ? [`Only ${asked} was checked. Send ${said.slice(1, 4).join(', ')} separately.`] : []), 'This reads DNS records only. It does not inspect a particular message, its headers or its attachments.'],
    };
  },
};
