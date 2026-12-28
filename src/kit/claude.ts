import Anthropic from '@anthropic-ai/sdk';
import { costOf, createBudget, type Budget } from './budget.ts';

export type Tool = { name: string; description: string; input_schema: Anthropic.Tool.InputSchema; run(input: Record<string, unknown>): Promise<string> };
export type Call = { name: string; input: Record<string, unknown>; ok: boolean; output: string };
export type Stopped = 'no key' | 'budget' | 'time' | 'refused' | 'error';
export type Outcome<T> = { value?: T; calls: Call[]; stopped?: Stopped };
type Job = {
  system: string; prompt: string; schema: Record<string, unknown>; tools: Tool[]; deadline: number;
  budget?: Budget; effort?: 'low' | 'medium' | 'high';
  /** How many times it may ask for tools before it has to answer. */
  rounds?: number;
};

const MODEL = 'claude-opus-5-6';
/** Three dollars a day for the boss and the checker together. */
const shared = createBudget({ perDay: 3 });

/** Lets Claude use the tools, then returns its final JSON. Never throws: `stopped` says why there is no value. */
export async function think<T>({ system, prompt, schema, tools, deadline, budget = shared, effort = 'medium', rounds = 4 }: Job): Promise<Outcome<T>> {
  const calls: Call[] = [];
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { calls, stopped: 'no key' };
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: prompt }];
  const run = async (use: Anthropic.ToolUseBlock): Promise<Call> => {
    const input = (use.input ?? {}) as Record<string, unknown>, tool = tools.find((t) => t.name === use.name);
    if (!tool) return { name: use.name, input, ok: false, output: `There is no tool called ${use.name}.` };
    try { return { name: use.name, input, ok: true, output: await tool.run(input) }; } catch (e) { return { name: use.name, input, ok: false, output: (e as Error).message }; }
  };
  for (let round = 0; ; round++) {
    const left = deadline - Date.now();
    if (left < 5000) return { calls, stopped: 'time' };
    if (budget.left() <= 0) return { calls, stopped: 'budget' };
    let reply: Anthropic.Message;
    try {
      reply = await client.messages.create({
        model: MODEL, max_tokens: 8000, system, messages, cache_control: { type: 'ephemeral' },
        output_config: { effort, format: { type: 'json_schema', schema } },
        tools: tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })),
        tool_choice: { type: round >= rounds || left < 15_000 ? 'none' : 'auto' },
      }, { timeout: left });
    } catch (e) {
      console.warn(`Claude failed: ${(e as Error).message}`);
      return { calls, stopped: e instanceof Anthropic.APIConnectionTimeoutError ? 'time' : 'error' };
    }
    budget.spend(costOf(reply.usage));
    if (reply.stop_reason === 'refusal') return { calls, stopped: 'refused' };
    if (reply.stop_reason === 'end_turn') {
      const text = reply.content.filter((b) => b.type === 'text').at(-1)?.text;
      try { return { calls, value: JSON.parse(text ?? '') as T }; } catch { return { calls, stopped: 'error' }; }
    }
    const uses = reply.content.filter((b) => b.type === 'tool_use');
    if (reply.stop_reason !== 'tool_use' || !uses.length) { console.warn(`Claude stopped early: ${reply.stop_reason}`); return { calls, stopped: 'error' }; }
    const done = await Promise.all(uses.map(run));
    calls.push(...done);
    messages.push({ role: 'assistant', content: reply.content }, { role: 'user', content: done.map((c, i) => ({ type: 'tool_result' as const, tool_use_id: uses[i].id, content: c.output, ...(c.ok ? {} : { is_error: true }) })) });
  }
}

/** What to tell the caller when Claude could not be used. */
export const whyStopped: Record<Stopped, string> = {
  'no key': 'the reasoning step is not switched on', budget: 'the spending limit for this three-hour round is used up', time: 'it ran out of time', refused: 'the model declined the request', error: 'the reasoning step failed',
};
