/** Asks our services one real question each through Telegraph's own MCP server and keeps every exchange with its receipt in evidence/mcp/. It pays with the test money of the account.
 *  Usage: node --env-file=.env scripts/mcp.ts <limit in dollars> <service, or intent:TASK_TYPE to let Telegraph choose the Miner>... */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { calls, inventory } from '../entry/inventory.ts';

/** Questions from the payment job (Siemens, on Solana devnet) where the service has a part in it; the others are asked their usual example. */
const ASK: Record<string, Record<string, string>> = {
  sanctions: { name: 'Siemens AG' }, vendor: { vendor: 'Siemens AG' }, company: { company: 'Siemens AG', jurisdiction: 'Germany' }, dns: { name: 'siemens.com', record_type: 'MX' }, 'email-security': { domain: 'siemens.com' }, ssl: { host: 'siemens.com' },
  wallet: { address: '3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL', chain: 'solana-devnet', token: 'USDC' }, 'token-supply': { token: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', chain: 'solana-devnet' }, 'crypto-price': { symbol: 'SOL' }, currency: { from: 'USD', to: 'EUR', amount: '1000' },
};
const [limit, ...names] = process.argv.slice(2), rows = inventory();
if (!(Number(limit) > 0) || !names.length) throw new Error('usage: scripts/mcp.ts <limit in dollars> <service|intent:TASK_TYPE>...');
mkdirSync(new URL('../evidence/mcp/', import.meta.url), { recursive: true });
const log = new URL(`../evidence/mcp/${new Date().toISOString().slice(0, 10)}.jsonl`, import.meta.url).pathname;
// The same recorder as in the whole jobs: it writes the log, hides the key and stops at the limit.
const p = spawn('node', [new URL('../proof/gate.ts', import.meta.url).pathname], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TELEGRAPH_API_KEY: process.env.TELEGRAPH_API_KEY, PROOF_MODE: 'with', PROOF_LOG: log, PROOF_PER_JOB: limit }, stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = new Map<number, (m: any) => void>();
let id = 0;
createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
const send = (method: string, params: object) => new Promise<any>((ok) => { waiting.set(++id, ok); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'last-mile-mcp', version: '1.0.0' } });
p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
for (const name of names) {
  const r = rows.find((x) => x.id === name || `intent:${x.intent}` === name);
  if (!r) { console.log(`${name}: no such service`); continue; }
  const { mcp } = calls(r.service), payload = ASK[r.id] ?? mcp.payload;
  const { result, error } = await send('tools/call', name.startsWith('intent:') ? { name: 'telegraph_ask', arguments: { intent: r.intent, params: payload } } : { name: 'telegraph_ask_miner', arguments: { ...mcp, payload } });
  const text = String(result?.content?.[0]?.text ?? error?.message ?? '');
  let paid: { miner: string; amount_uusdc: number; raw_result?: { answer?: string } }[] = [];
  try { paid = JSON.parse(text).payments ?? []; } catch { /* a refusal in words */ }
  console.log(`${name}: ${paid.length ? paid.map((x) => `${x.miner} $${x.amount_uusdc / 1e6} "${String(x.raw_result?.answer ?? '').slice(0, 160)}"`).join(' | ') : text.slice(0, 200)}`);
  await new Promise((ok) => setTimeout(ok, 2500)); // the account may send 30 requests a minute
}
p.kill();
