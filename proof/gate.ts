/** Stands between the agent and Telegraph's own MCP server, applies the rules, and writes every call down. */
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { gate, type Mode } from './rules.ts';

const { PROOF_MODE, PROOF_LOG, PROOF_IDS = '', PROOF_PER_ASK = '0.05', PROOF_PER_JOB = '0.25', TELEGRAPH_API_KEY = '', TELEGRAPH_HOME, PATH, HOME } = process.env;
const g = gate({ mode: PROOF_MODE as Mode, ids: PROOF_IDS.split(','), perAsk: Number(PROOF_PER_ASK), perJob: Number(PROOF_PER_JOB) });
const version = readFileSync(new URL('./telegraph-mcp-version', import.meta.url), 'utf8').trim();
const telegraph = spawn('npx', ['-y', `@telegraphprotocol/telegraph-protocol-mcp@${version}`], { env: { PATH, HOME, TELEGRAPH_API_KEY, ...(TELEGRAPH_HOME ? { TELEGRAPH_HOME } : {}) }, stdio: ['pipe', 'pipe', 'inherit'] });
const started = new Map<unknown, { at: number; tool: string; args: unknown }>();
const note = (o: object) => appendFileSync(PROOF_LOG!, `${JSON.stringify({ at: new Date().toISOString(), ...o }).replaceAll(TELEGRAPH_API_KEY || '\0', '[key]')}\n`);
const say = (m: object) => process.stdout.write(`${JSON.stringify(m)}\n`);

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  const m = JSON.parse(line), { message, answer } = g.out(m), call = { tool: m.params?.name, args: (message as any).params?.arguments };
  if (answer) { note({ ...call, refused: (answer as any).result.content[0].text }); say(answer); return; }
  if (m.method === 'tools/call') started.set(m.id, { at: Date.now(), ...call });
  telegraph.stdin.write(`${JSON.stringify(message)}\n`);
}).on('close', () => telegraph.kill());
createInterface({ input: telegraph.stdout }).on('line', (line) => {
  if (!line.trim()) return;
  const m = JSON.parse(line), s = started.get(m.id), r = g.in(m);
  if (s) { started.delete(m.id); note({ tool: s.tool, args: s.args, ms: Date.now() - s.at, ...(r.cost !== undefined ? { cost_usd: r.cost, spent_usd: g.spent() } : {}), ...(r.withheld ? { withheld: true } : {}), ...(m.result?.isError ? { error: true } : {}), reply: m.result?.content?.[0]?.text ?? m.error }); }
  say(r.message);
});
telegraph.on('exit', (code) => process.exit(code ?? 0));
