import { costOf, createBudget, type Budget, type Price, type Usage } from './budget.ts';

export type Tool = { name: string; /** What to call it in a report. */ title?: string; description: string; input_schema: Record<string, unknown>; run(input: Record<string, unknown>): Promise<string> };
export type Call = { name: string; input: Record<string, unknown>; ok: boolean; output: string };
export type Stopped = 'no key' | 'no credit' | 'budget' | 'time' | 'refused' | 'error';
export type Outcome<T> = { value?: T; calls: Call[]; stopped?: Stopped };
type Job<T> = {
  system: string; prompt: string; schema: Record<string, unknown>; tools: Tool[]; deadline: number;
  budget?: Budget; effort?: 'low' | 'medium' | 'high';
  /** What is wrong with a reply that has the right form. It is sent back once. */
  check?: (value: T, calls: Call[]) => string[];
  /** How many times it may ask for tools before it has to answer. */
  rounds?: number;
  /** With less time than this left, it has to answer with what it has. */
  finishMs?: number;
  /** How long one tool call may take. Less when the time for writing the answer is near. */
  toolMs?: number;
};
type Item = { type: string; name?: string; call_id?: string; arguments?: string; content?: { type: string; text?: string }[] };
type Reply = { status: string; incomplete_details?: { reason?: string } | null; output: Item[]; usage: Usage };

/** Where the model runs. Both places speak OpenAI's Responses API. `models` holds the one to use, and the one for a second try. */
type Host = { url: string; key: string; models: string[]; price?: Price; extra?: object; /** The format is also given in words. */ tell?: boolean };
/** Vercel's free monthly allowance, used while the OpenAI account is empty. Only hosts that do not train on what they are sent may answer. */
const FREE = {
  url: 'https://ai-gateway.vercel.sh/v1/responses', models: ['deepseek/deepseek-v4.1-flash-1214', 'deepseek/deepseek-v4.1-flash-1017'],
  price: { input: 0.3, output: 1.2, cacheWrite: 0.3, cacheRead: 0.007 }, extra: { providerOptions: { gateway: { disallowPromptTraining: true } } }, tell: true,
};
/** The project's own short-lived token. On Vercel it comes with each request. */
const projectToken = (): string | undefined => (globalThis as any)[Symbol.for('@vercel/request-context')]?.get?.()?.headers?.['x-vercel-oidc-token'] ?? process.env.VERCEL_OIDC_TOKEN;
/** Until when an empty OpenAI account is left alone. */
let emptyUntil = 0;
function hosts(): Host[] {
  const own = process.env.OPENAI_API_KEY, token = projectToken();
  const free = token ? [{ ...FREE, key: token }] : [];
  return [...(own && !(free.length && Date.now() < emptyUntil) ? [{ url: 'https://api.openai.com/v1/responses', key: own, models: ['gpt-6.2-sol'] }] : []), ...free];
}
/** Two dollars a day for the boss and the checker together: about 60 jobs in each three-hour round. */
const shared = createBudget({ perDay: 2 });

const NO_CREDIT = ['insufficient_quota', 'credit_balance_exhausted'];
class NoCredit extends Error {}

/** One request to the model, with one more try when the connection drops or the server is busy. */
async function send(body: object, host: Host, deadline: number): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const again = attempt === 0 && deadline - Date.now() > 10_000;
    let r: Response;
    try {
      r = await fetch(host.url, { method: 'POST', headers: { authorization: `Bearer ${host.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: host.models[attempt % host.models.length], ...body, ...host.extra }), signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
      if (r.ok) return await r.json() as Reply;
    } catch (e) {
      if (!again || (e as Error).name === 'TimeoutError') throw e;
      continue;
    }
    // Only the code is kept: the message can repeat part of the key.
    const code = ((await r.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code ?? '';
    if (r.status === 402 || NO_CREDIT.includes(code)) throw new NoCredit(code);
    if (!again || (r.status !== 429 && r.status < 500)) throw new Error(`HTTP ${r.status} ${code}`);
    await new Promise((done) => setTimeout(done, 500));
  }
}

const isA = (type: string, v: unknown): boolean => (type === 'null' ? v === null : type === 'array' ? Array.isArray(v) : type === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : type === 'integer' ? Number.isInteger(v) : typeof v === type);
/** What a reply lacks, or has in the wrong form. Not every place that runs a model keeps to the format it is given. */
function misfit(schema: any, v: any, at = 'the reply'): string[] {
  const types: string[] = [schema.type ?? []].flat();
  if (v === undefined || v === null) return types.includes('null') ? [] : [`missing: ${at}`];
  if (types.length && !types.some((type) => isA(type, v))) return [`${at} is not of type ${types.join(' or ')}`];
  if (schema.enum && !schema.enum.includes(v)) return [`${at} must be one of ${schema.enum.join(', ')}`];
  if (Array.isArray(v)) return v.flatMap((x) => misfit(schema.items ?? {}, x, `an entry of ${at}`));
  return Object.entries<any>(schema.properties ?? {}).flatMap(([k, inner]) => (k in v || schema.required?.includes(k) ? misfit(inner, v[k], k) : []));
}

/** Lets the model use the tools, then returns its final JSON. Never throws: `stopped` says why there is no value. */
export async function think<T>({ system, prompt, schema, tools, deadline, budget = shared, effort = 'medium', rounds = 4, finishMs = 15_000, toolMs = 20_000, check }: Job<T>): Promise<Outcome<T>> {
  const calls: Call[] = [];
  const places = hosts();
  let host = places.shift();
  if (!host) return { calls, stopped: 'no key' };
  const input: object[] = [{ role: 'developer', content: system }, { role: 'user', content: prompt }];
  const inTime = async (work: Promise<string>): Promise<string> => {
    const ms = Math.min(toolMs, Math.max(1500, deadline - Date.now() - 0.7 * finishMs));
    let timer: NodeJS.Timeout | undefined;
    try { return await Promise.race([work, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('It took too long.')), ms); })]); } finally { clearTimeout(timer); }
  };
  const run = async (use: Item): Promise<Call> => {
    const name = use.name ?? '', tool = tools.find((t) => t.name === name);
    let given: Record<string, unknown> = {};
    try {
      if (!tool) throw new Error(`There is no tool called ${name}.`);
      try { given = JSON.parse(use.arguments || '{}') ?? {}; } catch { throw new Error('The input was not valid JSON.'); }
      return { name, input: given, ok: true, output: await inTime(tool.run(given)) };
    } catch (e) { return { name, input: given, ok: false, output: (e as Error).message }; }
  };
  const told = `${system}\n\nWhen you are done with the tools, reply with one JSON object and nothing else. It must fit this JSON Schema, with every required field:\n${JSON.stringify(schema)}`;
  let mended: 'form' | 'content' | undefined;
  for (let round = 0; ; round++) {
    const left = deadline - Date.now();
    if (left < 5000) return { calls, stopped: 'time' };
    const body = JSON.stringify(input);
    const settle = budget.hold(costOf({ input_tokens: body.length / 3, output_tokens: 3000 }, host.price));
    if (!settle) return { calls, stopped: 'budget' };
    const open = mended !== 'form' && round < rounds && left >= finishMs;
    let reply: Reply;
    try {
      reply = await send({
        store: false, max_output_tokens: 12_000, input: host.tell ? [{ role: 'developer', content: told }, ...input.slice(1)] : input, reasoning: { effort: left < finishMs ? 'low' : effort },
        // The free model skips the tools when its reply has to be JSON, so that is only asked for once the tools are done.
        ...(host.tell && open && tools.length ? {} : { text: { format: { type: 'json_schema', name: 'answer', strict: true, schema } } }),
        tools: tools.map(({ name, description, input_schema }) => ({ type: 'function', name, description, parameters: input_schema, strict: false })),
        tool_choice: open ? 'auto' : 'none',
      }, host, deadline);
    } catch (e) {
      settle(0);
      // Private reasoning cannot move to another model, so the switch is made only before the first reply.
      if (e instanceof NoCredit && places.length) {
        emptyUntil = Date.now() + 30 * 60_000;
        if (!calls.length) { host = places.shift()!; round--; continue; }
      }
      console.warn(`The model failed: ${(e as Error).message}`);
      return { calls, stopped: e instanceof NoCredit ? 'no credit' : (e as Error).name === 'TimeoutError' ? 'time' : 'error' };
    }
    settle(costOf(reply.usage, host.price));
    const said = reply.output.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
    if (said.some((c) => c.type === 'refusal') || reply.incomplete_details?.reason === 'content_filter') return { calls, stopped: 'refused' };
    if (reply.status !== 'completed') { console.warn(`The model stopped early: ${reply.incomplete_details?.reason ?? reply.status}`); return { calls, stopped: 'error' }; }
    const uses = reply.output.filter((o) => o.type === 'function_call');
    if (!uses.length) {
      const text = said.filter((c) => c.type === 'output_text').at(-1)?.text;
      if (!text) return { calls, stopped: 'error' };
      let value: T | undefined, wrong: string[];
      try { value = JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')) as T; wrong = misfit(schema, value); } catch { wrong = ['it is not valid JSON']; }
      const formed = !wrong.length, doubts = formed && !mended && deadline - Date.now() > 15_000 ? check?.(value!, calls) ?? [] : [];
      if (formed && !doubts.length) return { calls, value };
      if (mended) { console.warn(`The model's reply did not fit the format: ${wrong.slice(0, 5).join('; ')}`); return { calls, stopped: 'error' }; }
      mended = formed ? 'content' : 'form';
      const what = [...new Set(formed ? doubts : wrong)].slice(0, 8).join('; ');
      input.push(...reply.output, { role: 'user', content: formed ? `Check your reply again: ${what}. Put it right, then send the whole JSON object.` : `That reply does not fit the format (${what}). Send the whole JSON object again, with every field.` });
      continue;
    }
    const done = await Promise.all(uses.map(run));
    calls.push(...done);
    input.push(...reply.output, ...done.map((c, i) => ({ type: 'function_call_output', call_id: uses[i].call_id, output: c.ok ? c.output : `Error: ${c.output}` })));
  }
}

/** What to tell the caller when the model could not be used. */
export const whyStopped: Record<Stopped, string> = {
  'no key': 'the reasoning step is not switched on', 'no credit': 'the reasoning step is paused until its account is topped up', budget: 'the spending limit for this three-hour round is used up', time: 'it ran out of time', refused: 'the model declined the request', error: 'the reasoning step failed',
};
