/** Puts the results of all runs into the README as a table: node proof/table.ts */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

export type Result = { job: string; setup: 'with' | 'without'; number: number; passed: boolean; seconds: number; telegraph_usd: number; model_usd: number };
const RUNS = 3;
const middle = (n: number[]) => { const s = [...n].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const usd = (n: number) => `$${n.toFixed(2)}`;

const done = (own: Result[]) => own.length >= RUNS && own.filter((r) => r.passed).length * 2 > own.length;
export function summary(results: Result[]): string {
  const jobs = [...new Set(results.map((r) => r.job))], count = (setup: Result['setup']) => jobs.filter((job) => done(results.filter((r) => r.job === job && r.setup === setup))).length;
  return `Of ${jobs.length} jobs, the agent finished ${count('with')} with our services and ${count('without')} without them.`;
}

export function table(results: Result[]): string {
  const rows = [...new Set(results.map((r) => r.job))].flatMap((job) => (['with', 'without'] as const).flatMap((setup) => {
    const own = results.filter((r) => r.job === job && r.setup === setup).sort((a, b) => a.number - b.number);
    if (!own.length) return [];
    const finished = own.length < RUNS ? `${own.length} of ${RUNS} runs done` : done(own) ? 'yes' : 'no';
    return [`| ${job} | ${setup} | ${own.map((r) => `[${r.passed ? 'pass' : 'fail'}](runs/${job}/${setup}-${r.number})`).join(' ')} | ${finished} | ${Math.round(middle(own.map((r) => r.seconds)))} s | ${usd(middle(own.map((r) => r.telegraph_usd)))} | ${usd(middle(own.map((r) => r.model_usd)))} |`];
  }));
  return ['| Job | Our services | Runs | Finished | Time | Telegraph | Model |', '| --- | --- | --- | --- | --- | --- | --- |', ...rows].join('\n');
}

/** Every graded run in proof/runs. */
export function results(): Result[] {
  const dir = new URL('runs/', import.meta.url), json = (p: string) => JSON.parse(readFileSync(new URL(p, dir), 'utf8'));
  return readdirSync(dir).flatMap((job) => readdirSync(new URL(`${job}/`, dir)).filter((r) => existsSync(new URL(`${job}/${r}/grade.json`, dir))).map((r): Result => {
    const run = json(`${job}/${r}/run.json`), grade = json(`${job}/${r}/grade.json`);
    return { job, setup: run.setup, number: run.number, passed: grade.passed, seconds: run.seconds, telegraph_usd: run.telegraph_usd, model_usd: run.model_usd_at_list_price };
  }));
}

if (import.meta.main) {
  const all = results();
  const readme = new URL('README.md', import.meta.url), text = readFileSync(readme, 'utf8');
  writeFileSync(readme, text.replace(/(<!-- results -->\n)[\s\S]*?(<!-- \/results -->)/, (_, a, b) => `${a}${table(all)}\n${b}`));
  console.log(table(all));
}
