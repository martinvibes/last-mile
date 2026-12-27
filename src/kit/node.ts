import type { IncomingMessage, ServerResponse } from 'node:http';

/** Runs a Request -> Response function behind Node's own server, here or on a host. */
export function toNode(handle: (req: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try { await serve(req, res); } catch (e) {
      // A method the platform forbids, an unreadable address, or a caller that hung up. One bad request must not stop the others.
      console.warn(`request not readable: ${(e as Error).message}`);
      if (!res.headersSent) res.writeHead(400, { 'content-type': 'application/json' });
      res.end('{"error":"The request could not be read."}');
    }
  };

  async function serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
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
    const out = await handle(new Request(`http://local${req.url?.startsWith('/') ? req.url : '/'}`, { method, headers, body }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(await out.text());
  }
}
