import { cached, getJson } from '../kit/fetch.ts';
import { nowIso, plain, sig } from '../kit/num.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';

const CODES = new Set(Intl.supportedValuesOf('currency'));
const label = new Intl.DisplayNames(['en'], { type: 'currency' });
const COMMON: Record<string, string> = {
  $: 'USD', us$: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₦': 'NGN', '₹': 'INR', '₩': 'KRW', dollar: 'USD', 'american dollar': 'USD', euro: 'EUR',
  pound: 'GBP', 'british pound': 'GBP', sterling: 'GBP', 'pound sterling': 'GBP', yen: 'JPY', yuan: 'CNY', renminbi: 'CNY', rmb: 'CNY', cnh: 'CNY', rupee: 'INR',
  franc: 'CHF', peso: 'MXN', krona: 'SEK', krone: 'NOK', won: 'KRW', real: 'BRL', rand: 'ZAR', naira: 'NGN', cedi: 'GHS', shilling: 'KES',
  dirham: 'AED', riyal: 'SAR', ruble: 'RUB', rouble: 'RUB', lira: 'TRY', zloty: 'PLN', shekel: 'ILS', baht: 'THB', ringgit: 'MYR', rupiah: 'IDR', dong: 'VND',
};
const plural = (s: string) => s.replace(/(ies)$/, 'y').replace(/s$/, '');
const BY_NAME = new Map<string, string>();
for (const c of CODES) { const n = (label.of(c) ?? '').toLowerCase(); BY_NAME.set(n, c); BY_NAME.set(plural(n), c); }
for (const [k, v] of Object.entries(COMMON)) BY_NAME.set(k, v);

export function parseCurrency(input: string): string {
  let s = input.trim();
  const inBrackets = s.match(/\(([A-Za-z]{3})\)/);
  if (inBrackets) s = inBrackets[1];
  if (CODES.has(s.toUpperCase())) return s.toUpperCase();
  const k = s.toLowerCase().replace(/[.]/g, '').replace(/^u s /, 'us ').replace(/\s+/g, ' ');
  const hit = BY_NAME.get(k) ?? BY_NAME.get(plural(k));
  if (!hit) throw new BadInput(`'${input}' is not a currency we recognise. Use a three-letter code such as USD, EUR or NGN.`);
  return hit;
}

/** Turns 1,000.50 and 1.000,50 and 1,00,000 into plain numbers. Leaves anything unclear as it is, to be refused. */
function separators(s: string): string {
  const m = /^([\d.,]+)(.*)$/.exec(s);
  if (!m) return s;
  let n = m[1];
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n) || /^\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(n)) n = n.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(n) || /^\d{1,3}(\.\d{3}){2,}$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{1,2}$/.test(n)) n = n.replace(',', '.');
  return n + m[2];
}

const TIMES: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, b: 1e9, billion: 1e9 };
export function parseAmount(input: string): number {
  const bare = input.trim().replace(/^[a-z]{3}(?=[\s\d])|(?<=[\d\s.])[a-z]{3}$/gi, (c) => (CODES.has(c.toUpperCase()) ? '' : c));
  const s = separators(bare.toLowerCase().replace(/[$€£¥₦₹₩\s_]/g, ''));
  const m = s.match(/^(\d+(?:\.\d+)?|\.\d+)(?:e(\d{1,2}))?(k|thousand|million|m|bn|billion|b)?$/);
  const n = m ? Number(m[1]) * 10 ** Number(m[2] ?? 0) * (m[3] ? TIMES[m[3]] : 1) : NaN;
  if (!(n >= 0 && n <= 1e15)) throw new BadInput(`'${input}' is not an amount we can convert. Use a number from 0 to 1,000,000,000,000,000.`);
  return n;
}

type Table = { rates: Record<string, number>; date: string; source: Source };

/** European Central Bank reference rates. About 30 currencies, one update per working day. */
const official = () => cached('fx:ecb', 30 * 60_000, async (): Promise<Table> => {
  const url = 'https://api.frankfurter.dev/v1/latest';
  const b = await getJson<{ base: string; date: string; rates: Record<string, number> }>(url);
  return { rates: { ...b.rates, [b.base]: 1 }, date: b.date, source: { name: 'European Central Bank rates via Frankfurter', url, read_at: nowIso(), note: `rates of ${b.date}` } };
});

/** About 160 currencies, one update per day. Its terms ask for this link. */
const wide = () => cached('fx:er', 60 * 60_000, async (): Promise<Table> => {
  const b = await getJson<{ result: string; time_last_update_unix: number; rates: Record<string, number> }>('https://open.er-api.com/v6/latest/USD');
  if (b.result !== 'success') throw new Error('open.er-api.com refused');
  const date = new Date(b.time_last_update_unix * 1000).toISOString().slice(0, 10);
  return { rates: b.rates, date, source: { name: 'Rates By Exchange Rate API', url: 'https://www.exchangerate-api.com', read_at: nowIso(), note: `rates of ${date}` } };
});

/** Live market prices for the major currencies, as units per US dollar. Quotes with a gap over 0.3% are ignored. */
const market = () => cached('fx:live', 60_000, async (): Promise<Table> => {
  const url = 'https://api.kraken.com/0/public/Ticker?pair=EURUSD,GBPUSD,USDJPY,AUDUSD,USDCAD,USDCHF';
  const b = await getJson<{ error: string[]; result: Record<string, { a: string[]; b: string[] }> }>(url, { timeoutMs: 4000 });
  if (b.error?.length) throw new Error(b.error[0]);
  const rates: Record<string, number> = { USD: 1 };
  for (const [pair, t] of Object.entries(b.result)) {
    const [bid, ask] = [Number(t.b[0]), Number(t.a[0])];
    const price = (bid + ask) / 2;
    if (!(price > 0) || ask / bid - 1 > 0.003) continue;
    const other = pair.match(/EUR|GBP|JPY|AUD|CAD|CHF/)?.[0];
    if (other) rates[other] = pair.replace(/^Z/, '').startsWith('USD') ? price : 1 / price;
  }
  const read_at = nowIso();
  return { rates, date: read_at, source: { name: 'Kraken live currency market', url, read_at } };
});

const cross = (t: Table | null, from: string, to: string): number | null => (t?.rates[from] && t.rates[to] ? t.rates[to] / t.rates[from] : null);
const orNull = (name: string, p: Promise<Table>) => p.catch((e: Error) => { console.warn(`source failed: ${name}: ${e.message}`); return null; });

export const currency: Service = {
  id: 'currency',
  intent: 'CURRENCY_EXCHANGE_CONVERT',
  title: 'Last Mile Currency',
  description: 'Converts an amount between about 160 currencies. Uses the European Central Bank reference rate, or the latest published daily rate for currencies it does not cover, and shows the live market rate beside it for major currencies.',
  params: [
    { name: 'from_currency', type: 'string', required: true, description: 'Currency to convert from, as a three-letter code such as USD.', aliases: ['from', 'base', 'source'] },
    { name: 'to_currency', type: 'string', required: true, description: 'Currency to convert into, as a three-letter code such as EUR.', aliases: ['to', 'quote', 'target', 'key'] },
    { name: 'amount', type: 'number', required: false, description: 'Amount to convert, in the source currency. 0 or more. Defaults to 1.', aliases: ['value'] },
  ],
  example: { from_currency: 'USD', to_currency: 'EUR', amount: '100' },
  mapping: {
    input: {
      from_currency: { from: 'from_currency', how: 'Three-letter code in upper case.' },
      to_currency: { from: 'to_currency', how: 'Three-letter code in upper case.' },
      amount: { from: 'amount' },
    },
    output: { converted_amount: { path: 'converted_amount' } },
  },
  async run(q) {
    const written = q.from_currency.match(/^\s*([\d.,]+(?:\s*(?:k|m|million|thousand)(?![a-z]))?)\s*([^\d\s].*)$/i);
    const from = parseCurrency(written ? written[2] : q.from_currency);
    const to = parseCurrency(q.to_currency);
    const amount = q.amount !== undefined ? parseAmount(q.amount) : written ? parseAmount(written[1]) : 1;
    const base = { from_currency: from, to_currency: to, amount };
    if (from === to) return { fields: { converted_amount: amount, ...base, rate: 1 }, answer: `${plain(amount)} ${from} is ${plain(amount)} ${to}: it is the same currency.`, sources: [] };

    const [live, ecb, er] = await Promise.all([orNull('Kraken', market()), orNull('Frankfurter', official()), orNull('open.er-api.com', wide())]);
    // The central bank rate, unless it is older than its longest holiday (Thursday to Tuesday at Easter) and the other table is newer.
    const has = [ecb, er].filter((t) => cross(t, from, to) !== null);
    const daily = (has.length === 2 && Date.parse(has[1]!.date) - Date.parse(has[0]!.date) > 5 * 86_400_000 ? has[1] : has[0]) ?? null;
    const dailyRate = cross(daily, from, to);
    const liveRate = cross(live, from, to);
    if (!daily && !live) throw new SourcesDown('The exchange rate sources could not be reached just now. Try again shortly.');
    // The published rate is the figure two people can agree on. The live market says where the price is this minute.
    const [chosen, rate] = dailyRate !== null ? [daily!, dailyRate] : [live, liveRate];
    if (rate === null || !chosen) {
      if (!ecb || !er) throw new SourcesDown('The exchange rate sources could not be reached just now. Try again shortly.');
      return { fields: base, answer: `No published rate was found for ${from} to ${to}, so this conversion is not covered.`, sources: [ecb.source, er.source] };
    }
    const convert = (r: number) => (amount * r >= 1000 ? Number((amount * r).toFixed(2)) : sig(amount * r, 6)); // cents alone would lose accuracy on small amounts
    const converted_amount = convert(rate);
    const gap = dailyRate !== null && liveRate !== null ? liveRate / dailyRate - 1 : null;
    const near = gap !== null && Math.abs(gap) <= 0.02;
    const how = chosen === live ? 'at the live market rate' : `at the ${chosen === ecb ? 'European Central Bank reference rate' : 'daily rate published'} for ${chosen.date}`;
    return {
      fields: { converted_amount, ...base, rate: sig(rate, 6) },
      answer: `${plain(amount)} ${from} is ${plain(converted_amount)} ${to} ${how}, 1 ${from} = ${plain(sig(rate, 6))} ${to}.${near ? ` The live market is at ${plain(convert(liveRate!))} ${to} for the same amount.` : ''}`,
      as_of: chosen === live ? chosen.source.read_at : chosen.date,
      sources: near ? [chosen.source, live!.source] : [chosen.source],
      checks: near ? { live_market_rate: sig(liveRate!, 6), difference_pct: Number((gap! * 100).toFixed(3)) } : undefined,
      limits: [
        chosen === live ? 'The published daily rates could not be reached, so this is the live market rate.' : 'This is a reference rate published once a day.',
        ...(gap !== null && !near ? ['The live market quote was too far from the published rate to be trusted, so it is left out.'] : []),
        'Banks and card companies add their own margin.',
      ],
    };
  },
};
