import { lookup as dnsLookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { getJson, within } from './fetch.ts';
import type { Found } from './lookups.ts';
import type { Tool } from './model.ts';
import { isPublicAddress } from './net-guard.ts';
import { nowIso, plain, sig } from './num.ts';
import { isSolanaAddress } from './solana.ts';
import { BadInput, SourcesDown, type Source } from './types.ts';

// Two tools only the task boss has: they answer parts of a job that none of the 22 services covers.

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', SOL = 'So11111111111111111111111111111111111111112';
type Quote = { out: number; venues: string[]; impact?: number };
type Asset = { id: string; symbol: string; decimals: number; holderCount?: number; audit?: { topHoldersPercentage?: number }; totalSupply?: number };

const jupiter = async (from: string, to: string, amount: bigint): Promise<Quote> => {
  const q = await getJson<{ outAmount: string; routePlan: { swapInfo: { label: string } }[] }>(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${from}&outputMint=${to}&amount=${amount}&slippageBps=50`, { timeoutMs: 8000 });
  if (!(Number(q.outAmount) > 0)) throw new Error('no route');
  return { out: Number(q.outAmount), venues: [...new Set(q.routePlan.map((r) => r.swapInfo.label))] };
};
const raydium = async (from: string, to: string, amount: bigint): Promise<Quote> => {
  const q = await getJson<{ success: boolean; data?: { outputAmount: string; priceImpactPct: number } }>(`https://transaction-v1.raydium.io/compute/swap-base-in?inputMint=${from}&outputMint=${to}&amount=${amount}&slippageBps=50&txVersion=V0`, { timeoutMs: 8000 });
  if (!q.success || !(Number(q.data?.outputAmount) > 0)) throw new Error('no route');
  return { out: Number(q.data!.outputAmount), venues: ['Raydium'], impact: q.data!.priceImpactPct };
};
const units = (n: number, decimals: number) => plain(Number((n / 10 ** decimals).toFixed(Math.min(decimals, 6))));

/** What a trade of this size would bring right now, how far the size moves the price, and how many hold the token. */
export async function solanaMarket(input: Record<string, unknown>): Promise<Found> {
  const mint = String(input.mint ?? '').trim();
  if (!isSolanaAddress(mint)) throw new BadInput(`"${mint.slice(0, 60)}" is not a Solana token address.`);
  const usd = input.amount_usd === undefined || input.amount_usd === '' ? 10_000 : Number(String(input.amount_usd).replace(/[$,\s]/g, ''));
  if (!(usd > 0 && usd <= 1e8)) throw new BadInput('The amount in US dollars must be a number between 0 and 100,000,000.');
  const sell = mint === USDC, [from, to] = sell ? [USDC, SOL] : [USDC, mint];
  const big = BigInt(Math.round(usd * 1e6)), small = big / 100n || 1n;

  const read = nowIso();
  const asset = getJson<Asset[]>(`https://datapi.jup.ag/v1/assets/search?query=${mint}`, { timeoutMs: 8000 }).then((l) => l.find((a) => a.id === mint) ?? null).catch(() => null);
  const [j, js, r, info] = await Promise.all([jupiter(from, to, big).catch(() => null), jupiter(from, to, small).catch(() => null), raydium(from, to, big).catch(() => null), asset]);
  const best = j ?? r;
  if (!best) throw new SourcesDown('Neither Jupiter nor Raydium gave a quote for this token just now.');
  const decimals = sell ? 9 : info?.decimals;
  if (decimals === undefined) throw new SourcesDown('The number of decimals of this token could not be read, so the quote cannot be put in words.');
  const symbol = info?.symbol ?? (sell ? 'USDC' : 'of the token'), gets = sell ? 'SOL' : symbol;
  // The size's own effect: the rate for the whole amount against the rate for a hundredth of it.
  const impact = j && js ? sig(Math.max(0, 1 - Number(j.out) / Number(big) / (js.out / Number(small))) * 100, 3) : j ? undefined : r!.impact;
  const receives = `${units(best.out, decimals)} ${gets}`, other = j && r ? `${units(r.out, decimals)} ${gets}` : undefined;
  const top = info?.audit?.topHoldersPercentage, holders = info?.holderCount;
  const sources: Source[] = [
    ...(j ? [{ name: 'Jupiter quote (best route over Solana exchanges)', url: `https://lite-api.jup.ag/swap/v1/quote?inputMint=${from}&outputMint=${to}&amount=${big}&slippageBps=50`, read_at: read }] : []),
    ...(r ? [{ name: 'Raydium quote', url: `https://transaction-v1.raydium.io/compute/swap-base-in?inputMint=${from}&outputMint=${to}&amount=${big}&slippageBps=50&txVersion=V0`, read_at: read }] : []),
    ...(info ? [{ name: 'Jupiter token data', url: `https://datapi.jup.ag/v1/assets/search?query=${mint}`, read_at: read }] : []),
  ];
  return {
    fields: {
      mint, sells: `${plain(usd)} USDC`, receives, ...(impact === undefined ? {} : { price_impact_percent: impact }), venues: best.venues, ...(other ? { raydium_receives: other } : {}),
      ...(holders === undefined ? {} : { holders }), ...(top === undefined ? {} : { top_holders_percent: sig(top, 4) }),
    },
    answer: [
      `Trading ${plain(usd)} USDC for ${sell ? 'SOL' : symbol} on Solana would bring ${receives} at ${read}, through ${best.venues.join(', ')}${j ? ', the best route Jupiter finds' : ''}.`,
      impact === undefined ? 'The price impact could not be worked out.' : j ? `Price impact ${impact}%, measured against the rate for a trade of a hundredth of the size.` : `Price impact ${impact}%, as Raydium states it.`,
      other ? `Raydium alone quotes ${other}.` : '',
      'This is a quote, not a trade, and it changes within seconds.',
      holders === undefined && top === undefined ? 'The holders could not be read.' : `${holders === undefined ? '' : `Jupiter counts ${holders.toLocaleString('en-US')} holders. `}${top === undefined ? '' : `The top holders have ${sig(top, 4)}% of the supply. That is Jupiter's own figure, and it does not say how many wallets it counts or whether exchanges are among them.`}`.trim(),
    ].filter(Boolean).join(' '),
    sources, as_of: read,
  };
}

type Address = { address: string; family: number };
/** The address to connect to, if every address the name points at is on the open internet. */
export async function vetted(host: string, look: (host: string) => Promise<Address[]> = (h) => dnsLookup(h, { all: true })): Promise<Address> {
  const all = isIP(host) ? [{ address: host, family: isIP(host) }] : await look(host);
  if (!all.length || !all.every((a) => isPublicAddress(a.address))) throw new BadInput(`${host} is not on the public internet.`);
  return all[0];
}

type Got = { status: number; headers: Record<string, string | string[] | undefined>; body: string };
const MOST = 2_000_000;
/** One request. The connection goes to the address that was just checked, so a name cannot point elsewhere in between. */
async function fetchPage(url: URL): Promise<Got> {
  const to = await vetted(url.hostname.replace(/^\[|\]$/g, ''));
  return new Promise((done, fail) => {
    const req = request(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; page-reader)', accept: 'text/html,text/plain,application/json;q=0.9', 'accept-encoding': 'identity', 'accept-language': 'en' },
      lookup: (_h, o: any, cb: any) => (o?.all ? cb(null, [to]) : cb(null, to.address, to.family)), timeout: 7000,
    }, (res) => {
      const parts: Buffer[] = [];
      let size = 0;
      const end = () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(parts).toString('utf8') });
      res.on('data', (b: Buffer) => { parts.push(b); size += b.length; if (size > MOST) { res.destroy(); end(); } });
      res.on('end', end).on('error', fail);
    });
    req.on('timeout', () => req.destroy(new Error('it took too long'))).on('error', fail).end();
  });
}

function pageUrl(text: string, base?: URL): URL {
  let url: URL;
  try { url = new URL(text, base); } catch { throw new BadInput(`"${text.slice(0, 80)}" is not a web address.`); }
  if (url.protocol === 'http:') url = new URL(url.href.replace(/^http:/, 'https:'));
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.port || url.username || url.password || (!isIP(host) && !host.includes('.')) || (isIP(host) && !isPublicAddress(host))) throw new BadInput(`${url.href.slice(0, 80)} is not a public web page.`);
  return url;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', euro: '€', pound: '£', copy: '©', hellip: '…' };
const unescape = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d, x, n) => { const c = d ? Number(d) : x ? parseInt(x, 16) : 0; return c ? (c < 0x110000 ? String.fromCodePoint(c) : ' ') : ENTITIES[n?.toLowerCase()] ?? all; });
const HIDDEN = /^(?:script|style|noscript|svg|template|head)$/i, BREAKS = /^(?:br|\/(?:p|div|li|tr|h\d|section|td|th))$/i;
/** The text of a page, read once from front to back, so that no page can be built to make this slow. */
function textOf(html: string): string {
  const tags = /<(?:!--|(\/?[a-z][a-z0-9]*))/gi, unclosed = new Set<string>();
  let out = '', from = 0;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    out += html.slice(from, m.index);
    const name = m[1], end = html.indexOf(name ? '>' : '-->', tags.lastIndex);
    if (end < 0) { from = name ? m.index : html.length; break; } // nothing after this place can be a tag
    from = end + (name ? 1 : 3);
    if (name && HIDDEN.test(name) && html[end - 1] !== '/' && !unclosed.has(name.toLowerCase())) {
      const close = new RegExp(`</${name}\\s*>`, 'gi');
      close.lastIndex = from;
      if (close.test(html)) from = close.lastIndex; else unclosed.add(name.toLowerCase());
    }
    out += name && BREAKS.test(name) ? '\n' : ' ';
    tags.lastIndex = from;
  }
  return unescape(out + html.slice(from)).replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();
}
/** The title of a page, cut to the length of a long headline. */
function titleOf(html: string): string {
  const at = html.search(/<title\b/i), start = at < 0 ? -1 : html.indexOf('>', at);
  return start < 0 ? '' : textOf(html.slice(start + 1, start + 2001).split(/<\/title/i)[0]).replace(/\s+/g, ' ').slice(0, 200).trim();
}

/** Up to five places in the text that hold the words, each with what stands around it. */
function places(text: string, words: string): string[] {
  const low = text.toLowerCase(), w = words.toLowerCase(), out: string[] = [];
  for (let at = low.indexOf(w), past = -1; at >= 0 && out.length < 5; at = low.indexOf(w, at + w.length)) {
    if (at < past) continue;
    past = at + 250;
    out.push(text.slice(Math.max(0, at - 200), past).trim());
  }
  return out;
}

/** Reads a public web page as plain text. */
export async function openPage(input: Record<string, unknown>, get: (url: URL) => Promise<Got> = fetchPage): Promise<Found> {
  const words = String(input.find ?? '').trim().slice(0, 100);
  let url = pageUrl(String(input.url ?? '').trim()), got = await get(url);
  for (let hops = 0; got.status >= 300 && got.status < 400 && got.headers.location; hops++) {
    if (hops === 3) throw new Error('The page kept sending a redirect.');
    url = pageUrl(String(got.headers.location), url);
    got = await get(url);
  }
  if (got.status !== 200) throw new Error(`${url.hostname} answered with status ${got.status}, so the page could not be read.`);
  const type = String(got.headers['content-type'] ?? 'text/html');
  if (!/^(?:text\/(?:html|plain|csv|markdown)|application\/(?:json|xhtml\+xml))/i.test(type)) throw new Error(`That address holds ${type.split(';')[0]}, not a page of text.`);
  const isHtml = /html/i.test(type), title = isHtml ? titleOf(got.body) : '';
  const text = isHtml ? textOf(got.body) : got.body.trim();
  if (!text) throw new Error('The page holds no text without running its scripts, so it could not be read.');
  const found = words ? places(text, words) : [];
  const read = nowIso();
  return {
    fields: { title, page_length: text.length },
    answer: words ? (found.length ? found.join(' […] ') : `"${words}" does not appear in the text of this page. It begins: ${text.slice(0, 600)}`) : `${text.slice(0, 4000)}${text.length > 4000 ? ' [cut: the page is longer]' : ''}`,
    sources: [{ name: title || url.hostname, url: url.href, read_at: read }], as_of: read,
  };
}

const say = async (work: Promise<Found>) => JSON.stringify(await within(11_000, work));
export const bossTools: Tool[] = [
  {
    name: 'solana_token_market', title: 'Solana token market',
    description: 'For a Solana token: a live quote for a trade of a given size in US dollars, its price impact, the exchanges used, the number of holders and the share of the top holders. It never trades.',
    input_schema: { type: 'object', properties: { mint: { type: 'string', description: 'The token address on Solana.' }, amount_usd: { type: 'string', description: 'Size of the trade in US dollars. 10000 when left out.' } }, required: ['mint'] },
    run: (input) => say(solanaMarket(input)),
  },
  {
    name: 'read_page', title: 'Web page reader',
    description: 'Reads one public web page as text, such as an official page of a company or an authority. It cannot search: give the exact address. Use it when no other tool covers the fact and you know the page.',
    input_schema: { type: 'object', properties: { url: { type: 'string', description: 'The full https address.' }, find: { type: 'string', description: 'Words to look for. Only the places that hold them come back.' } }, required: ['url'] },
    run: (input) => say(openPage(input)),
  },
];
