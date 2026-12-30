// Usage: node scripts/load.ts [questions, usual 300] [at the same time, usual 20]
// Sends the public address many different questions at once and saves how it held up in evidence/load/.
// The questions are the ones from the saved tests. The three services that can use a paid AI model are left out.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { services } from '../src/services/index.ts';

const SITE = 'https://last-mile-services.vercel.app', [total = '300', together = '20'] = process.argv.slice(2), PAID = new Set(['task-boss', 'task-check', 'contract-audit']);
const files = readdirSync('evidence').sort(), pool = services.filter((s) => !PAID.has(s.id) && s.method !== 'POST').map((s) => {
  const e = JSON.parse(readFileSync(`evidence/${files.filter((f) => f.endsWith(`-${s.id}.json`) && f.slice(11) === `${s.id}.json`).at(-1)}`, 'utf8'));
  return { id: s.id, questions: e.answers.map((a: { question: Record<string, string> }) => a.question) as Record<string, string>[] };
});
const jobs = Array.from({ length: Number(total) }, (_, i) => { const s = pool[i % pool.length]; return { id: s.id, q: s.questions[Math.floor(i / pool.length) % s.questions.length] }; });
const done: { id: string; status: number; ok: boolean; ms: number }[] = [], started_at = new Date(), at = (ms: number[], p: number) => [...ms].sort((a, b) => a - b)[Math.min(ms.length - 1, Math.floor(ms.length * p))];
await Promise.all(Array.from({ length: Number(together) }, async () => {
  for (let j; (j = jobs.shift());) {
    const t = Date.now();
    const r = await fetch(`${SITE}/v1/${j.id}?${new URLSearchParams(j.q)}`, { signal: AbortSignal.timeout(30_000) }).then(async (x) => ({ status: x.status, ok: x.status === 200 && Boolean(((await x.json()) as { answer?: string }).answer) }), () => ({ status: 0, ok: false }));
    done.push({ id: j.id, ...r, ms: Date.now() - t });
  }
}));
const seconds = (Date.now() - started_at.getTime()) / 1000, ms = done.map((d) => d.ms);
const result = {
  address: SITE, started_at: started_at.toISOString(), questions: done.length, at_the_same_time: Number(together), services: pool.length, answered: done.filter((d) => d.ok).length, seconds: Math.round(seconds * 10) / 10, per_second: Math.round((done.length / seconds) * 10) / 10,
  median_ms: at(ms, 0.5), p95_ms: at(ms, 0.95), slowest_ms: Math.max(...ms), not_answered: done.filter((d) => !d.ok).map(({ id, status, ms }) => ({ id, status, ms })),
  by_service: Object.fromEntries(pool.map((s) => { const own = done.filter((d) => d.id === s.id); return [s.id, { questions: own.length, answered: own.filter((d) => d.ok).length, median_ms: at(own.map((d) => d.ms), 0.5), slowest_ms: Math.max(...own.map((d) => d.ms)) }]; })),
};
mkdirSync('evidence/load', { recursive: true });
const file = `evidence/load/${result.started_at.slice(0, 16).replace(':', '')}.json`;
writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`);
const { by_service: _, ...short } = result;
console.log(file, short);
