/** The hackathon entry: its text, the limits it must keep to, and the message the wallet signs. Nothing here sends anything. */
import { calls, inventory, pair, sample, SITE, underLoad, uptime, type Row } from './inventory.ts';

export type Contact = { contactName: string; contactEmail: string; discordUsername: string };
export type Entry = Contact & { projectName: string; githubUrl: string; accessUrl: string; howToRun: string; evidence: string; publicSummary: string; missions: string[]; details: Record<string, string>; demoUrl?: string; liveUrl?: string; contentLinks?: string[] };

const REPO = 'https://github.com/martinvibes/last-mile';
const MISSIONS = ['exchange', 'stablecoin', 'institutional-markets', 'legal', 'conflict-intelligence', 'resources-and-agriculture', 'consumer-platform', 'commodities', 'personal-agent', 'model-economy', 'autonomous-systems', 'mining-and-power', 'asset-management', 'web3-defi', 'consumer-automation', 'business-commerce', 'healthcare-life-sciences', 'science-engineering'];

const s1 = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
function entry(r: Row, contact: Contact, demoUrl?: string): Entry {
  const { curl, mcp } = calls(r.service), real = sample(r), short = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')} …`), folder = `${REPO}/tree/main/services/${r.id}`;
  return {
    ...contact,
    projectName: `Last Mile: ${r.title}`,
    githubUrl: folder,
    accessUrl: `${SITE}/v1/${r.id}`,
    liveUrl: SITE,
    ...(demoUrl ? { demoUrl } : {}),
    missions: r.missions,
    publicSummary: `${r.service.description}

${r.use}

It answers ${r.intent} on Telegraph's test network as ${r.slug}. On ${r.of} test questions checked against a source it does not use, ${r.right} answers were right, and ${r.refused} of ${r.refusals} questions with no valid answer were refused. It is one of ${inventory().length} Last Mile services that together give an AI agent the facts it needs to finish a business decision. Anyone can call it without a key: ${folder}`,
    howToRun: `Nothing to install. The service is open to call now, without a key:
${curl}

Through Telegraph MCP, tool telegraph_ask_miner:
${JSON.stringify(mcp)}

Expected: HTTP 200 with a plain answer, the separate fields, the sources and the time each was read. A question it cannot read gets HTTP 400 and says which input is wrong. If every source is down it answers HTTP 503.

Network: Telegraph's test network on Ethereum Sepolia. Price: $0.01 in test USDC for each answer.
Setup file: ${SITE}/yaml/${r.id}.yaml
Inputs: ${r.service.params.map((p) => `${p.name}${p.required ? '' : ' (optional)'}`).join(', ')}

From the code (Node 22.18 or later): npm install, npm test (needs no network), npm run dev. "node scripts/accept.ts ${r.id} ${SITE}" asks the test questions again.

Known limits:
${r.limits.map((l) => `- ${l}`).join('\n')}`,
    evidence: `Result on the public address, ${r.tested}: ${r.right} of ${r.of} right, compared with ${r.compared_with}. ${r.refused} of ${r.refusals} questions with no valid answer were refused. Half of the answers came within ${s1(r.median_ms)}, the slowest took ${s1(r.slowest_ms)}.
Every question, answer and comparison: ${REPO}/blob/main/evidence/${r.evidence}
${r.misses && r.right < r.of ? `The misses: ${r.misses}\n` : ''}
A real input and result: ${short(JSON.stringify(real.question), 400)} gave "${short(real.answer, 500)}"

Failure cases, and what the service said:
${r.refusedAnswers.map((a) => `- ${short(JSON.stringify(a.question), 160)}: "${short(a.said ?? '', 200)}"`).join('\n')}

Load, all services together: ${underLoad()}
Uptime, all services together: ${uptime()} ${REPO}/blob/main/evidence/uptime.jsonl

Whole jobs done by an AI agent with and without our services, graded blind, every run published: ${REPO}/tree/main/proof
Sources, licences and running costs of all services: ${REPO}/blob/main/SERVICES.md`,
    details: {
      pairs: pair(r),
      mcp: 'Client Claude Code 2.1.358 with Telegraph MCP 2.4.4 (npx), Telegraph test network (devnode, Ethereum Sepolia), paid from the account\'s escrow balance through an API key. Request: telegraph_ask, intent CRYPTO_PRICE_USD, {"symbol":"SOL"}, 2026-12-30 11:30 UTC, for the Siemens payment job (what the payer\'s SOL is worth). Result: $60.51 from argus-crypto-spot. Cost $0.01, receipt 0x2550391b3424f4f5d11772456b55e2ca216d0a7d97ac4fb4cb0a559a5575a725.',
    },
  };
}
/** One entry for each registered service: the submission form takes each Miner by itself. */
export const entries = (contact: Contact, demoUrl?: string) => inventory().map((r) => ({ id: r.id, item: r.registration_id, state: r.state, entry: entry(r, contact, demoUrl) }));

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
