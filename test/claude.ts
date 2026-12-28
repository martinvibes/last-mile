/** Stands in for Claude's API. Each entry is one reply: tool calls to make, or the final JSON. */
type Turn = { use?: { name: string; input: object }[]; say?: object; stop?: string; status?: number; tokens?: number };
export function claudeStub(turns: Turn[]) {
  const sent: any[] = [];
  let n = 0;
  const reply = (body: any) => {
    sent.push(body);
    const t = turns[Math.min(n++, turns.length - 1)];
    if (t.status) return t.status;
    const content = t.use ? t.use.map((u, i) => ({ type: 'tool_use', id: `toolu_${n}_${i}`, name: u.name, input: u.input })) : t.say ? [{ type: 'text', text: JSON.stringify(t.say) }] : [];
    return { id: `msg_${n}`, type: 'message', role: 'assistant', model: 'claude-opus-5-6', content, stop_reason: t.stop ?? (t.use ? 'tool_use' : 'end_turn'), stop_sequence: null, usage: { input_tokens: 100, output_tokens: t.tokens ?? 50 } };
  };
  return { sent, reply };
}
