import type { IncomingMessage, ServerResponse } from 'node:http';

/** Runs a Request -> Response function behind Node's own server, here or on a host. */
export function toNode(handle: (req: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 200_000) { res.writeHead(413).end('{"error":"The request is too large."}'); return; }
      chunks.push(c);
    }
    const method = req.method ?? 'GET';
    const body = method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks).toString('utf8');
    const out = await handle(new Request(new URL(req.url ?? '/', 'http://local'), { method, headers, body }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(await out.text());
  };
}
