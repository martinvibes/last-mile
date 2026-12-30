import type { TestContext } from 'node:test';

type Answer = unknown | ((sent: any, url: string) => unknown);
/** Replaces the network. Keys are parts of the address; a number is an error status; 'down' is a lost connection; 'hang' never answers. A function gets the JSON that was sent. */
export function stubFetch(t: TestContext, routes: Record<string, Answer>): string[] {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (key === undefined) throw new Error(`test asked for an unexpected address: ${url}`);
    const r = routes[key];
    const v = typeof r === 'function' ? await (r as (b: any, u: string) => unknown)(init?.body ? JSON.parse(String(init.body)) : undefined, url) : r;
    if (v === 'down') throw new Error('connection lost');
    if (v === 'hang') return new Promise<Response>(() => {});
    if (typeof v === 'number') return new Response('{}', { status: v, headers: { 'content-type': 'application/json' } });
    return typeof v === 'string' ? new Response(v) : new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });
  });
  t.mock.method(console, 'warn', () => {});
  return calls;
}

/** Answers JSON-RPC calls from a table of method names. A thrown error becomes an RPC error. */
export const rpcStub = (methods: Record<string, (params: any[]) => unknown>) => (sent: any) => {
  const f = methods[sent.method];
  if (!f) return { jsonrpc: '2.0', id: sent.id, error: { code: -32601, message: `no ${sent.method} in this test` } };
  try { return { jsonrpc: '2.0', id: sent.id, result: f(sent.params) }; } catch (e) { return { jsonrpc: '2.0', id: sent.id, error: { code: 3, message: (e as Error).message } }; }
};
