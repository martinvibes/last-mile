/** Money is held as whole millionths, so 0.1 + 0.2 is exactly 0.3. */
export type Money = bigint;
const ONE = 1_000_000n;
export const abs = (m: Money): Money => (m < 0n ? -m : m);
export const sum = (xs: Money[]): Money => xs.reduce((a, b) => a + b, 0n);
export const asNumber = (m: Money): number => Number(m) / 1e6;
export const times = (a: Money, b: Money): Money => { const p = a * b; return (p + (p < 0n ? -ONE : ONE) / 2n) / ONE; };
/** The same amount once rounded to cents, for products such as 3 × 33.333. */
export const sameCents = (a: Money, b: Money): boolean => abs(a - b) < 5_000n;

export function plain(m: Money): string {
  const [whole, part] = [abs(m) / ONE, String(abs(m) % ONE).padStart(6, '0').replace(/0{1,4}$/, '')];
  return `${m < 0n ? '-' : ''}${whole.toLocaleString('en-US')}.${part}`;
}

const SYMBOLS: Record<string, string> = { 'US$': 'USD', 'A$': 'AUD', 'AU$': 'AUD', 'C$': 'CAD', 'CA$': 'CAD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD', 'R$': 'BRL', '€': 'EUR', '£': 'GBP', '₹': 'INR', 'Rs.': 'INR', 'Rs': 'INR', '₦': 'NGN', '₩': 'KRW', '₺': 'TRY', '₽': 'RUB', '₴': 'UAH', '₫': 'VND', '₱': 'PHP', '₪': 'ILS', '₵': 'GHS', 'zł': 'PLN', 'Kč': 'CZK', '$': '$', '¥': '¥', 'kr': 'kr' };
const CODES = 'USD EUR GBP JPY CNY AUD CAD NZD SGD HKD CHF SEK NOK DKK INR NGN KES GHS ZAR EGP MAD AED SAR QAR KWD ILS TRY RUB UAH PLN CZK HUF RON BRL MXN ARS CLP COP PEN KRW TWD THB VND PHP IDR MYR PKR BDT LKR XOF XAF UGX TZS USDC USDT'.split(' ');
/** Signs that several currencies share. */
const SHARED: Record<string, { name: string; of: string }> = { $: { name: 'dollars ($)', of: 'USD AUD CAD NZD SGD HKD TWD MXN ARS CLP COP' }, '¥': { name: 'yen or yuan (¥)', of: 'JPY CNY' }, kr: { name: 'kronor (kr)', of: 'SEK NOK DKK' } };
export const sameCurrency = (a?: string, b?: string): boolean => !a || !b || a === b || Boolean(SHARED[a]?.of.split(' ').includes(b)) || Boolean(SHARED[b]?.of.split(' ').includes(a));
export const currencyName = (c: string): string => SHARED[c]?.name ?? c;
export const show = (m: Money, currency?: string): string => (!currency ? plain(m) : currency === '$' || currency === '¥' ? `${m < 0n ? '-' : ''}${currency}${plain(abs(m))}` : `${plain(m)} ${currency}`);

const CUR = `(?:${Object.keys(SYMBOLS).sort((a, b) => b.length - a.length).map((s) => (/^[a-zR]+\.?$/i.test(s) ? `(?<![A-Za-z])${s.replace('.', '\\.')}(?![A-Za-z])` : s.replace(/[$.]/g, '\\$&'))).join('|')}|(?<![A-Za-z])(?:${CODES.join('|')})(?![A-Za-z]))`;
/** Currencies written out, as in "4,250 dollars". */
const WORDS: Record<string, string> = { dollar: '$', 'us dollar': 'USD', euro: 'EUR', pound: 'GBP', naira: 'NGN', rupee: 'INR', yen: 'JPY', yuan: 'CNY' };
const WORD = '(?:(?:[Uu][Ss] )?[Dd]ollars?|[Ee]uros?|[Pp]ounds?(?! of)|[Nn]aira|[Rr]upees?|[Yy]en|[Yy]uan)(?![A-Za-z])';
/** Where 12.500 means twelve thousand five hundred. */
const POINT_THOUSANDS = new Set('EUR DKK NOK SEK kr BRL TRY IDR VND ARS CLP COP RON PLN HUF CZK RUB UAH'.split(' '));
const NUM = "\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+,\\d{1,2}(?!\\d)|\\d{1,3}(?:['’]\\d{3})+(?:\\.\\d+)?|\\d[\\d.,]*\\d|\\d";
// A minus sign touches its amount. With a space after it, or a word before it, a dash only separates.
const MINUS = '(?<![\\w)])[-−](?=\\S)';
const AMOUNT = new RegExp(`(\\(\\s*)?(${MINUS})?(${CUR})?\\s*(${MINUS})?(${NUM})(?:\\s?([kKmM])(?![A-Za-z]))?(?:\\s*(${CUR})(?!\\s?\\d)|\\s+(${WORD}))?(\\s*\\))?`, 'g');

/** True when the text writes cents after a comma, as most of Europe does, and undefined when it does not show. */
export const commaDecimals = (text: string): boolean | undefined => (/\d\.\d{2}(?![\d.])/.test(text) ? false : /\d,\d{2}(?![\d,])/.test(text) || undefined);

/** Reads 1,234.56, 1.234,56, 1 234,56 and 1,23,456. */
export function readNumber(raw: string, european?: boolean, currency?: string): Money | null {
  let s = raw.replace(/[\s\u00a0\u202f'’]/g, '');
  const [comma, dot] = [s.lastIndexOf(','), s.lastIndexOf('.')];
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (comma >= 0) s = /,\d{3}$/.test(s) ? s.replace(/,/g, '') : s.indexOf(',') === comma ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (dot >= 0 && (s.indexOf('.') !== dot || ((european ?? POINT_THOUSANDS.has(currency ?? '')) && /^[1-9]\d{0,2}\.\d{3}$/.test(s)))) s = s.replace(/\./g, '');
  const m = /^([-−])?(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m || m[2].length > 18) return null;
  const v = BigInt(m[2]) * ONE + BigInt((m[3] ?? '').slice(0, 6).padEnd(6, '0'));
  return m[1] ? -v : v;
}

export type Found = { value: Money; currency?: string; /** Written like money: with a currency, or with cents. */ sure: boolean; at: number; end: number };
/** Every number in the text that could be an amount, in order. */
export function amounts(text: string, european = commaDecimals(text)): Found[] {
  const out: Found[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const [all, open, minus, before, minus2, num, scale, after, word, close] = m;
    const written = before ?? after, currency = written ? SYMBOLS[written] ?? written : word && WORDS[word.toLowerCase().replace(/s$/, '')];
    const digits = readNumber(num.replace(/[.,]$/, ''), european, currency);
    if (digits === null) continue;
    const sign = minus || minus2 || (open && close) ? -1n : 1n;
    const lead = all.length - all.trimStart().length;
    out.push({ value: digits * sign * (scale ? (/k/i.test(scale) ? 1000n : 1_000_000n) : 1n), ...(currency ? { currency } : {}), sure: Boolean(currency) || /[.,]\d{2}$/.test(num), at: m.index + lead, end: m.index + all.trimEnd().length });
  }
  return out;
}

/** An amount from a JSON value: a number, "$1,200.00", or { amount, currency }. */
export function readAmount(v: unknown, european?: boolean): { value: Money; currency?: string } | null {
  if (v && typeof v === 'object') { const o = v as Record<string, unknown>; const r = readAmount(o.amount ?? o.value ?? o.total, european); return r && { ...r, currency: r.currency ?? (typeof o.currency === 'string' ? o.currency.toUpperCase() : undefined) }; }
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < 1e15 ? { value: BigInt(Math.round(v * 1e6)) } : null;
  if (typeof v !== 'string' || !v.trim()) return null;
  // Accounting tables write a negative as "- 50.00".
  const all = amounts(v.replace(/^\s*([-−])\s+/, '$1'), european ?? commaDecimals(v));
  return all.length === 1 ? { value: all[0].value, currency: all[0].currency } : null;
}
