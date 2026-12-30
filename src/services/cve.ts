import { firstOf, getJson, HttpError, stamped } from '../kit/fetch.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';

/** Names that the CVE record itself uses. A name that covers several numbers, such as Spectre, is left out. */
const NAMES: Record<string, string> = {
  Log4Shell: 'CVE-2021-44228', Heartbleed: 'CVE-2014-0160', Shellshock: 'CVE-2014-6271', BlueKeep: 'CVE-2019-0708', Zerologon: 'CVE-2020-1472', PrintNightmare: 'CVE-2021-34527', 'Dirty COW': 'CVE-2016-5195', 'Dirty Pipe': 'CVE-2022-0847',
  Spring4Shell: 'CVE-2022-22965', ProxyLogon: 'CVE-2021-26855', regreSSHion: 'CVE-2024-6387', 'Citrix Bleed': 'CVE-2023-4966', POODLE: 'CVE-2014-3566', 'Baron Samedit': 'CVE-2021-3156', Meltdown: 'CVE-2017-5754', React2Shell: 'CVE-2025-55182',
};
const NAMED = Object.entries(NAMES).map(([name, id]) => ({ name, id, re: new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(' ', '[\\s_-]?')}(?![\\p{L}\\p{N}])`, 'giu') }));
/** Puts the CVE number in the place of each well-known name whose number is not given too. */
export function withNumbers(s: string): { text: string; known: { name: string; id: string }[] } {
  const known = NAMED.filter((n) => s.search(n.re) >= 0 && !s.toUpperCase().includes(n.id));
  return { text: known.reduce((t, n) => t.replace(n.re, n.id), s), known };
}
export const saysWhich = (known: { name: string; id: string }[]): string => known.map((k) => `${k.name} is ${k.id}. `).join('');

export function parseCveId(asked: string): string {
  const s = /\d{4}[\s_\p{Pd}\u2212]+\d{4}/u.test(asked) ? asked : withNumbers(asked).text;
  const m = /(?:^|[^\d])(\d{4})[\s_-]+(\d{4,})(?!\d)/.exec(s.replace(/[\p{Pd}\u2212]/gu, '-'));
  if (!m) throw new BadInput(`"${asked}" does not contain a CVE id. Send something like CVE-2021-44228.`);
  return `CVE-${m[1]}-${m[2]}`;
}

type Metric = { source: string; cvssData: { version: string; baseScore: number; baseSeverity?: string; vectorString?: string } };
type Score = { score: number; version: string; severity: string; vector?: string; source: string };
/** The NVD names some scorers by an internal id only. */
const scorer = (s: string) => (s === 'nvd@nist.gov' ? 'NVD' : s === '134c704f-9b21-4f2e-91b3-4a467353bcc0' ? 'CISA' : /^[0-9a-f-]{36}$/i.test(s) ? 'the organisation that published the CVE' : s);
const asScore = (m: Metric): Score => ({ score: m.cvssData.baseScore, version: m.cvssData.version, severity: m.cvssData.baseSeverity ?? '', vector: m.cvssData.vectorString, source: scorer(m.source) });

/** NVD's own v3.1 score, then its v3.0 score, then a v3 score from anyone else. */
export function pickScore(metrics: Record<string, any>): Score | null {
  const v3: Metric[] = [...(metrics.cvssMetricV31 ?? []), ...(metrics.cvssMetricV30 ?? [])];
  const best = v3.find((m) => m.source === 'nvd@nist.gov') ?? v3[0];
  return best ? asScore(best) : null;
}
/** Newer flaws are sometimes scored under v4 only. */
function pickV4(metrics: Record<string, any>): Score | null {
  const v4: Metric[] = metrics.cvssMetricV40 ?? [], best = v4.find((m) => m.source === 'nvd@nist.gov') ?? v4[0];
  return best ? asScore(best) : null;
}
const isV3 = (s?: Score | null) => Boolean(s?.version.startsWith('3'));

type Record_ = { status: string; score: Score | null; v2: number | null; description: string; published: string; references: string[] };
const english = (d: { lang: string; value: string }[] = []) => (d.find((x) => x.lang.startsWith('en')) ?? d[0])?.value.replace(/\s+/g, ' ').trim() ?? '';

function fromNvd(c: any): Record_ {
  const metrics = c.metrics ?? {};
  return { status: c.vulnStatus ?? '', score: pickScore(metrics) ?? pickV4(metrics), v2: metrics.cvssMetricV2?.[0]?.cvssData.baseScore ?? null, description: english(c.descriptions), published: (c.published ?? '').slice(0, 10), references: (c.references ?? []).map((r: any) => r.url) };
}

function fromCveOrg(c: any): Record_ {
  const parts = [c.containers?.cna, ...(c.containers?.adp ?? [])].filter(Boolean);
  const all = parts.flatMap((p: any) => (p.metrics ?? []).map((m: any) => ({ by: p.providerMetadata?.shortName ?? 'the CVE record', d: m.cvssV3_1 ?? m.cvssV3_0 ?? m.cvssV4_0 }))).filter((m: any) => m.d);
  const s = all.find((m: any) => String(m.d.version).startsWith('3')) ?? all[0];
  return { status: c.cveMetadata.state, score: s ? { score: s.d.baseScore, version: s.d.version, severity: s.d.baseSeverity ?? '', vector: s.d.vectorString, source: s.by } : null, v2: null, description: english(c.containers?.cna?.descriptions), published: (c.cveMetadata.datePublished ?? '').slice(0, 10), references: (c.containers?.cna?.references ?? []).map((r: any) => r.url) };
}

/** A scored record rarely changes. A missing record or score may be filled in at any time. */
const keep = (r: Record_ | null): number => (isV3(r?.score) ? 24 * 3600_000 : 10 * 60_000);
/** A 404 means the source answered and has no such record. */
const orMissing = (e: unknown): null => { if (e instanceof HttpError && e.status === 404) return null; throw e; };

export const cve: Service = {
  id: 'cve',
  intent: 'CVE_LOOKUP_CVSS',
  title: 'Last Mile CVE Lookup',
  description: 'CVSS v3 base score (or v4 where there is no v3), severity, description and references for a CVE id, from the US National Vulnerability Database and checked against CVE.org.',
  params: [{ name: 'cve_id', type: 'string', required: true, description: 'CVE id, such as CVE-2021-44228.', aliases: ['cve', 'id', 'key', 'query', 'q'] }],
  example: { cve_id: 'CVE-2021-44228' },
  mapping: { input: { cve_id: { from: 'cve_id', how: 'The CVE id in the question, such as CVE-2021-44228.' } }, output: { cvss_score: { path: 'cvss_score' } } },
  async run(q) {
    const id = parseCveId(q.cve_id), named = saysWhich(withNumbers(q.cve_id).known.filter((k) => k.id === id));
    const live = `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`;
    const copy = `https://raw.githubusercontent.com/fkie-cad/nvd-json-data-feeds/main/${id.slice(0, 8)}/${id.slice(0, -2)}xx/${id}.json`;
    const org = `https://cveawg.mitre.org/api/cve/${id}`;
    const [nvd, other] = await Promise.all([
      stamped(`cve ${id}`, (r) => keep(r.value), () => firstOf([
        { name: 'National Vulnerability Database (NVD)', run: async () => { const b = await getJson<any>(live, { timeoutMs: 6000 }); return b.vulnerabilities?.[0] ? fromNvd(b.vulnerabilities[0].cve) : null; } },
        { name: 'Daily copy of the NVD (fkie-cad)', run: async () => { const r = await getJson<any>(copy); return fromNvd(r); } },
      ])).catch(() => null),
      stamped(org, keep, () => getJson<any>(org).then(fromCveOrg).catch(orMissing)).catch((e: Error) => { console.warn(`source failed: CVE.org: ${e.message}`); return null; }),
    ]);
    if (!nvd && !other) throw new SourcesDown('Neither the National Vulnerability Database nor CVE.org could be reached just now. Try again shortly.');

    const as_of = (nvd ?? other)!.read_at;
    const sources: Source[] = [];
    if (nvd) sources.push({ name: nvd.value.name, url: nvd.value.failed.length ? copy : live, read_at: nvd.read_at });
    if (other) sources.push({ name: 'CVE.org', url: org, read_at: other.read_at });
    const main = nvd?.value.value ?? other?.value ?? null;
    const out = nvd ? '' : ' NVD could not be reached just now, so this comes from CVE.org alone.';

    if (!main) return { fields: { cve_id: id, found: false }, answer: `${named}${id} was not found ${nvd && other ? 'in the NVD or at CVE.org' : nvd ? 'in the NVD (CVE.org could not be reached just now)' : 'at CVE.org'}, so it has no score.${out}`, as_of, sources };
    if (/^rejected$/i.test(main.status) || /^rejected$/i.test(other?.value?.status ?? '')) {
      return { fields: { cve_id: id, found: true, status: 'REJECTED', description: main.description }, answer: `${named}${id} was rejected, which means it is not a valid vulnerability record, so it has no score. ${main.description}`.trim(), as_of, sources };
    }

    const both = [main.score, other?.value?.score], score = both.find(isV3) ?? both.find(Boolean) ?? null;
    const short = main.description.length > 400 ? `${main.description.slice(0, 400).replace(/\s+\S*$/, '')}…` : main.description;
    // A v3 score and a v4 score are on different scales, so one cannot check the other.
    const check = isV3(score) === isV3(other?.value?.score) ? other?.value?.score : undefined;
    return {
      fields: { cve_id: id, found: true, ...(score ? { cvss_score: score.score, cvss_version: score.version, severity: score.severity, vector: score.vector, scored_by: score.source } : {}), ...(main.v2 !== null ? { cvss_v2_score: main.v2 } : {}), status: main.status, description: main.description, published: main.published, references: main.references.slice(0, 10) },
      answer: `${named}${score
        ? `The CVSS v${score.version} base score of ${id} is ${score.score}${score.severity ? ` (${score.severity.toLowerCase()})` : ''}, scored by ${score.source}.${nvd && check && check.score !== score.score ? ` ${check.source} scored it ${check.score}.` : ''}${isV3(score) ? '' : ' It has no CVSS v3 score, and the two scales differ.'}`
        : `${id} has no CVSS v3 score${nvd ? '' : ' at CVE.org'}${main.v2 !== null ? `; its older v2 score is ${main.v2}, which is on a different scale` : ''}.`} ${short}${out}`,
      as_of, sources,
      checks: score && check && nvd ? { cve_org_score: check.score, agrees: check.score === score.score } : undefined,
    };
  },
};
