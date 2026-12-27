import type { TestContext } from 'node:test';

type Answer = unknown | (() => unknown);
/** Replaces the network. Keys are parts of the address; a number is an error status; 'down' is a lost connection. */
export function stubFetch(t: TestContext, routes: Record<string, Answer>): string[] {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (key === undefined) throw new Error(`test asked for an unexpected address: ${url}`);
    const r = routes[key];
    const v = typeof r === 'function' ? (r as () => unknown)() : r;
    if (v === 'down') throw new Error('connection lost');
    if (typeof v === 'number') return new Response('{}', { status: v });
    return new Response(typeof v === 'string' ? v : JSON.stringify(v));
  });
  t.mock.method(console, 'warn', () => {});
  return calls;
}
