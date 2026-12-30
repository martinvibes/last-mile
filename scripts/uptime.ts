// Usage: node scripts/uptime.ts <file> <until, ISO time> [minutes between rounds, usual 10]
// Asks every service its own example question from this computer, round after round, and writes one line for each round.
// The two services that always need an AI model are asked only every sixth round. A round is not counted when this computer's own line is down.
import { appendFileSync } from 'node:fs';
import { services } from '../src/services/index.ts';

const [file, until, minutes = '10'] = process.argv.slice(2);
if (!file || !until || Number.isNaN(Date.parse(until))) { console.error('Usage: node scripts/uptime.ts <file> <until, ISO time> [minutes]'); process.exit(2); }
const SITE = 'https://last-mile-services.vercel.app', SLOW = new Set(['task-boss', 'task-check']);
const online = async () => (await Promise.all(['https://www.google.com/generate_204', 'https://api.github.com/zen'].map((u) => fetch(u, { signal: AbortSignal.timeout(10_000) }).then((r) => r.status < 500, () => false)))).some(Boolean);
async function ask(s: (typeof services)[number]) {
  const started = Date.now(), url = `${SITE}/v1/${s.id}`;
  try {
    const r = s.method === 'POST' ? await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s.example), signal: AbortSignal.timeout(65_000) }) : await fetch(`${url}?${new URLSearchParams(s.example)}`, { signal: AbortSignal.timeout(30_000) });
    const body = (await r.json()) as { answer?: string };
    return { id: s.id, ok: r.status === 200 && Boolean(body.answer), status: r.status, ms: Date.now() - started };
  } catch (e) { return { id: s.id, ok: false, status: 0, ms: Date.now() - started, problem: (e as Error).name }; }
}
for (let n = 0; Date.now() < Date.parse(until); n++) {
  const at = new Date().toISOString(), next = Date.now() + Number(minutes) * 60_000, due = services.filter((s) => n % 6 === 0 || !SLOW.has(s.id));
  const asked = await Promise.all(due.map(ask)), failed = asked.filter((a) => !a.ok);
  const counted = !failed.length || (await online()), ms = asked.map((a) => a.ms).sort((a, b) => a - b);
  appendFileSync(file, JSON.stringify({ at, counted, asked: asked.length, ok: asked.length - failed.length, median_ms: ms[ms.length >> 1], slowest_ms: ms.at(-1), ...(failed.length ? { failed } : {}) }) + '\n');
  await new Promise((r) => setTimeout(r, Math.max(0, next - Date.now())));
}
