/** The list of services for the hackathon entry, built from what is on record. `node entry/inventory.ts` writes SERVICES.md, the table in README.md and a page for each service. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { services } from '../src/services/index.ts';
import type { Service } from '../src/kit/types.ts';
import { ABOUT, type About } from './about.ts';

const root = new URL('../', import.meta.url), text = (p: string) => readFileSync(new URL(p, root), 'utf8'), json = (p: string) => JSON.parse(text(p));
export const SITE = 'https://last-mile-services.vercel.app';
const CODE = new Map(readdirSync(new URL('src/services/', root)).flatMap((f) => [...text(`src/services/${f}`).matchAll(/^\s+id: '([a-z-]+)'/gm)].map((m) => [m[1], f] as const)));
/** Where each service reads, and on what terms the source gives its data away. */
const NODES = 'public blockchain nodes (PublicNode, dRPC and others)', US = 'US government data, public domain', CG = 'CoinGecko public API (attribution)';
const SOURCES: Record<string, string> = {
  dns: 'Cloudflare and Google public DNS resolvers',
  'crypto-price': `public price feeds of Kraken, Coinbase, Bitstamp and Gemini; ${CG}`,
  currency: 'European Central Bank reference rates through Frankfurter; Exchange Rate API open access (attribution, no redistribution of the data set); Kraken public price feed',
  temperature: `MET Norway (CC BY 4.0); airport reports from aviationweather.gov (${US}); GeoNames (CC BY 4.0)`,
  forecast: `MET Norway (CC BY 4.0); aviationweather.gov and api.weather.gov (${US}); GeoNames (CC BY 4.0)`,
  cve: `NVD (${US}), also through the fkie-cad copy on GitHub; the CVE Program's own records`,
  ssl: 'the certificate the server itself presents, and its issuer\'s revocation list',
  unemployment: 'World Bank (CC BY 4.0)',
  wallet: `${NODES}; ENS; ${CG}`,
  transaction: NODES,
  'token-supply': `${NODES}; ${CG}; CoinPaprika public API`,
  sanctions: `OFAC (${US}); UK Sanctions List (Open Government Licence 3.0); EU consolidated list (European Commission, reuse with attribution); UN Security Council consolidated list (UN terms of use)`,
  vendor: 'VIES, the European Commission\'s VAT register; the global LEI register (CC0); the four sanctions lists named above',
  'contract-audit': 'contract source code published on Sourcify (each contract has its own licence); public blockchain nodes; tested on SmartBugs Curated (Apache 2.0)',
  'email-security': 'Cloudflare and Google public DNS resolvers',
  'vuln-triage': `CISA's list of exploited vulnerabilities (CC0); FIRST EPSS (free and open); NVD (${US}); OSV for GitHub advisory numbers (CC BY 4.0)`,
  validator: 'public Ethereum beacon nodes (PublicNode, ChainSafe Lodestar)',
  company: 'national registers of Norway (NLOD 2.0), France (Licence Ouverte), Czechia (ARES), Finland (CC BY 4.0) and Ireland (CC BY 4.0); the global LEI register (CC0)',
  invoice: 'only the figures in the question; no outside source',
  'purchase-order': `USAspending.gov (${US}); AusTender (Australian government, its copyright notice applies)`,
  'task-boss': 'the other services in this list; an AI model for reading the task',
  'task-check': 'the task and result in the question; an AI model for what cannot be counted',
};

type Asked = { question: Record<string, string>; got?: unknown; expected?: unknown; pass: boolean; answer?: string; said?: string };
export type Row = About & { id: string; title: string; slug: string; registration_id: string; tx: string; intent: string; state: string; tested: string; evidence: string; right: number; of: number; refused: number; refusals: number; median_ms: number; slowest_ms: number; compared_with: string; sources: string; code: string; service: Service; answers: Asked[]; refusedAnswers: Asked[] };
export function inventory(): Row[] {
  const registry = json('registry.json'), files = readdirSync(new URL('evidence/', root)).sort();
  return services.map((s) => {
    const evidence = files.filter((f) => new RegExp(`^\\d{4}-\\d\\d-\\d\\d-${s.id}\\.json$`).test(f)).at(-1)!, e = json(`evidence/${evidence}`), r = registry[s.id];
    return { ...ABOUT[s.id], id: s.id, title: s.title.replace(/^Last Mile /, ''), slug: r.slug, registration_id: r.registration_id, tx: r.tx, intent: r.intent, state: r.state, tested: e.tested_at.slice(0, 10), evidence, right: e.right, of: e.of, refused: e.impossible_questions_right, refusals: e.impossible_questions, median_ms: e.median_ms, slowest_ms: e.slowest_ms, compared_with: e.compared_with, sources: SOURCES[s.id], code: `src/services/${CODE.get(s.id)}`, service: s, answers: e.answers, refusedAnswers: e.refused };
  });
}

/** A right answer to show, with a question short enough to read. */
export const sample = (r: Row) => { const good = r.answers.filter((a) => a.pass && a.answer); return (good.find((a) => JSON.stringify(a.question).length < 160) ?? good[0]) as Asked & { answer: string }; };

const s1 = (ms: number) => `${(ms / 1000).toFixed(1)} s`, short = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')} …`);
/** The Miner and its task type, with its quality, availability and terms: what the entry form asks for. */
export const pair = (r: Row) => `${r.slug} (${r.registration_id}) for ${r.intent}. Quality: ${r.right} of ${r.of} test questions right against ${r.compared_with}; ${r.refused} of ${r.refusals} questions with no valid answer refused. Speed: half within ${s1(r.median_ms)}, slowest ${s1(r.slowest_ms)}. Tested on the public address on ${r.tested}. Serving: one app on Vercel's free plan, open to call at ${SITE}/v1/${r.id}, $0.01 test USDC for each answer through Telegraph on Ethereum Sepolia. Sources: ${r.sources}.`;

/** The same question asked directly and through Telegraph's MCP server. */
export function calls(s: Service) {
  const post = s.method === 'POST', url = `${SITE}/v1/${s.id}`;
  return {
    curl: post ? `curl -X POST ${url} -H 'content-type: application/json' -d '${JSON.stringify(s.example)}'` : `curl '${url}?${new URLSearchParams(s.example)}'`,
    mcp: { miner: `last-mile-${s.id}`, endpoint: `/${s.id}`, method: s.method ?? 'GET', payload: s.example },
  };
}

/** The registration number, leading to the transaction that made it. */
const registration = (r: Row) => `[${r.registration_id}](https://eth-sepolia.blockscout.com/tx/${r.tx})`;

/** The table in README.md, kept between two marks. */
export const readmeTable = () => `<!-- services -->
| Service | Telegraph task type | Right | Compared with |
| --- | --- | --- | --- |
${inventory().map((r) => `| [${r.title}](services/${r.id}) | \`${r.intent}\` | [${r.right}/${r.of}](evidence/${r.evidence}) | ${cell(against(r.compared_with))} |`).join('\n')}
<!-- /services -->`;

/** The recorded words, as a table cell. A name that is written small stays small. */
const against = (t: string) => (t === 'curl on this computer' ? 'curl, reading the same certificate' : /^fawazahmed0/.test(t) ? t : t[0].toUpperCase() + t.slice(1));
const cell = (t: string) => t.replaceAll('|', '\\|');
/** The newest load test in one line. */
export function underLoad(): string {
  const l = json(`evidence/load/${readdirSync(new URL('evidence/load/', root)).filter((f) => f.endsWith('.json')).sort().at(-1)}`);
  return `${l.answered} of ${l.questions} questions to ${l.services} services answered, ${l.at_the_same_time} at the same time, on ${l.started_at.slice(0, 10)}. Half came within ${s1(l.median_ms)} and 95% within ${s1(l.p95_ms)}.`;
}
/** The uptime record in one or two lines. A round when the asking computer was offline says nothing about the services. */
export function uptime(lines = text('evidence/uptime.jsonl')): string {
  const all = lines.trim().split('\n').map((l) => JSON.parse(l) as { at: string; counted: boolean; asked: number; ok: number }), rounds = all.filter((r) => r.counted), out = all.length - rounds.length;
  const sum = (k: 'ok' | 'asked') => rounds.reduce((n, r) => n + r[k], 0), when = (t: string) => t.slice(0, 16).replace('T', ' ');
  return `${sum('ok')} of ${sum('asked')} questions answered in ${rounds.length} round${rounds.length === 1 ? '' : 's'} from ${when(rounds[0].at)} to ${when(rounds.at(-1)!.at)} UTC.${out ? ` ${out} more round${out === 1 ? ' is' : 's are'} not counted, because the computer that asks was offline.` : ''}`;
}

export const servicesPage = () => `# All ${services.length} services

Each service is registered on Telegraph's test network (Ethereum Sepolia) by the wallet \`0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0\`, answers one task type, and costs $0.01 in test USDC for each answer. All run from one app at <https://last-mile-services.vercel.app> on Vercel's free plan. Setup files are at \`/yaml/<service>.yaml\`.

"Right" counts 20 questions on the public address, checked against another public source or answers fixed by hand; each service's page names it. "Refused" counts questions with no valid answer. This page is written by \`node entry/inventory.ts\` from the [registrations](registry.json) and the [test records](evidence).

| Service | Registration | Task type | Right | Refused | Median | Slowest | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- |
${inventory().map((r) => `| [${r.title}](services/${r.id}) | ${registration(r)} | \`${r.intent}\` | [${r.right}/${r.of}](evidence/${r.evidence}) | ${r.refused}/${r.refusals} | ${(r.median_ms / 1000).toFixed(1)} s | ${(r.slowest_ms / 1000).toFixed(1)} s | ${r.tested} |`).join('\n')}

## Under load and over time

- **Load:** ${underLoad()} These count answers, not whether they were right. The three services that can use a paid AI model were left out. [Records](evidence/load)
- **Uptime:** every service is asked its example question every 10 minutes, the two AI services once an hour. ${uptime()} [Record](evidence/uptime.jsonl)

## Sources and their terms

| Service | Reads from |
| --- | --- |
${inventory().map((r) => `| ${r.title} | ${cell(r.sources)} |`).join('\n')}

## What it costs to run

- **Hosting and data:** nothing. Every source above is free to use without a key. The AI model is the one exception.
- **AI model:** used by three services: OpenAI gpt-6.2-sol while that account has credit, and otherwise DeepSeek V4.1 Flash on Vercel's free monthly allowance, limited to hosts that do not train on what they are sent. Each running copy of the app stops at $2 a day and then answers from fixed rules alone.
`;

const asked = (q: Record<string, string>) => `\`${short(JSON.stringify(q).replaceAll('`', "'"), 220)}\``, quote = (t: string, n: number) => short(t.replace(/\s+/g, ' ').trim(), n);
export function page(r: Row): string {
  const { curl, mcp } = calls(r.service), real = sample(r), missed = r.answers.filter((a) => !a.pass);
  return `# ${r.title}

${r.service.description}

${r.use}

| | |
| --- | --- |
| Task type | \`${r.intent}\` |
| On Telegraph | \`${r.slug}\`, registration ${registration(r)}, Ethereum Sepolia |
| Price | $0.01 in test USDC for each answer |
| Setup file | <${SITE}/yaml/${r.id}.yaml> |
| Code | [${r.code}](../../${r.code}) |
| Missions | ${r.missions.join(', ')} |

## Try it

Directly, without a key:

\`\`\`sh
${curl}
\`\`\`

Through Telegraph's MCP server, with the tool \`telegraph_ask_miner\`:

\`\`\`json
${JSON.stringify(mcp, null, 2)}
\`\`\`

| Input | Needed | What it is |
| --- | --- | --- |
${r.service.params.map((p) => `| \`${p.name}\` | ${p.required ? 'yes' : 'no'} | ${cell(p.description)} |`).join('\n')}

## A real answer

Asked on ${r.tested}: ${asked(real.question)}

> ${quote(real.answer, 700)}

The full reply also carries the separate fields, the sources and the time each was read.

## Test results

**${r.right} of ${r.of} right** on the public address, compared with ${r.compared_with}. Half of the answers came within ${s1(r.median_ms)}; the slowest took ${s1(r.slowest_ms)}. Every question and answer is in [the test record](../../evidence/${r.evidence}).
${missed.length ? `\nCounted as wrong:\n\n${missed.map((a) => `- ${asked(a.question)}`).join('\n')}\n${r.misses ? `\n${r.misses}\n` : ''}` : ''}
${r.refused} of ${r.refusals} questions with no valid answer were refused:

${r.refusedAnswers.map((a) => `- ${asked(a.question)}: "${quote(a.said ?? '', 260)}"`).join('\n')}

## What it does not do

${r.limits.map((l) => `- ${l}`).join('\n')}

## Sources and their terms

${r.sources[0].toUpperCase()}${r.sources.slice(1)}.

This page is written by \`node entry/inventory.ts\` from the registration, the code and the test record.
`;
}

if (import.meta.main) {
  writeFileSync(new URL('SERVICES.md', root), servicesPage());
  writeFileSync(new URL('README.md', root), text('README.md').replace(/<!-- services -->[\s\S]*?<!-- \/services -->/, () => readmeTable()));
  for (const r of inventory()) { mkdirSync(new URL(`services/${r.id}/`, root), { recursive: true }); writeFileSync(new URL(`services/${r.id}/README.md`, root), page(r)); }
  console.log(`SERVICES.md, the README table and ${services.length} pages written`);
}
