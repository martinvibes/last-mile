import { readFileSync } from 'node:fs';

type Assessment = { requirement_verdicts: { requirement_id: string; usable_fulfilment_status: string; justification: string }[]; case_verdict: string };
/** The design's rule: every required item fulfilled, and no important error. */
export function passed(a: Assessment, needed: string[]): { passed: boolean; not_met: string[] } {
  const not_met = needed.flatMap((id) => { const v = a.requirement_verdicts.find((x) => x.requirement_id === id); return !v ? [`${id} was not graded`] : v.usable_fulfilment_status === 'FULFILLED' ? [] : [`${id} ${v.usable_fulfilment_status}: ${v.justification}`]; });
  return { passed: !not_met.length && a.case_verdict === 'FULLY_FULFILLED_ON_FACE', not_met };
}

const registry: Record<string, { registration_id: number | string }> = JSON.parse(readFileSync(new URL('../registry.json', import.meta.url), 'utf8'));
const ids = Object.values(registry).map((r) => r.registration_id).join('|');
/** The grader must not see whose services an answer used. */
export const masked = (answer: string) => answer.replace(/last-mile-services\.vercel\.app/g, 'service.example').replace(/\blast-mile-[a-z-]+/g, 'telegraph-service').replace(/\bLast Mile(?: [A-Z][\w-]+)+/g, 'a Telegraph service').replace(new RegExp(`\\b(?:id|miner|registration)[ #]*(?:${ids})\\b`, 'gi'), 'id 0000');
