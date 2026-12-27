import { USER_AGENT } from './site.ts';
import { SourcesDown } from './types.ts';

type Options = { timeoutMs?: number; headers?: Record<string, string> };

/** A source answered, but with an error status. */
export class HttpError extends Error {
  status: number;
  constructor(host: string, status: number) { super(`${host} answered ${status}`); this.status = status; }
}

/** Reads an address. A dropped connection or a 502, 503 or 504 gets one more try. A slow source does not: the wait is already used up. */
export async function getText(url: string, o: Options = {}): Promise<string> {
  try {
    return await readOnce(url, o);
  } catch (e) {
    const passing = e instanceof TypeError || (e instanceof HttpError && [502, 503, 504].includes(e.status));
    if (!passing) throw e;
    await new Promise((ok) => setTimeout(ok, 250));
    return readOnce(url, o);
  }
}

async function readOnce(url: string, o: Options): Promise<string> {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json', ...o.headers },
    signal: AbortSignal.timeout(o.timeoutMs ?? 8000),
  });
  const body = await res.text();
  if (!res.ok) throw new HttpError(new URL(url).hostname, res.status);
  return body;
}

export async function getJson<T>(url: string, o: Options = {}): Promise<T> {
  const body = await getText(url, o);
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(`${new URL(url).hostname} sent something that is not JSON`);
  }
}

const store = new Map<string, { until: number; value: Promise<unknown> }>();

/** Remembers a result for a while. Calls at the same moment share one request. Failures are forgotten. */
export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.until > Date.now()) return hit.value as Promise<T>;
  if (store.size > 2000) store.clear();
  const value = fn();
  const entry = { until: Infinity, value };
  store.set(key, entry);
  value.then(() => { entry.until = Date.now() + ttlMs; }, () => { store.delete(key); });
  return value;
}

export const forgetAll = (): void => store.clear();

/** Tries sources in order. Says which ones failed on the way. */
export async function firstOf<T>(sources: { name: string; run: () => Promise<T> }[]): Promise<{ value: T; name: string; failed: string[] }> {
  const failed: string[] = [];
  for (const s of sources) {
    try {
      return { value: await s.run(), name: s.name, failed };
    } catch (e) {
      console.warn(`source failed: ${s.name}: ${(e as Error).message}`);
      failed.push(s.name);
    }
  }
  throw new SourcesDown(`Could not read any source just now (tried ${failed.join(', ')}). Try again shortly.`);
}
