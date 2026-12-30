/** What the two setups of the proof may do. They differ in one thing: whether our own services can be reached. */
export type Mode = 'with' | 'without';
type Message = { jsonrpc: string; id?: number | string; method?: string; params?: any; result?: any; error?: any };

export function isOurs(ref: unknown, ids: string[]): boolean {
  const s = String(ref ?? '');
  return /^last-mile-/.test(s) || /^Last Mile [A-Z]/.test(s) || ids.includes(s) || ids.some((id) => s.includes(`(id ${id})`));
}
const NAMES = ['miner', 'slug', 'name', 'id'];
/** Takes our services out of every list in a reply. */
export function hideUs<T>(value: T, ids: string[]): T {
  if (Array.isArray(value)) return value.filter((x) => !(typeof x === 'string' ? isOurs(x, ids) : x && typeof x === 'object' && NAMES.some((k) => isOurs((x as any)[k], ids)))).map((x) => hideUs(x, ids)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, hideUs(v, ids)])) as T;
  return value;
}

const parsed = (text: string) => { try { return JSON.parse(text); } catch { return undefined; } };
const refusal = (id: Message['id'], text: string): Message => ({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: true } });

export function gate(o: { mode: Mode; ids: string[]; perAsk: number; perJob: number }) {
  let spent = 0;
  const open = new Map<Message['id'], number>();
  return {
    spent: () => Math.round(spent * 1e6) / 1e6,
    /** A message from the agent. With an `answer`, it never reaches Telegraph. */
    out(m: Message): { message: Message; answer?: Message } {
      const tool = m.method === 'tools/call' ? m.params?.name : undefined;
      if (tool !== 'telegraph_ask' && tool !== 'telegraph_ask_miner') return { message: m };
      const args = m.params.arguments ?? {};
      if (o.mode === 'without' && isOurs(args.miner, o.ids)) return { message: m, answer: refusal(m.id, `404: miner not found: ${args.miner}`) };
      if (spent + 0.01 > o.perJob + 1e-9) return { message: m, answer: refusal(m.id, 'The spending limit for this job is reached. Finish with what you have.') };
      const cap = Math.min(args.max_budget_usd ?? o.perAsk, o.perAsk);
      open.set(m.id, cap);
      return { message: tool === 'telegraph_ask' ? { ...m, params: { ...m.params, arguments: { ...args, max_budget_usd: cap } } } : m };
    },
    /** A message from Telegraph. */
    in(m: Message): { message: Message; withheld?: boolean; cost?: number } {
      const text = m.result?.content?.[0]?.text, body = typeof text === 'string' ? parsed(text) : undefined, held = open.get(m.id);
      let cost: number | undefined;
      if (held !== undefined) {
        open.delete(m.id);
        // An ask that ran out of time may have been charged all the same.
        // cost_usd counts one answer; an ask can pay several services, and the account is charged for each.
        const paid = Array.isArray(body?.payments) ? body.payments.reduce((n: number, p: any) => n + Number(p?.amount_uusdc ?? 0), 0) / 1e6 : 0;
        cost = typeof body?.cost_usd === 'number' || paid ? Math.max(body?.cost_usd ?? 0, paid) : /time(?:d )?\s?out/i.test(text ?? '') ? held : 0;
        spent += cost!;
      }
      if (o.mode === 'with' || !m.result) return { message: m, cost };
      if (held !== undefined && [body?.miner, ...(body?.payments ?? []).map((p: any) => p.miner)].flat().some((x) => isOurs(x, o.ids))) return { message: refusal(m.id, '503: could not route this question now, try again later'), withheld: true, cost };
      return { message: body === undefined ? m : { ...m, result: { ...m.result, content: [{ type: 'text', text: JSON.stringify(hideUs(body, o.ids), null, 2) }, ...m.result.content.slice(1)] } }, cost };
    },
  };
}
