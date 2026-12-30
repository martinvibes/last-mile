import { limited } from './kit/limited.ts';
import { BadInput, SourcesDown, type Reply, type Service } from './kit/types.ts';

type Settings = { perMinute?: number; now?: () => number; stopAfterMs?: number; /** The longest a request may be worked on without waiting for a source. */ readMs?: number; /** Where to note what Telegraph's node asks. */ log?: (line: string) => void };
const MAX_INPUT = 20_000;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body, null, 1), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
});

const example = (s: Service) => `/v1/${s.id}?${new URLSearchParams(s.example)}`;

/** Short values, then the answer, then long ones: a reader who stops early still sees what matters. */
const isLong = (v: unknown): boolean => (typeof v === 'object' ? v !== null : typeof v === 'string' && v.length > 200);
function shape(r: Reply): Record<string, unknown> {
  const pick = (long: boolean) => Object.fromEntries(Object.entries(r.fields).filter(([, v]) => isLong(v) === long));
  const all = { ...pick(false), answer: r.answer, as_of: r.as_of, sources: r.sources, checks: r.checks && Object.keys(r.checks).length ? r.checks : undefined, limits: r.limits?.length ? r.limits : undefined, ...pick(true) };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined && v !== null));
}

async function readInputs(req: Request, s: Service): Promise<{ q: Record<string, string>; unused: string[] }> {
  const raw: Record<string, unknown> = Object.fromEntries(new URL(req.url).searchParams);
  if (req.method === 'POST') {
    const text = await req.text();
    if (text.trim()) {
      let body: unknown;
      try { body = JSON.parse(text); } catch { throw new BadInput('The request body is not valid JSON.'); }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new BadInput('The request body must be a JSON object.');
      Object.assign(raw, body);
    }
  }
  const lower = new Map(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v]));
  const q: Record<string, string> = {};
  for (const p of s.params) {
    for (const name of [p.name, ...(p.aliases ?? [])]) {
      const v = lower.get(name.toLowerCase());
      if (v === undefined || v === null || (!p.empty && String(v).trim() === '')) continue;
      const whole = typeof v === 'object' ? JSON.stringify(v) : String(v);
      const text = p.max ? whole.trimEnd() : whole.trim(); // long text is code, and blank lines at the top count
      const max = p.max ?? MAX_INPUT;
      if (text.length > max) throw new BadInput(`'${p.name}' is too long. The limit is ${max} characters.`);
      q[p.name] = text;
      break;
    }
    if (p.required && q[p.name] === undefined) throw new BadInput(`Missing '${p.name}': ${p.description}`);
  }
  const taken = new Set(s.params.flatMap((p) => [p.name, ...(p.aliases ?? [])]).map((n) => n.toLowerCase()));
  return { q, unused: Object.entries(raw).filter(([k, v]) => !taken.has(k.toLowerCase()) && String(v ?? '').trim()).map(([k]) => k.slice(0, 30)).slice(0, 5) };
}

/** Without this, someone who sends a date to a service that has only today's figures would take the answer for that date's. */
const notUsed = (names: string[], s: Service) => `The input${names.length > 1 ? 's' : ''} ${names.map((n) => `"${n}"`).join(' and ')} ${names.length > 1 ? 'were' : 'was'} not used. This service takes: ${s.params.map((p) => p.name).join(', ')}.`;

function stopAfter<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const stop = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new SourcesDown('The sources took too long to answer. Try again shortly.')), ms);
  });
  return Promise.race([work, stop]).finally(() => clearTimeout(timer));
}

export function createApp(list: Service[], settings: Settings = {}) {
  const { perMinute = 600, now = Date.now, stopAfterMs = 20_000, readMs = 3000, log } = settings;
  const byId = new Map(list.map((s) => [s.id, s]));
  const seen = new Map<string, { since: number; count: number }>();

  const allowed = (req: Request, s: Service): boolean => {
    const who = `${req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}${s.perMinute ? ` ${s.id}` : ''}`;
    const t = now();
    const w = seen.get(who);
    if (!w || t - w.since >= 60_000) {
      if (seen.size > 5000) seen.clear();
      seen.set(who, { since: t, count: 1 });
      return true;
    }
    return ++w.count <= (s.perMinute ?? perMinute);
  };

  return async function handle(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    if (path === '/health') {
      return json(200, { ok: true, services: list.map((s) => ({ id: s.id, intent: s.intent, example: example(s) })) });
    }
    const s = path.startsWith('/v1/') ? byId.get(path.slice(4)) : undefined;
    if (!s) return json(404, { error: 'No such service.', see: '/health' });
    if (!allowed(req, s)) return json(429, { error: 'Too many requests. Wait a minute and try again.' });
    // Only the node's own questions are noted, and never those of services that take private documents.
    const noted = log && !s.documents && /^Go-http-client/.test(req.headers.get('user-agent') ?? '') ? req.clone().text().catch(() => '') : undefined;
    const reply = async (status: number, body: Record<string, unknown>) => {
      if (noted) log!(JSON.stringify({ asked: s.id, status, with: (new URL(req.url).search + await noted).slice(0, 1200), said: String(body.answer ?? body.error).slice(0, 500) }));
      return json(status, body);
    };
    try {
      const { q, unused } = await readInputs(req, s), r = await stopAfter(s.stopAfterMs ?? stopAfterMs, limited(() => s.run(q), readMs));
      return await reply(200, shape(unused.length ? { ...r, limits: [notUsed(unused, s), ...(r.limits ?? [])] } : r));
    } catch (e) {
      if (e instanceof BadInput) return reply(400, { error: e.message, example: example(s) });
      if (e instanceof SourcesDown) return reply(503, { error: e.message });
      console.error(`${s.id} failed`, e);
      return reply(500, { error: 'Something went wrong on our side.' });
    }
  };
}
