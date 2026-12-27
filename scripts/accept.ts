// Asks a running copy 20 questions and 3 impossible ones, and compares each answer with a source the service does not use.
// Usage: node scripts/accept.ts <service|all> <address> [--save]
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { services } from '../src/services/index.ts';

type Case = { q: Record<string, string>; ref?: string; at?: [number, number]; expect?: unknown };
type Failure = { q: Record<string, string>; status: number[]; absent: string; says: string };
type Verdict = { expected: unknown; ok: boolean };
type Check = { field: string; against: string; rule: string; prepare?(cases: Case[]): Promise<any>; judge(got: any, c: Case, ready: any): Promise<Verdict> | Verdict };

const run = promisify(execFile);
/** Reads a comparison source. Asks a second time when the first try is slow or fails. */
async function json(url: string, tries = 2): Promise<any> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`answered ${r.status}`);
    return await r.json();
  } catch (e) {
    if (tries > 1) return json(url, tries - 1);
    throw new Error(`comparison source ${new URL(url).hostname}: ${(e as Error).message}`);
  }
}
const near = (got: unknown, want: number, share: number): Verdict => ({ expected: want, ok: typeof got === 'number' && Math.abs(got - want) <= Math.abs(want) * share });

const checks: Record<string, Check> = {
  'crypto-price': {
    field: 'price_usd', against: 'CoinGecko', rule: 'within 1%',
    prepare: (cases) => json(`https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&ids=${[...new Set(cases.map((c) => c.ref))].join(',')}`),
    judge: (d, c, prices) => near(d.price_usd, prices[c.ref!].usd, 0.01),
  },
  currency: {
    field: 'converted_amount', against: 'fawazahmed0 currency-api (daily rates)', rule: 'within 1%',
    prepare: () => json('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json').then((b) => b.usd),
    judge: (d, c, usd) => near(d.converted_amount, (Number(c.q.amount) * usd[c.q.to_currency.toLowerCase()]) / usd[c.q.from_currency.toLowerCase()], 0.01),
  },
  cve: {
    field: 'cvss_score', against: 'Shodan CVEDB', rule: 'same v3 score, or none in both',
    judge: async (d, c) => { const m = /(\d{4})\D+(\d{4,})/.exec(c.q.cve_id)!; const v = (await json(`https://cvedb.shodan.io/cve/CVE-${m[1]}-${m[2]}`)).cvss_v3 ?? null; return { expected: v, ok: (d.cvss_score ?? null) === v }; },
  },
  temperature: {
    field: 'temperature_c', against: 'Open-Meteo', rule: 'within 3 °C at coordinates written by hand',
    prepare: (cases) => json(`https://api.open-meteo.com/v1/forecast?current=temperature_2m&latitude=${cases.map((c) => c.at![0]).join(',')}&longitude=${cases.map((c) => c.at![1]).join(',')}`).then((b) => new Map(cases.map((c, i) => [c, b[i].current.temperature_2m]))),
    judge: (d, c, m) => { const want = m.get(c); return { expected: want, ok: typeof d.temperature_c === 'number' && Math.abs(d.temperature_c - want) <= 3 }; },
  },
  ssl: {
    field: 'certificate_valid', against: 'curl on this computer', rule: 'same verdict (revoked.badssl.com: known to be revoked)',
    judge: async (d, c) => {
      if (c.expect !== undefined) return { expected: c.expect, ok: d.certificate_valid === c.expect };
      const url = c.q.host.startsWith('http') ? c.q.host : `https://${c.q.host}`;
      const curl = () => run('curl', ['-s', '-o', '/dev/null', '-m', '10', '--', url]).then(() => 0, (e) => e.code as number);
      let code = await curl();
      if (![0, 51, 60].includes(code)) code = await curl(); // the comparison itself failed, so ask once more
      const want = code === 0 ? true : code === 60 || code === 51 ? false : `curl error ${code}`;
      return { expected: want, ok: d.certificate_valid === want };
    },
  },
  dns: {
    field: 'has_record', against: 'Quad9 through dig', rule: 'same verdict',
    judge: async (d, c) => {
      const name = c.q.name.replace(/^https?:\/\//, '').replace(/\/$/, '');
      const args = /^[\d.]+$/.test(name) ? ['-x', name] : [name, c.q.record_type];
      const { stdout } = await run('dig', ['@9.9.9.9', '+noall', '+answer', '+time=4', '+tries=2', ...args]);
      const want = stdout.split('\n').some((l) => l.split(/\s+/)[3] === c.q.record_type);
      return { expected: want, ok: d.has_record === want };
    },
  },
  unemployment: {
    field: 'rate_pct', against: "World Bank's live service", rule: 'same to 0.001',
    judge: async (d, c) => {
      const rows = (await json(`https://api.worldbank.org/v2/country/${c.ref}/indicator/SL.UEM.TOTL.ZS?format=json&${c.q.year ? `date=${c.q.year}` : 'mrnev=1'}`))[1];
      return { expected: rows[0].value, ok: Math.abs(d.rate_pct - rows[0].value) <= 0.001 };
    },
  },
};

async function ask(base: string, id: string, q: Record<string, string>) {
  const t = performance.now();
  const r = await fetch(`${base}/v1/${id}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(60_000) });
  const body: any = await r.json();
  return { status: r.status, body, ms: Math.round(performance.now() - t) };
}

/** Runs a few at a time, so free sources are not flooded. */
async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

async function accept(id: string, base: string) {
  const { cases, failures }: { cases: Case[]; failures: Failure[] } = JSON.parse(readFileSync(`cases/${id}.json`, 'utf8'));
  const check = checks[id];
  const ready = await check.prepare?.(cases);
  const answers = await pool(cases, 5, async (c) => {
    try {
      const a = await ask(base, id, c.q);
      const v = await check.judge(a.body, c, ready);
      return { question: c.q, status: a.status, got: a.body[check.field] ?? null, expected: v.expected, pass: a.status === 200 && v.ok && Boolean(a.body.answer), ms: a.ms, answer: a.body.answer ?? a.body.error };
    } catch (e) { return { question: c.q, pass: false, ms: 0, problem: (e as Error).message }; }
  });
  const refused = await pool(failures, 3, async (f) => {
    const a = await ask(base, id, f.q);
    const text = a.body.answer ?? a.body.error ?? '';
    return { question: f.q, status: a.status, said: text, pass: f.status.includes(a.status) && !(f.absent in a.body) && new RegExp(f.says, 'i').test(text) };
  });
  const right = answers.filter((a) => a.pass).length;
  const refusedRight = refused.filter((a) => a.pass).length;
  const times = answers.map((a) => a.ms).sort((x, y) => x - y);
  return { service: id, address: base, tested_at: new Date().toISOString(), compared_with: check.against, rule: check.rule, right, of: cases.length, impossible_questions_right: refusedRight, impossible_questions: failures.length, pass: right >= 17 && refusedRight === failures.length, median_ms: times[10], slowest_ms: times.at(-1), answers, refused };
}

const [which, address, save] = process.argv.slice(2);
if (!which || !address) { console.error('Usage: node scripts/accept.ts <service|all> <address> [--save]'); process.exit(2); }
const ids = which === 'all' ? services.map((s) => s.id) : [which];
const results = await Promise.all(ids.map((id) => accept(id, address.replace(/\/$/, ''))));
for (const r of results) {
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.service}: ${r.right}/${r.of}, impossible ${r.impossible_questions_right}/${r.impossible_questions}, median ${r.median_ms} ms, slowest ${r.slowest_ms} ms (against ${r.compared_with})`);
  for (const a of [...r.answers, ...r.refused].filter((x) => !x.pass)) console.log('   ', JSON.stringify(a).slice(0, 400));
  if (save === '--save') writeFileSync(`evidence/${r.tested_at.slice(0, 10)}-${r.service}.json`, JSON.stringify(r, null, 1) + '\n');
}
process.exit(results.every((r) => r.pass) ? 0 : 1);
