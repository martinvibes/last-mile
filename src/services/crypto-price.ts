import { cached, getJson, HttpError } from '../kit/fetch.ts';
import { nowIso, plain, sig } from '../kit/num.ts';
import { BadInput, SourcesDown, type Service } from '../kit/types.ts';

const NAMES: Record<string, string> = {
  bitcoin: 'BTC', xbt: 'BTC', ethereum: 'ETH', ether: 'ETH', solana: 'SOL', 'binance coin': 'BNB', binancecoin: 'BNB', ripple: 'XRP',
  cardano: 'ADA', dogecoin: 'DOGE', tron: 'TRX', toncoin: 'TON', avalanche: 'AVAX', chainlink: 'LINK', polkadot: 'DOT', polygon: 'POL',
  matic: 'POL', litecoin: 'LTC', 'bitcoin cash': 'BCH', 'shiba inu': 'SHIB', stellar: 'XLM', uniswap: 'UNI', monero: 'XMR', tether: 'USDT',
  'usd coin': 'USDC', aptos: 'APT', cosmos: 'ATOM', arbitrum: 'ARB', optimism: 'OP', hedera: 'HBAR', 'internet computer': 'ICP',
  filecoin: 'FIL', 'ethereum classic': 'ETC', near: 'NEAR', 'near protocol': 'NEAR', maker: 'MKR', zcash: 'ZEC', tezos: 'XTZ',
};
const ENDS_IN_USD = new Set(['FDUSD', 'TUSD', 'BUSD', 'PYUSD', 'GUSD', 'LUSD', 'SUSD', 'RLUSD', 'CRVUSD', 'FRXUSD', 'USDUSD', 'AUSD', 'USD']);

export function parseSymbol(input: string): string {
  let s = input.trim().replace(/^\$/, '').replace(/\b(price|coin price|token)\b/gi, '').trim();
  const inBrackets = s.match(/\(([A-Za-z0-9]{1,12})\)/);
  if (inBrackets) s = inBrackets[1];
  const name = NAMES[s.toLowerCase().replace(/\s+/g, ' ')];
  if (name) return name;
  s = s.split(/[\/\-_:\s]/)[0].toUpperCase();
  if (!/^[A-Z0-9]{1,12}$/.test(s)) throw new BadInput('Give a coin symbol such as BTC, ETH or SOL.');
  const cut = s.match(/^([A-Z0-9]{2,})(USDT|USDC|USD)$/);
  if (cut && !ENDS_IN_USD.has(s)) s = cut[1];
  return NAMES[s.toLowerCase()] ?? s;
}

export function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

type Quote = { name: string; price: number };

/** The middle price. With three or more quotes, any that is over 2% away from the middle is dropped. */
export function combine(quotes: Quote[]): { price: number; used: string[]; dropped: string[] } {
  const middle = median(quotes.map((q) => q.price));
  const keep = quotes.length < 3 ? quotes : quotes.filter((q) => Math.abs(q.price / middle - 1) <= 0.02);
  const used = keep.length ? keep : quotes;
  return { price: median(used.map((q) => q.price)), used: used.map((q) => q.name), dropped: quotes.filter((q) => !used.includes(q)).map((q) => q.name) };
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
  name: 'CoinGecko', url: (s) => `https://api.coingecko.com/api/v3/simple/price?symbols=${s.toLowerCase()}&vs_currencies=usd`,
  read: (b) => (Object.values(b)[0] as { usd?: number } | undefined)?.usd ?? NOT_LISTED,
};

type Result = { name: string; url: string; price: number | null; down: boolean };
async function ask(x: Exchange, symbol: string): Promise<Result> {
  const url = x.url(symbol);
  try {
    const price = await cached(url, 15_000, async () => x.read(await getJson(url, { timeoutMs: 5000 })));
    if (price !== null && !(price > 0 && Number.isFinite(price))) throw new Error('no usable price');
    return { name: x.name, url, price, down: false };
  } catch (e) {
    const notListed = e instanceof HttpError && (e.status === 404 || e.status === 400);
    if (!notListed) console.warn(`source failed: ${x.name}: ${(e as Error).message}`);
    return { name: x.name, url, price: null, down: !notListed };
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
    const results = await Promise.all(EXCHANGES.map((x) => ask(x, symbol)));
    if (results.filter((r) => r.price !== null).length < 2) results.push(await ask(COINGECKO, symbol));
    const found = results.filter((r): r is Result & { price: number } => r.price !== null);
    const read_at = nowIso();

    if (!found.length) {
      if (results.filter((r) => !r.down).length < 2) throw new SourcesDown('The exchanges could not be reached just now. Try again shortly.');
      return {
        fields: { symbol }, answer: `No US dollar price was found for ${symbol} on ${results.filter((r) => !r.down).map((r) => r.name).join(', ')}.`,
        as_of: read_at, sources: results.filter((r) => !r.down).map((r) => ({ name: r.name, url: r.url, read_at })),
      };
    }

    const c = combine(found);
    const price_usd = sig(c.price, 8);
    const used = found.filter((r) => c.used.includes(r.name));
    const spread = (Math.max(...used.map((r) => r.price)) / Math.min(...used.map((r) => r.price)) - 1) * 100;
    const limits: string[] = [];
    if (used.length === 1) limits.push(`Only ${used[0].name} gave a price, so it could not be cross-checked.`);
    if (spread > 3) limits.push(`The sources disagree by ${spread.toFixed(1)}%, so treat this price with care.`);
    return {
      fields: { symbol, price_usd },
      answer: `${symbol} is $${plain(price_usd)} right now, ${used.length === 1 ? `according to ${used[0].name}` : `the middle price across ${used.map((r) => r.name).join(', ')}`}.`,
      as_of: read_at,
      sources: used.map((r) => ({ name: r.name, url: r.url, read_at, note: `$${plain(sig(r.price, 8))}` })),
      checks: { quotes: Object.fromEntries(found.map((r) => [r.name, sig(r.price, 8)])), spread_pct: Number(spread.toFixed(3)), dropped_as_outliers: c.dropped },
      limits: limits.length ? limits : undefined,
    };
  },
};
