/** The list of services for the hackathon entry, built from what is on record. `node entry/inventory.ts` writes SERVICES.md. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { services } from '../src/services/index.ts';

const root = new URL('../', import.meta.url), json = (p: string) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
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
  'vuln-triage': `CISA's list of exploited vulnerabilities (CC0); FIRST EPSS (free and open); NVD (${US})`,
  validator: 'public Ethereum beacon nodes (PublicNode, ChainSafe Lodestar)',
  company: 'national registers of Norway (NLOD 2.0), France (Licence Ouverte), Czechia (ARES), Finland (CC BY 4.0) and Ireland (CC BY 4.0); the global LEI register (CC0)',
  invoice: 'only the figures in the question; no outside source',
  'purchase-order': `USAspending.gov (${US}); AusTender (Australian government, its copyright notice applies)`,
  'task-boss': 'the other services in this list; OpenAI gpt-6.2-sol for reading the task',
  'task-check': 'the task and result in the question; OpenAI gpt-6.2-sol for what cannot be counted',
};

export type Row = { id: string; title: string; slug: string; registration_id: string; intent: string; state: string; tested: string; evidence: string; right: number; of: number; refused: number; refusals: number; median_ms: number; slowest_ms: number; compared_with: string; sources: string };
export function inventory(): Row[] {
  const registry = json('registry.json'), files = readdirSync(new URL('evidence/', root)).sort();
  return services.map((s) => {
    const evidence = files.filter((f) => new RegExp(`^\\d{4}-\\d\\d-\\d\\d-${s.id}\\.json$`).test(f)).at(-1)!, e = json(`evidence/${evidence}`), r = registry[s.id];
    return { id: s.id, title: s.title.replace(/^Last Mile /, ''), slug: r.slug, registration_id: r.registration_id, intent: r.intent, state: r.state, tested: e.tested_at.slice(0, 10), evidence, right: e.right, of: e.of, refused: e.impossible_questions_right, refusals: e.impossible_questions, median_ms: e.median_ms, slowest_ms: e.slowest_ms, compared_with: e.compared_with, sources: SOURCES[s.id] };
  });
}

/** One line for each service, short enough for the entry form. */
export const pairs = () => inventory().map((r) => `${r.slug} (${r.registration_id}) for ${r.intent}: ${r.right}/${r.of} right, ${r.refused}/${r.refusals} impossible questions refused, median ${(r.median_ms / 1000).toFixed(1)} s`).join('\n');

const cell = (t: string) => t.replaceAll('|', '\\|');
export const servicesPage = () => `# All ${services.length} services

Each service is registered on Telegraph's test network (Ethereum Sepolia) by the wallet \`0x3a6e86b814AE2d278Cb64AAA39651eB94DB0C3A0\`, answers one task type, and costs $0.01 in test USDC for each answer. All run from one app at <https://last-mile-services.vercel.app> on Vercel's free plan. Setup files are at \`/yaml/<service>.yaml\`.

"Right" counts 20 questions on the public address, checked against a source the service does not use. "Refused" counts questions with no valid answer. This page is written by \`node entry/inventory.ts\` from the [registrations](registry.json) and the [test records](evidence).

| Service | Registration | Task type | Right | Refused | Median | Slowest | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- |
${inventory().map((r) => `| [${r.title}](https://last-mile-services.vercel.app/yaml/${r.id}.yaml) | ${r.registration_id} | \`${r.intent}\` | [${r.right}/${r.of}](evidence/${r.evidence}) | ${r.refused}/${r.refusals} | ${(r.median_ms / 1000).toFixed(1)} s | ${(r.slowest_ms / 1000).toFixed(1)} s | ${r.tested} |`).join('\n')}

## Sources and their terms

| Service | Reads from |
| --- | --- |
${inventory().map((r) => `| ${r.title} | ${cell(r.sources)} |`).join('\n')}

## What it costs to run

- **Hosting and data:** nothing. Every source above is free to use without a key, except OpenAI.
- **OpenAI:** used by three services. Each running copy of the app stops at $2 a day and then answers from fixed rules alone.
`;

if (import.meta.main) { writeFileSync(new URL('SERVICES.md', root), servicesPage()); console.log(pairs(), '\n', pairs().length, 'characters'); }
