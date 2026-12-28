import { createApp } from '../router.ts';
import { facts } from '../services/facts.ts';
import { calculate } from './arithmetic.ts';
import type { Tool } from './model.ts';
import type { Source } from './types.ts';

const app = createApp(facts);
export type Found = { fields: Record<string, unknown>; answer: string; sources: Source[]; as_of?: string };
/** Asks one of our own services, with the same checks and time limits as a caller from outside. */
export async function lookUp(id: string, inputs: Record<string, unknown>): Promise<Found> {
  const r = await app(new Request(`http://last.mile/v1/${id}`, { method: 'POST', body: JSON.stringify(inputs) }));
  const body = await r.json() as any;
  if (!r.ok) throw new Error(body.error);
  const { answer, sources, as_of, ...fields } = body;
  return { fields, answer, sources, as_of };
}

export const toolName = (id: string) => id.replaceAll('-', '_');
const MOST = 6000;
/** Our services and a calculator, as tools for the model. */
export const tools: Tool[] = [
  ...facts.map((s): Tool => ({
    name: toolName(s.id), description: s.description,
    input_schema: { type: 'object', properties: Object.fromEntries(s.params.map((p) => [p.name, { type: 'string', description: p.description }])), required: s.params.filter((p) => p.required).map((p) => p.name) },
    run: async (input) => { const text = JSON.stringify(await lookUp(s.id, input)); return text.length > MOST ? `${text.slice(0, MOST)} [cut: the reply was longer]` : text; },
  })),
  {
    name: 'calculate', description: 'Works out a sum exactly. Understands + - * / ^ % mod, brackets and square root of. Use it for every calculation.',
    input_schema: { type: 'object', properties: { sum: { type: 'string', description: 'The sum, such as (1200 - 150) * 7.5%.' } }, required: ['sum'] },
    run: async ({ sum }) => { const v = calculate(String(sum ?? '')); if (v === undefined) throw new Error('That is not a sum this can read. Use numbers and signs only.'); return `${sum} = ${v}`; },
  },
];
