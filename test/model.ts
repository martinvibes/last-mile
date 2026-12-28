/** Stands in for OpenAI's Responses API. Each entry is one reply: tool calls to make, or the final JSON. */
type Turn = { use?: { name: string; input: object | string }[]; say?: object; refusal?: string; cut?: string; status?: number | 'down'; tokens?: number };
export function modelStub(turns: Turn[]) {
  const sent: any[] = [];
  let n = 0;
  const reply = (body: any) => {
    sent.push(structuredClone(body));
    const t = turns[Math.min(n++, turns.length - 1)];
    if (t.status) return t.status;
    const message = (part: object) => ({ type: 'message', id: `msg_${n}`, role: 'assistant', status: 'completed', content: [part] });
    const output = [
      { type: 'reasoning', id: `rs_${n}`, summary: [], encrypted_content: `thought ${n}` },
      ...(t.use ?? []).map((u, i) => ({ type: 'function_call', id: `fc_${n}_${i}`, call_id: `call_${n}_${i}`, name: u.name, arguments: typeof u.input === 'string' ? u.input : JSON.stringify(u.input), status: 'completed' })),
      ...(t.say ? [message({ type: 'output_text', text: JSON.stringify(t.say), annotations: [] })] : []),
      ...(t.refusal ? [message({ type: 'refusal', refusal: t.refusal })] : []),
    ];
    return {
      id: `resp_${n}`, object: 'response', model: 'gpt-6.2-sol', status: t.cut ? 'incomplete' : 'completed', incomplete_details: t.cut ? { reason: t.cut } : null, error: null, output,
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: t.tokens ?? 50, total_tokens: 100 + (t.tokens ?? 50) },
    };
  };
  return { sent, reply };
}
