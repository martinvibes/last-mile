import { firstOf, getJson, HttpError, stamped } from '../kit/fetch.ts';
import { nowIso } from '../kit/num.ts';
import { BadInput, SourcesDown, type Reply, type Service, type Source } from '../kit/types.ts';
import { cve, parseCveId, saysWhich, withNumbers } from './cve.ts';

const RULE = "patch-now: CISA lists it as exploited, or EPSS is 50% or more, or CVSS is 9.0 or more with EPSS of 10% or more. soon: CVSS is 7.0 or more, or EPSS is 10% or more. later: everything else.";
const MOST = 10;

type Kev = { cveID: string; vendorProject: string; product: string; dateAdded: string; dueDate: string; requiredAction: string; knownRansomwareCampaignUse?: string };
type Catalogue = { released: string; byId: Map<string, Kev> };
const KEV_PAGE = 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog';
const KEV_FILES = [
  { name: "CISA's Known Exploited Vulnerabilities catalogue", url: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json' },
  { name: "CISA's catalogue, from its GitHub copy", url: 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json' },
];
const readKev = () => stamped('kev', 3600_000, () => firstOf(KEV_FILES.map((f) => ({
  name: f.name,
  run: async (): Promise<Catalogue> => {
    const b = await getJson<{ dateReleased: string; vulnerabilities: Kev[] }>(f.url, { timeoutMs: 9000 });
    if (!b.vulnerabilities?.length) throw new Error('the list is empty');
    return { released: b.dateReleased.slice(0, 10), byId: new Map(b.vulnerabilities.map((v) => [v.cveID, v])) };
  },
}))));

type Epss = { epss: number; percentile: number; date: string };
const readEpss = (ids: string[]) => {
  const url = `https://api.first.org/data/v1/epss?cve=${ids.join(',')}`;
  return stamped(url, 3600_000, async () => new Map((await getJson<{ data: { cve: string; epss: string; percentile: string; date: string }[] }>(url)).data.map((d): [string, Epss] => [d.cve, { epss: Number(d.epss), percentile: Number(d.percentile), date: d.date }])));
};

const LEVELS = ['patch-now', 'soon', 'later'] as const;
type Level = (typeof LEVELS)[number];
/** Undefined when nothing is known that could rank it. */
function rank(cvss: number | undefined, epss: number | undefined, kev: boolean): Level | undefined {
  if (kev || (epss ?? 0) >= 0.5 || ((cvss ?? 0) >= 9 && (epss ?? 0) >= 0.1)) return 'patch-now';
  if ((cvss ?? 0) >= 7 || (epss ?? 0) >= 0.1) return 'soon';
  return cvss === undefined ? undefined : 'later';
}
const percent = (x: number) => (x > 0.999 && x < 1 ? 'over 99.9%' : x < 0.001 ? 'under 0.1%' : `${Number((x * 100).toPrecision(3))}%`);

/** GitHub's advisory numbers, which package scanners report, as the CVE numbers that CISA, EPSS and NVD use. */
const ghsas = (s: string) => [...new Set((s.match(/GHSA(?:-[0-9a-z]{4}){3}/gi) ?? []).map((g) => `GHSA${g.slice(4).toLowerCase()}`))];
async function cveFor(ghsa: string): Promise<{ ghsa: string; cve: string; source: Source }> {
  const url = `https://api.osv.dev/v1/vulns/${ghsa}`;
  const { value, read_at } = await stamped(url, 3600_000, () => getJson<{ aliases?: string[]; database_specific?: { severity?: string } }>(url, { timeoutMs: 6000 })).catch((e) => {
    if (e instanceof HttpError && e.status === 404) throw new BadInput(`The OSV database does not know ${ghsa}. Check the number, or send the CVE id.`);
    throw new SourcesDown(`${ghsa} could not be turned into a CVE id just now. Send the CVE id, or try again shortly.`);
  });
  const cve = value.aliases?.find((a) => /^CVE-/.test(a)), level = value.database_specific?.severity;
  if (!cve) throw new BadInput(`${ghsa} has no CVE number, and the sources used here rank only CVE numbers.${level ? ` GitHub rates it ${level}.` : ''}`);
  return { ghsa, cve, source: { name: 'OSV, for the advisory number', url: `https://osv.dev/vulnerability/${ghsa}`, read_at } };
}

export const triage: Service = {
  id: 'vuln-triage',
  intent: 'VULNERABILITY_TRIAGE_GENERAL',
  title: 'Last Mile Vulnerability Triage',
  description: "Gives a CVE's CVSS base score and says whether to patch now, soon or later, using CISA's Known Exploited Vulnerabilities catalogue and the EPSS chance of exploitation. Several CVE ids are ranked, worst first.",
  params: [{ name: 'cve_id', type: 'string', required: true, description: 'CVE id, such as CVE-2021-44228. Up to 10, separated by commas, to rank them.', aliases: ['cve', 'cves', 'cve_ids', 'id', 'ids', 'key', 'query', 'q'] }],
  example: { cve_id: 'CVE-2021-44228' },
  mapping: { input: { cve_id: { from: 'cve_id' } }, output: { cvss_base_score: { path: 'cvss_base_score' } } },
  async run(q) {
    const known = await Promise.all(ghsas(q.cve_id).slice(0, MOST).map(cveFor));
    const famous = withNumbers(known.reduce((s, k) => s.replace(new RegExp(k.ghsa, 'gi'), k.cve), q.cve_id)), r = await rankAll(famous.text);
    return { ...r, answer: `${known.map((k) => `${k.ghsa} is ${k.cve}. `).join('')}${saysWhich(famous.known)}${r.answer}`, sources: [...r.sources, ...known.map((k) => k.source)] };
  },
};

async function rankAll(asked: string): Promise<Reply> {
  const all = [...new Set((asked.match(/(?<!\d)\d{4}[\s_\p{Pd}\u2212]+\d{4,}(?!\d)/gu) ?? [asked]).map(parseCveId))];
  const ids = all.slice(0, MOST);
  const quiet = (what: string) => (e: Error) => { console.warn(`source failed: ${what}: ${e.message}`); return null; };
  const [records, kev, epss] = await Promise.all([Promise.all(ids.map((id) => cve.run({ cve_id: id }))), readKev().catch(quiet('CISA')), readEpss(ids).catch(quiet('EPSS'))]);

  const rows = ids.map((id, i) => {
    const f = records[i].fields as Record<string, any>;
    const k = kev?.value.value.byId.get(id), e = epss?.value.get(id);
    const real = f.found && f.status !== 'REJECTED';
    return { id, f, k, e, real, priority: real || k ? rank(f.cvss_score, e?.epss, Boolean(k)) : undefined };
  });
  const sources: Source[] = [
    ...records[0].sources,
    ...(kev ? [{ name: kev.value.name, url: KEV_PAGE, read_at: kev.read_at, note: `list of ${kev.value.value.released}` }] : []),
    ...(epss ? [{ name: 'EPSS, from FIRST', url: `https://api.first.org/data/v1/epss?cve=${ids.join(',')}`, read_at: epss.read_at }] : []),
  ];
  const limits = [
    ...(epss ? [] : ['EPSS, the estimated chance of exploitation, could not be read just now, so it was not used.']),
    ...(all.length > MOST ? [`Only the first ${MOST} of ${all.length} CVE ids were ranked.`] : []),
    'The priority does not know how exposed or important your own system is. Move internet-facing systems up.',
  ];
  const checks = { rule: RULE };
  const as_of = records[0].as_of ?? nowIso();

  if (rows.length > 1) {
    const at = (r: (typeof rows)[number]) => (r.priority ? LEVELS.indexOf(r.priority) : LEVELS.length);
    rows.sort((a, b) => at(a) - at(b) || Number(Boolean(b.k)) - Number(Boolean(a.k)) || (b.e?.epss ?? 0) - (a.e?.epss ?? 0) || (b.f.cvss_score ?? 0) - (a.f.cvss_score ?? 0));
    return {
      fields: { ranking: rows.map((r) => ({ cve_id: r.id, ...(r.priority ? { priority: r.priority } : {}), ...(r.f.cvss_score === undefined ? {} : { cvss_base_score: r.f.cvss_score }), ...(kev ? { in_cisa_kev: Boolean(r.k) } : {}), ...(r.e ? { epss: r.e.epss } : {}) })) },
      answer: `Fix them in this order, the first being the most urgent: ${rows.map((r, i) => `${i + 1}. ${r.id} (${[r.priority?.replace('-', ' ') ?? 'cannot be ranked yet', r.f.cvss_score === undefined ? 'no CVSS v3 score' : `CVSS v${r.f.cvss_version} base score ${r.f.cvss_score}${r.f.severity ? ` (${String(r.f.severity).toLowerCase()})` : ''}`, r.k ? 'known to be exploited' : '', r.e ? `EPSS ${percent(r.e.epss)}` : ''].filter(Boolean).join(', ')})`).join('; ')}.${kev ? '' : " CISA's list of exploited flaws could not be read just now, so this order may miss one."}`,
      as_of, sources, checks, limits,
    };
  }

  const { id, f, k, e, real, priority } = rows[0];
  const inKev = !kev ? "Whether it is in CISA's Known Exploited Vulnerabilities catalogue could not be checked just now."
    : k ? `It is in CISA's Known Exploited Vulnerabilities catalogue, added ${k.dateAdded}${k.dueDate ? ` with a fix due by ${k.dueDate}` : ''}${/^known$/i.test(k.knownRansomwareCampaignUse ?? '') ? ', and ransomware groups have used it' : ''}.`
      : `It is not in CISA's Known Exploited Vulnerabilities catalogue (list of ${kev.value.value.released}).`;
  const score = !real ? records[0].answer.split('. ')[0].replace(/\.?$/, '.')
    : f.cvss_score === undefined ? `${id} has no CVSS v3 score yet${f.cvss_v2_score === undefined ? '' : `; its older v2 score is ${f.cvss_v2_score}, on a different scale`}.`
      : `The CVSS v${f.cvss_version} base score of ${id} is ${f.cvss_score}${f.severity ? ` (${String(f.severity).toLowerCase()})` : ''}, scored by ${f.scored_by}.${String(f.cvss_version).startsWith('4') ? ' It has no CVSS v3 score, and the two scales differ.' : ''}`;
  const advice = priority === 'patch-now' ? 'Priority: patch now.' : priority === 'soon' ? 'Priority: patch soon.' : priority === 'later' ? 'Priority: patch later, in the normal cycle.' : real ? 'It cannot be ranked until it has a score.' : '';
  const about = real && f.description ? (f.description.length > 260 ? `${f.description.slice(0, 260).replace(/\s+\S*$/, '')}…` : f.description) : '';
  return {
    fields: {
      cve_id: id, ...(real || k ? {} : { found: f.found }), ...(f.cvss_score === undefined ? {} : { cvss_base_score: f.cvss_score, cvss_version: f.cvss_version, severity: f.severity }),
      ...(priority ? { priority } : {}), ...(kev ? { in_cisa_kev: Boolean(k) } : {}), ...(e ? { epss: e.epss, epss_percentile: e.percentile, epss_date: e.date } : {}),
      ...(f.vector ? { vector: f.vector } : {}),
      ...(k ? { cisa_kev: { product: `${k.vendorProject} ${k.product}`, date_added: k.dateAdded, due_date: k.dueDate, required_action: k.requiredAction, used_by_ransomware: /^known$/i.test(k.knownRansomwareCampaignUse ?? '') } } : {}),
    },
    answer: [score, inKev, e && real ? `EPSS puts the chance of attack in the next 30 days at ${percent(e.epss)}.` : '', advice, about].filter(Boolean).join(' '),
    as_of, sources, checks: priority ? checks : undefined, limits,
  };
}
