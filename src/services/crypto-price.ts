import { getJson, HttpError, stamped } from '../kit/fetch.ts';
import { nowIso, plain, sig } from '../kit/num.ts';
import { findCoin, oldSymbol } from '../kit/tokens.ts';
import { BadInput, SourcesDown, type Service } from '../kit/types.ts';

const ENDS_IN_USD = new Set(['FDUSD', 'TUSD', 'BUSD', 'PYUSD', 'GUSD', 'LUSD', 'SUSD', 'RLUSD', 'CRVUSD', 'FRXUSD', 'USDUSD', 'AUSD', 'USD', 'SYRUPUSDC', 'SYRUPUSDT']);

const withoutQuestion = (s: string) => s.replace(/^(?:what(?: is|'s) )?(?:the )?(?:current |latest |live )?(?:price|value) of (?:the )?/i, '').replace(/(?: coin| token)?(?: price)?$/i, '').trim();
const withoutDollars = (s: string) => s.replace(/\s*(?:[\/\-_:]|\bin\b|\bto\b|\s)\s*(?:us dollars?|dollars?|usdt|usdc|usd)$/i, '').trim();

/** The symbol a coin trades under. The whole text is looked up first, so Bitcoin SV is never read as Bitcoin. */
export function parseSymbol(input: string): string {
  const text = (input.match(/\(([A-Za-z0-9]{1,12})\)/)?.[1] ?? input).trim().replace(/^\$|[?!]+$/g, '').replace(/\s+/g, ' ');
  for (const t of [text, withoutQuestion(text), withoutDollars(text), withoutQuestion(withoutDollars(text)), text.split(/[\/\-_:]/)[0].trim()]) {
    const coin = t && findCoin(t);
    if (coin) return coin.symbol;
  }
  const s = withoutQuestion(withoutDollars(text)).split(/[\/\-_:]/)[0].trim().toUpperCase();
  if (/ /.test(s)) throw new BadInput(`"${input}" is not a coin we recognise. Send its symbol, such as BTC, ETH or SOL.`);
  if (!/^[A-Z0-9]{1,12}$/.test(s)) throw new BadInput('Give a coin symbol such as BTC, ETH or SOL.');
  const cut = s.match(/^([A-Z0-9]{2,})(USDT|USDC|USD)$/);
  return cut && !ENDS_IN_USD.has(s) ? findCoin(cut[1])?.symbol ?? cut[1] : s;
}

export function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

const FIAT = new Set(Intl.supportedValuesOf('currency'));
type Quote = { name: string; price: number };

/** The middle price of the largest group of quotes that agree within 2%, or failing that 5%. Null when no two agree. */
export function combine(quotes: Quote[]): { price: number; used: string[]; dropped: string[] } | null {
  for (const limit of [0.02, 0.05]) {
    const groups = quotes.map((q) => quotes.filter((x) => Math.abs(x.price / q.price - 1) <= limit)).sort((x, y) => y.length - x.length);
    const [best] = groups;
    const rival = groups.find((g) => g.length === best.length && !g.some((q) => best.includes(q)));
    if (rival || (best.length < 2 && quotes.length > 1)) continue;
    return { price: median(best.map((q) => q.price)), used: best.map((q) => q.name), dropped: quotes.filter((q) => !best.includes(q)).map((q) => q.name) };
  }
  return null;
}

const NOT_LISTED = null;
const mid = (bid: unknown, ask: unknown): number => (Number(bid) + Number(ask)) / 2;

type Exchange = { name: string; url(s: string): string; read(body: any): number | null };
const EXCHANGES: Exchange[] = [
  {
    name: 'Kraken', url: (s) => `https://api.kraken.com/0/public/Ticker?pair=${s}USD`,
    read: (b) => {
      if (b.error?.length) { if (/unknown asset/i.test(b.error[0])) return NOT_LISTED; throw new Error(b.error[0]); }
      const t = Object.values(b.result)[0] as { a: string[]; b: string[] };
      return mid(t.b[0], t.a[0]);
    },
  },
  { name: 'Coinbase', url: (s) => `https://api.coinbase.com/v2/prices/${s}-USD/spot`, read: (b) => Number(b.data.amount) },
  // Bitstamp answers an unknown pair with its whole price list.
  { name: 'Bitstamp', url: (s) => `https://www.bitstamp.net/api/v2/ticker/${s.toLowerCase()}usd/`, read: (b) => (Array.isArray(b) ? NOT_LISTED : mid(b.bid, b.ask)) },
  { name: 'Gemini', url: (s) => `https://api.gemini.com/v1/pubticker/${s.toLowerCase()}usd`, read: (b) => mid(b.bid, b.ask) },
];
const COINGECKO: Exchange = {
  name: 'CoinGecko', url: (s) => `https://api.coingecko.com/api/v3/simple/price?${findCoin(s) ? `ids=${findCoin(s)!.id}` : `symbols=${s.toLowerCase()}`}&vs_currencies=usd`,
  read: (b) => (Object.values(b)[0] as { usd?: number } | undefined)?.usd ?? NOT_LISTED,
};

type Result = { name: string; url: string; price: number | null; down: boolean; read_at: string };
async function ask(x: Exchange, symbol: string): Promise<Result> {
  const url = x.url(symbol);
  try {
    const { value: price, read_at } = await stamped(url, 15_000, async () => x.read(await getJson(url, { timeoutMs: 5000 })));
    if (price !== null && !(price > 0 && Number.isFinite(price))) throw new Error('no usable price');
    return { name: x.name, url, price, down: false, read_at };
  } catch (e) {
    const notListed = e instanceof HttpError && (e.status === 404 || e.status === 400);
    if (!notListed) console.warn(`source failed: ${x.name}: ${(e as Error).message}`);
    return { name: x.name, url, price: null, down: !notListed, read_at: nowIso() };
  }
}

export const cryptoPrice: Service = {
  id: 'crypto-price',
  intent: 'CRYPTO_PRICE_USD',
  title: 'Last Mile Crypto Price',
  description: 'Current price of a crypto asset in US dollars: the middle price across Kraken, Coinbase, Bitstamp and Gemini, with each exchange named and outliers dropped.',
  params: [{ name: 'symbol', type: 'string', required: true, description: 'Coin symbol, for example BTC, ETH, SOL, BNB or XRP. Send the symbol only, without a currency pair.', aliases: ['asset', 'coin', 'ticker', 'key', 'query', 'q'] }],
  example: { symbol: 'BTC' },
  mapping: { input: { symbol: { from: 'symbol', how: 'Coin symbol in upper case, for example Bitcoin -> BTC.' } }, output: { price_usd: { path: 'price_usd' } } },
  async run(q) {
    const symbol = parseSymbol(q.symbol);
    if (FIAT.has(symbol) && !findCoin(symbol)) return { fields: { symbol }, answer: `${symbol} is an ordinary currency, not a crypto asset, so no crypto price is given.`, sources: [] };
    const old = oldSymbol(symbol);
    const results = await Promise.all(EXCHANGES.map(async (x) => { const r = await ask(x, symbol); return old && r.price === null && !r.down ? ask(x, old) : r; }));
    const priced = () => results.filter((r): r is Result & { price: number } => r.price !== null);
    if (priced().length < 2 || !combine(priced())) results.push(await ask(COINGECKO, symbol)); // a third opinion
    const found = priced();

    if (!found.length) {
      if (results.filter((r) => !r.down).length < 2) throw new SourcesDown('The exchanges could not be reached just now. Try again shortly.');
      return {
        fields: { symbol }, answer: `No US dollar price was found for ${symbol} on ${results.filter((r) => !r.down).map((r) => r.name).join(', ')}.`,
        as_of: nowIso(), sources: results.filter((r) => !r.down).map((r) => ({ name: r.name, url: r.url, read_at: r.read_at })),
      };
    }

    const c = combine(found);
    const read_at = found.map((r) => r.read_at).sort()[0];
    if (!c) {
      const quotes = found.map((r) => `${r.name} $${plain(sig(r.price, 8))}`).join(', ');
      return { fields: { symbol }, answer: `No reliable US dollar price can be given for ${symbol}: the sources disagree (${quotes}). They may be pricing different coins that share this symbol.`, as_of: read_at, sources: found.map((r) => ({ name: r.name, url: r.url, read_at: r.read_at, note: `$${plain(sig(r.price, 8))}` })) };
    }
    const price_usd = sig(c.price, 8);
    const used = found.filter((r) => c.used.includes(r.name));
    const spread = (Math.max(...used.map((r) => r.price)) / Math.min(...used.map((r) => r.price)) - 1) * 100;
    const limits: string[] = [];
    if (used.length === 1) limits.push(`Only ${used[0].name} gave a price, so it could not be cross-checked.`);
    if (spread > 2) limits.push(`The sources disagree by ${spread.toFixed(1)}%, so treat this price with care.`);
    return {
      fields: { symbol, price_usd },
      answer: `${symbol}${old ? ` (formerly ${old})` : ''} is $${plain(price_usd)} right now, ${used.length === 1 ? `according to ${used[0].name}` : `the middle price across ${used.map((r) => r.name).join(', ')}`}.`,
      as_of: read_at,
      sources: used.map((r) => ({ name: r.name, url: r.url, read_at: r.read_at, note: `$${plain(sig(r.price, 8))}` })),
      checks: { quotes: Object.fromEntries(found.map((r) => [r.name, sig(r.price, 8)])), spread_pct: Number(spread.toFixed(3)), dropped_as_outliers: c.dropped },
      limits: limits.length ? limits : undefined,
    };
  },
};
