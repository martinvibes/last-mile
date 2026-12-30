import { costOf, createBudget, type Budget, type Usage } from './budget.ts';

export type Tool = { name: string; /** What to call it in a report. */ title?: string; description: string; input_schema: Record<string, unknown>; run(input: Record<string, unknown>): Promise<string> };
export type Call = { name: string; input: Record<string, unknown>; ok: boolean; output: string };
export type Stopped = 'no key' | 'no credit' | 'budget' | 'time' | 'refused' | 'error';
export type Outcome<T> = { value?: T; calls: Call[]; stopped?: Stopped };
type Job = {
  system: string; prompt: string; schema: Record<string, unknown>; tools: Tool[]; deadline: number;
  budget?: Budget; effort?: 'low' | 'medium' | 'high';
  /** How many times it may ask for tools before it has to answer. */
  rounds?: number;
  /** With less time than this left, it has to answer with what it has. */
  finishMs?: number;
  /** How long one tool call may take. Less when the time for writing the answer is near. */
  toolMs?: number;
};
type Item = { type: string; name?: string; call_id?: string; arguments?: string; content?: { type: string; text?: string }[] };
type Reply = { status: string; incomplete_details?: { reason?: string } | null; output: Item[]; usage: Usage };

const ENDPOINT = 'https://api.openai.com/v1/responses';
const MODEL = 'gpt-6.2-sol';
/** Two dollars a day for the boss and the checker together: about 60 jobs in each three-hour round. */
const shared = createBudget({ perDay: 2 });

const NO_CREDIT = ['insufficient_quota', 'credit_balance_exhausted'];
class NoCredit extends Error {}

/** One request to OpenAI's Responses API, with one more try when the connection drops or the server is busy. */
async function send(body: object, apiKey: string, deadline: number): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const again = attempt === 0 && deadline - Date.now() > 10_000;
    let r: Response;
    try {
      r = await fetch(ENDPOINT, { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
      if (r.ok) return await r.json() as Reply;
    } catch (e) {
      if (!again || (e as Error).name === 'TimeoutError') throw e;
      continue;
    }
    // Only the code is kept: the message can repeat part of the key.
    const code = ((await r.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code ?? '';
    if (NO_CREDIT.includes(code)) throw new NoCredit(code);
    if (!again || (r.status !== 429 && r.status < 500)) throw new Error(`HTTP ${r.status} ${code}`);
    await new Promise((done) => setTimeout(done, 500));
  }
}

/** Lets the model use the tools, then returns its final JSON. Never throws: `stopped` says why there is no value. */
export async function think<T>({ system, prompt, schema, tools, deadline, budget = shared, effort = 'medium', rounds = 4, finishMs = 15_000, toolMs = 20_000 }: Job): Promise<Outcome<T>> {
  const calls: Call[] = [];
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { calls, stopped: 'no key' };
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
  for (let round = 0; ; round++) {
    const left = deadline - Date.now();
    if (left < 5000) return { calls, stopped: 'time' };
    const body = JSON.stringify(input);
    const settle = budget.hold(costOf({ input_tokens: body.length / 3, output_tokens: 3000 }));
    if (!settle) return { calls, stopped: 'budget' };
    let reply: Reply;
    try {
      reply = await send({
        model: MODEL, store: false, max_output_tokens: 12_000, input, reasoning: { effort: left < finishMs ? 'low' : effort },
        text: { format: { type: 'json_schema', name: 'answer', strict: true, schema } },
        tools: tools.map(({ name, description, input_schema }) => ({ type: 'function', name, description, parameters: input_schema, strict: false })),
        tool_choice: round >= rounds || left < finishMs ? 'none' : 'auto',
      }, apiKey, deadline);
    } catch (e) {
      settle(0);
      console.warn(`The model failed: ${(e as Error).message}`);
      return { calls, stopped: e instanceof NoCredit ? 'no credit' : (e as Error).name === 'TimeoutError' ? 'time' : 'error' };
    }
    settle(costOf(reply.usage));
    const said = reply.output.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
    if (said.some((c) => c.type === 'refusal') || reply.incomplete_details?.reason === 'content_filter') return { calls, stopped: 'refused' };
    if (reply.status !== 'completed') { console.warn(`The model stopped early: ${reply.incomplete_details?.reason ?? reply.status}`); return { calls, stopped: 'error' }; }
    const uses = reply.output.filter((o) => o.type === 'function_call');
    if (!uses.length) {
      const text = said.filter((c) => c.type === 'output_text').at(-1)?.text;
      try { return { calls, value: JSON.parse(text ?? '') as T }; } catch { return { calls, stopped: 'error' }; }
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
