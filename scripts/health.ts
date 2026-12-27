// Asks every service one real question. Failures are asked again after a minute; two in a row make this fail.
// Usage: node scripts/health.ts [address]
import { SITE } from '../src/kit/site.ts';

const base = process.argv[2] ?? SITE;
type Item = { id: string; example: string };
async function works(s: Item): Promise<boolean> {
  const t = Date.now();
  try {
    const r = await fetch(base + s.example, { signal: AbortSignal.timeout(30_000) });
    const b: any = await r.json();
    console.log(new Date().toISOString(), s.id, r.status, `${Date.now() - t}ms`, String(b.answer ?? b.error).slice(0, 90));
    return r.status === 200 && Boolean(b.answer);
  } catch (e) {
    console.log(new Date().toISOString(), s.id, 'no answer', (e as Error).message);
    return false;
  }
}
const failing = async (list: Item[]) => { const ok = await Promise.all(list.map(works)); return list.filter((_, i) => !ok[i]); };

const { services } = (await (await fetch(`${base}/health`, { signal: AbortSignal.timeout(30_000) })).json()) as { services: Item[] };
let bad = await failing(services);
if (bad.length) { await new Promise((ok) => setTimeout(ok, 60_000)); bad = await failing(bad); }
if (bad.length) { console.error(`Failed twice: ${bad.map((s) => s.id).join(', ')}`); process.exit(1); }
