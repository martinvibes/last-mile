/** The hackathon entry: its text, the limits it must keep to, and the message the wallet signs. Nothing here sends anything. */
import { inventory, pairs } from './inventory.ts';

export type Contact = { contactName: string; contactEmail: string; discordUsername: string };
export type Entry = Contact & { projectName: string; githubUrl: string; accessUrl: string; howToRun: string; evidence: string; publicSummary: string; missions: string[]; details: Record<string, string>; demoUrl?: string; liveUrl?: string; contentLinks?: string[] };

const SITE = 'https://last-mile-services.vercel.app', REPO = 'https://github.com/martinvibes/last-mile';
const MISSIONS = ['exchange', 'stablecoin', 'institutional-markets', 'legal', 'conflict-intelligence', 'resources-and-agriculture', 'consumer-platform', 'commodities', 'personal-agent', 'model-economy', 'autonomous-systems', 'mining-and-power', 'asset-management', 'web3-defi', 'consumer-automation', 'business-commerce', 'healthcare-life-sciences', 'science-engineering'];

export function entry(contact: Contact, demoUrl?: string): Entry {
  const rows = inventory(), sum = (k: 'right' | 'of' | 'refused' | 'refusals') => rows.reduce((n, r) => n + r[k], 0);
  return {
    ...contact,
    projectName: 'Last Mile',
    githubUrl: REPO,
    accessUrl: `${SITE}/health`,
    liveUrl: SITE,
    ...(demoUrl ? { demoUrl } : {}),
    missions: ['stablecoin', 'web3-defi', 'model-economy', 'resources-and-agriculture', 'business-commerce'],
    publicSummary: `Last Mile is ${rows.length} answer services for Telegraph, one for each task type, that give an AI agent the facts it needs to finish a business decision: who a company is, whether it is under sanctions, what a wallet holds, what a payment really did, what the wind is at an airport. Every answer names its source and the time it was read, and blockchain facts carry the block. When a service cannot find something out it says so and never fills the gap. On ${sum('of')} test questions checked against sources the services do not use, ${sum('right')} answers were right, and ${sum('refused')} of ${sum('refusals')} questions with no valid answer were refused.`,
    howToRun: `Each service is open to call now, without a key:
- ${SITE}/health lists all ${rows.length} with a working example of each.
- ${SITE}/v1/forecast?location=OPKC&window_hours=6
- ${SITE}/v1/company?company=Equinor%20ASA&jurisdiction=Norway
- ${SITE}/v1/token-supply?token=USDC%20on%20Ethereum

Through Telegraph MCP: telegraph_ask_miner with miner "last-mile-forecast", endpoint "/forecast", method "GET", payload {"location":"OPKC","window_hours":6}. Every service has such an endpoint in its setup file, ${SITE}/yaml/<service>.yaml.

From the code (Node 22.18 or later): npm install, npm test (needs no network), npm run dev. "node scripts/accept.ts <service> <address>" asks the 20 test questions again and compares each answer with an outside source.

Failure cases to try: a company that does not exist, a sanctions check on a common name, a contract address that holds no code, a date before a currency existed. Each gets an answer that says what is missing.`,
    evidence: `Test records, one file for each service with every question, answer and comparison, misses included: ${REPO}/tree/main/evidence
All services with registration, task type, result, speed, sources, licences and cost: ${REPO}/blob/main/SERVICES.md
Whole jobs done by an AI agent with and without our services, graded blind with the benchmark's own prompt, every run published: ${REPO}/tree/main/proof`,
    details: {
      pairs: pairs(),
      mcp: 'Client Claude Code 2.1.358 with Telegraph MCP 2.4.4 (npx), Telegraph test network (devnode, Ethereum Sepolia), paid from the account\'s escrow balance through an API key. Request: telegraph_ask, intent CRYPTO_PRICE_USD, {"symbol":"SOL"}, 2026-12-30 11:30 UTC, for the Siemens payment job (what the payer\'s SOL is worth). Result: $60.51 from argus-crypto-spot. Cost $0.01, receipt 0x2550391b3424f4f5d11772456b55e2ca216d0a7d97ac4fb4cb0a559a5575a725.',
    },
  };
}

const LINKS = ['githubUrl', 'accessUrl', 'demoUrl', 'liveUrl'] as const, TEXTS = ['contactName', 'contactEmail', 'discordUsername', 'projectName', 'githubUrl', 'accessUrl', 'howToRun', 'evidence', 'publicSummary'] as const;
/** What the submission service would refuse, by its published limits. */
export function problems(e: Entry): string[] {
  const links = [...LINKS.map((k) => [k, e[k]] as const), ...(e.contentLinks ?? []).map((l) => ['contentLinks', l] as const)].filter(([, v]) => v !== undefined) as [string, string][];
  return [
    ...TEXTS.filter((k) => !e[k]?.trim()).map((k) => `${k} is missing`),
    ...[...Object.entries(e), ...Object.entries(e.details).map(([k, v]) => [`details.${k}`, v] as const)].filter(([, v]) => typeof v === 'string' && v.length > 4000).map(([k, v]) => `${k} is ${(v as string).length} characters`),
    ...links.flatMap(([k, v]) => [...(/^https:\/\//.test(v) ? [] : [`${k} is not an https link`]), ...(v.length > 500 ? [`${k} is ${v.length} characters`] : [])]),
    ...(JSON.stringify(e.details).length > 20_000 ? ['details is over 20,000 characters'] : []),
    ...['pairs', 'mcp'].filter((k) => !e.details[k]?.trim()).map((k) => `details.${k} is missing`),
    ...(e.missions.length ? e.missions.filter((m) => !MISSIONS.includes(m)).map((m) => `${m} is not a mission`) : ['no mission is named']),
  ];
}

export const message = (m: { action: 'submit' | 'edit' | 'withdraw'; item: string; account: string; at: Date }) => ['Telegraph Hackathon S2P2', `Action: ${m.action}`, 'Track: MINER', `Item: ${m.item}`, `Account: ${m.account}`, `Issued: ${m.at.toISOString().replace(/\.\d+Z$/, 'Z')}`].join('\n');
