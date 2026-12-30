/** Every paid answer on record, read from the logs of the whole jobs (proof/runs) and of single requests (evidence/mcp). */
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = (p: string) => readFileSync(new URL(p, root), 'utf8'), REPO = 'https://github.com/martinvibes/last-mile';
export type Use = { at: string; slug: string; ranked: boolean; tool: string; request: string; answer: string; usd: number; receipt: string; signal: string; log: string };
type Payment = { miner: string; amount_uusdc: number; receipt_hash: string; signal_hash: string; raw_result?: { answer?: unknown } };

export const paid = (log: string, where: string): Use[] => log.trim().split('\n').filter(Boolean).flatMap((line) => {
  const c = JSON.parse(line) as { at: string; tool: string; args: Record<string, unknown>; reply?: string; withheld?: boolean };
  let payments: Payment[] = [];
  try { payments = JSON.parse(c.reply ?? '{}').payments ?? []; } catch { /* a reply in words has no payment */ }
  // An answer that was paid for but kept from the agent was not used.
  return c.withheld ? [] : payments.map((p) => ({ at: c.at, slug: p.miner, ranked: c.tool === 'telegraph_ask', tool: c.tool, request: JSON.stringify(c.args), answer: String(p.raw_result?.answer ?? ''), usd: p.amount_uusdc / 1e6, receipt: p.receipt_hash, signal: p.signal_hash, log: where }));
});

const JOBS = 'proof/runs/', ALONE = 'evidence/mcp/';
const dirs = (p: string) => (existsSync(new URL(p, root)) ? readdirSync(new URL(p, root)).filter((f) => !f.startsWith('.')).sort() : []);
let all: Use[] | undefined;
export const uses = (slug: string): Use[] => (all ??= [
  ...dirs(JOBS).flatMap((job) => dirs(`${JOBS}${job}/`).flatMap((run) => paid(read(`${JOBS}${job}/${run}/calls.jsonl`), `${JOBS}${job}/${run}`))),
  ...dirs(ALONE).flatMap((f) => paid(read(`${ALONE}${f}`), `${ALONE}${f}`)),
].sort((a, b) => a.at.localeCompare(b.at))).filter((u) => u.slug === slug);

const cut = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')} …`), when = (at: string) => at.slice(0, 16).replace('T', ' '), version = read('proof/telegraph-mcp-version').trim();
const link = (log: string) => `${REPO}/blob/main/${log.startsWith(JOBS) ? `${log}/calls.jsonl` : log}`, job = (u: Use) => (u.log.startsWith(JOBS) ? u.log.split('/')[2] : undefined);

/** A real request to this service through Telegraph's MCP server. One made inside a whole job comes first. */
export function mcpEvidence(slug: string): string {
  const own = uses(slug), u = own.find(job) ?? own[0];
  if (!u) return `Not this service, which Telegraph approved but had not opened for requests yet: a request for the Siemens payment job to another Miner, for what the payer's SOL is worth. Client Claude Code 2.1.358 with Telegraph MCP 2.4.4, Telegraph's test network (Ethereum Sepolia), paid from our account's escrow balance. telegraph_ask, CRYPTO_PRICE_USD, {"symbol":"SOL"}, 2026-12-30 11:30 UTC. Result: $60.51 from argus-crypto-spot. Cost $0.01, receipt 0x2550391b3424f4f5d11772456b55e2ca216d0a7d97ac4fb4cb0a559a5575a725.`;
  const run = job(u) ? JSON.parse(read(`${u.log}/run.json`)) as { claude_code: string; telegraph_mcp: string } : undefined;
  return `Client: ${run ? `Claude Code ${run.claude_code} with Telegraph MCP ${run.telegraph_mcp}` : `our script scripts/mcp.ts with Telegraph MCP ${version}`}, on Telegraph's test network (Ethereum Sepolia), paid from our account's escrow balance.
${run ? `An AI agent asked this while it did benchmark job ${job(u)} from start to finish. It had a list of our services and chose which to ask.` : 'A single request, made to show the service answering through Telegraph.'}
Request: ${u.tool} ${cut(u.request, 500)}, ${when(u.at)} UTC.
Result: "${cut(u.answer, 700)}"
Cost $${u.usd.toFixed(2)}, receipt ${u.receipt}, signal ${u.signal}.
The whole exchange: ${link(u.log)}`;
}

/** What was asked about: the first input. The same token at another block is not another subject. */
const subject = (request: string) => { const a = JSON.parse(request), p = a.payload ?? a.params ?? a.question ?? a; return typeof p === 'string' ? p : String(Object.values(p)[0]).toLowerCase(); };

/** What may be claimed as consumption: ours only, said as such. Nothing when the service has not been used. */
export function consumption(slug: string): string | undefined {
  const own = uses(slug);
  if (!own.length) return undefined;
  const days = [...new Set(own.map((u) => u.at.slice(0, 10)))], jobs = [...new Set(own.map(job).filter(Boolean))], inputs = new Set(own.map((u) => subject(u.request))).size, ranked = own.filter((u) => u.ranked).length, n = (x: number, one: string) => `${x} ${one}${x === 1 ? '' : 's'}`;
  return `All of it is our own use. We know of no other user yet.
${n(own.length, 'paid answer')} through Telegraph's MCP server about ${n(inputs, 'different input')}, on ${days.join(' and ')}.${jobs.length ? ` ${own.every(job) ? 'All of them' : `${own.filter(job).length} of them`} were asked by an AI agent that had a list of our services, while it did ${jobs.length === 1 ? 'benchmark job' : 'benchmark jobs'} ${jobs.join(', ')}.` : ''}${ranked ? ` ${ranked} came to us through Telegraph's own ranking, without our name in the request.` : ' Each request named our service; none came through Telegraph\'s ranking.'}
Paid: $${own.reduce((s, u) => s + u.usd, 0).toFixed(2)} in test USDC. Receipts:
${own.slice(0, 12).map((u) => `- ${when(u.at)} UTC, $${u.usd.toFixed(2)}, ${u.receipt}, ${u.log}`).join('\n')}${own.length > 12 ? `\n- and ${own.length - 12} more in the logs` : ''}`;
}
