/** Sends the entries, one for each registered service. Used by scripts/submit.ts, which needs the owner's approval first. */
import { message, problems, type Entry } from './entry.ts';

const BACKEND = 'https://backend.telegraphprotocol.com/hackathon/signed/submissions';
type Item = { id: string; item: string; entry: Entry };
type Options = {
  /** The wallet the owner's Anjoman account signs in with. */
  account: string;
  sign(message: string): Promise<string>;
  fetch: typeof fetch;
  /** Service to the id Telegraph gave its entry. Filled in while sending. */
  sent: Record<string, string>;
  save(sent: Record<string, string>): void;
  /** Milliseconds between two requests. Telegraph allows 30 a minute. */
  wait: number;
  now?(): Date;
};

export async function submit(items: Item[], o: Options): Promise<string[]> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(o.account)) throw new Error('The Anjoman account wallet is missing or is not an address.');
  const wrong = items.flatMap((x) => problems(x.entry).map((p) => `${x.id}: ${p}`));
  if (wrong.length) throw new Error(wrong.join('\n'));
  const said: string[] = [];
  for (const [i, x] of items.entries()) {
    if (i) await new Promise((r) => setTimeout(r, o.wait));
    const old = o.sent[x.id], text = message({ action: old ? 'edit' : 'submit', item: x.item, account: o.account, at: o.now?.() ?? new Date() });
    const r = await o.fetch(old ? `${BACKEND}/${encodeURIComponent(old)}` : BACKEND, { method: old ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: text, signature: await o.sign(text), ...x.entry }), signal: AbortSignal.timeout(60_000) });
    const body = (await r.json().catch(() => ({}))) as { id?: string | number; message?: unknown };
    if (r.status === 409) { said.push(`${x.id} (${x.item}): ${String(body.message ?? 'already submitted')}`); continue; }
    if (!r.ok) throw new Error(`${x.id} (${x.item}) was refused with ${r.status}: ${String(body.message ?? 'no reason given')}. ${said.length} of ${items.length} were handled before it.`);
    if (!old) { o.sent[x.id] = String(body.id ?? ''); o.save(o.sent); }
    said.push(`${x.id} (${x.item}): ${old ? 'changed' : 'sent'}`);
  }
  return said;
}
