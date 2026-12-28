import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import { TYPES, resolve } from '../kit/doh.ts';
import { BadInput, type Service } from '../kit/types.ts';

export function parseType(s: string): string {
  const text = s.trim().replace(/^an?\s+(?=\S)/i, '').replace(/\bquad[\s-]?a\b/i, 'AAAA');
  const found = /\b(AAAA|CNAME|CAA|SOA|PTR|SRV|TXT|MX|NS|A)\b/i.exec(text);
  if (!found) throw new BadInput(`"${s}" is not a supported record type. Use one of ${Object.keys(TYPES).join(', ')}.`);
  return found[1].toUpperCase();
}

export function parseName(s: string): string {
  const text = s.trim();
  if (isIP(text)) return text;
  const name = domainToASCII(text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '')).toLowerCase();
  if (!name || name.length > 253 || !name.split('.').every((l) => /^(?!-)[a-z0-9_-]{1,63}(?<!-)$/.test(l))) throw new BadInput(`"${text}" is not a domain name. Send something like example.com.`);
  return name;
}

/** The name that holds the PTR record of an address. Other names pass through. */
export function reverseName(name: string): string {
  if (isIP(name) === 4) return `${name.split('.').reverse().join('.')}.in-addr.arpa`;
  if (isIP(name) !== 6) return name;
  const [head, tail] = new URL(`http://[${name}]`).hostname.slice(1, -1).split('::').map((h) => (h ? h.split(':') : []));
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return `${groups.map((g) => g.padStart(4, '0')).join('').split('').reverse().join('.')}.ip6.arpa`;
}

export const dns: Service = {
  id: 'dns',
  intent: 'DNS_RECORD_LOOKUP_GENERAL',
  title: 'Last Mile DNS Lookup',
  description: 'Looks up A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV and PTR records for a name and says whether any exist, with their values.',
  params: [
    { name: 'name', type: 'string', required: true, description: 'Domain name, such as example.com. For PTR, an IP address also works.', aliases: ['domain', 'host', 'hostname', 'key', 'query', 'q'] },
    { name: 'record_type', type: 'string', required: true, description: 'A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV or PTR.', aliases: ['type', 'record', 'rrtype'] },
  ],
  example: { name: 'google.com', record_type: 'MX' },
  mapping: { input: { name: { from: 'name' }, record_type: { from: 'record_type' } }, output: { has_record: { path: 'has_record' } } },
  async run(q) {
    const type = parseType(q.record_type);
    const asked = parseName(q.name);
    const name = type === 'PTR' ? reverseName(asked) : asked;
    const { code, records, ttl, alias, validated, sources, refused } = await resolve(name, type);
    const as_of = sources.at(-1)!.read_at;
    if (refused) {
      return {
        fields: { name: asked, record_type: type },
        answer: `The ${type} records of ${asked} could not be confirmed: either the domain's name servers are failing or its DNSSEC signatures do not check out (${refused}), so this is not a yes or a no.`,
        as_of, sources,
      };
    }
    return {
      fields: { has_record: records.length > 0, name: asked, record_type: type, records, ...(ttl === undefined ? {} : { ttl_seconds: ttl }), name_exists: code !== 3 || alias !== undefined, dnssec_validated: validated },
      answer: records.length
        ? `Yes, ${asked} has ${records.length} ${type} record${records.length > 1 ? 's' : ''}: ${records.slice(0, 5).map((v) => (type === 'TXT' ? v : v.replace(/\.$/, ''))).join('; ')}${records.length > 5 ? `; and ${records.length - 5} more` : ''}.`
        : code === 3 && !alias
          ? `No, ${asked} has no ${type} record: the name ${name === asked ? '' : `${name} `}does not exist in DNS.`
          : `No, ${asked} has no ${type} record${alias && type !== 'CNAME' ? `. It is an alias for ${alias.replace(/\.$/, '')}, which has none either` : ', although the name exists'}.`,
      as_of, sources,
    };
  },
};
