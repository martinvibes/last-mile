import { getJson, stamped } from './fetch.ts';
import { SourcesDown, type Source } from './types.ts';

export const TYPES: Record<string, number> = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257 };
const CODES = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'];
const resolvers = [
  { name: 'Cloudflare DNS', base: 'https://cloudflare-dns.com/dns-query' },
  { name: 'Google Public DNS', base: 'https://dns.google/resolve' },
];
type Answer = { Status: number; AD?: boolean; Answer?: { name: string; type: number; TTL: number; data: string }[] };
export type Lookup = {
  /** 0 is an answer, 3 is a name that does not exist. Anything else means both resolvers met an error. */
  code: number; status: string; records: string[]; ttl?: number; alias?: string; validated: boolean;
  sources: Source[];
  /** Which resolver met an error, and which error. */
  refused?: string;
};
const tidy = (type: string, data: string) => (type === 'TXT' ? (data.match(/"((?:[^"\\]|\\.)*)"/g)?.map((p) => p.slice(1, -1).replace(/\\(.)/g, '$1')).join('') ?? data) : data);

/** Asks the first resolver, and the second when the first cannot say. */
export async function resolve(name: string, type: string): Promise<Lookup> {
  let last: Lookup | undefined;
  for (const r of resolvers) {
    const url = `${r.base}?name=${encodeURIComponent(name)}&type=${type}`;
    let a: Answer, read_at: string;
    try {
      ({ value: a, read_at } = await stamped(url, 60_000, () => getJson<Answer>(url, { headers: { accept: 'application/dns-json' }, timeoutMs: 5000 })));
    } catch (e) {
      console.warn(`source failed: ${r.name}: ${(e as Error).message}`);
      continue;
    }
    const all = a.Answer ?? [];
    const hits = all.filter((x) => x.type === TYPES[type]);
    const out: Lookup = {
      code: a.Status, status: CODES[a.Status] ?? `error ${a.Status}`, records: hits.map((x) => tidy(type, x.data)), validated: a.AD === true,
      ...(hits.length ? { ttl: Math.min(...hits.map((x) => x.TTL)) } : {}), alias: all.find((x) => x.type === TYPES.CNAME)?.data,
      sources: [...(last?.sources ?? []), { name: r.name, url, read_at }],
    };
    if (a.Status === 0 || a.Status === 3) return { ...out, sources: out.sources.slice(-1) };
    last = { ...out, refused: `${r.name} got error code ${a.Status}` };
  }
  if (!last) throw new SourcesDown('Neither DNS resolver could be reached just now. Try again shortly.');
  return last;
}
