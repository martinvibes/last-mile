import { amounts, commaDecimals, plain, readAmount, sameCents, sum, times, type Money } from './money.ts';

/** Reads invoices, orders and ledgers written as plain text, JSON or a table. */
export type Line = { name: string; qty?: Money; price?: Money; amount?: Money };
export type Entry = { refs: string[]; /** The reference as written. */ ref?: string; value: Money; side?: 'debit' | 'credit'; kind: 'posting' | 'payment' | 'credit' | 'balance'; currency?: string; text: string; /** The invoices that share this one amount. */ shared?: string[] };
export type Extra = { name: string; amount: Money; /** Written before the subtotal. */ early: boolean };
export type Doc = { refs: string[]; ref?: string; currency?: string; total?: Money; due?: Money; subtotal?: Money; tax?: Money; paid?: Money; lines: Line[]; /** Shipping, discounts and other charges beside the lines. */ extras: Extra[]; entries: Entry[]; /** Some amounts had no clear role, so their sum proves nothing. */ loose?: boolean };

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const NOT_MONEY = new RegExp([
  '\\b\\d{4}-\\d{2}-\\d{2}(?:[T ]\\d{2}:\\d{2}(?::\\d{2})?(?:\\.\\d+)?Z?)?\\b', '\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b', `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?\\b`, `\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`, `\\b${MONTH}\\s+\\d{4}\\b`,
  '\\b(?:q[1-4]|h[12])(?:[\\s-]*(?:20)?\\d{2})?\\b', '\\b(?:20\\d{2})-q[1-4]\\b', '\\bfy\\s?\\d{2,4}\\b', '\\d+(?:[.,]\\d+)?\\s*%', '\\bnet\\s+\\d+\\b(?![.,]\\d)', '\\b\\d+\\s+days?\\b(?!\\s+(?:of|@|at|x|×))', '\\b(?:entry|line|item|row)\\s*#?\\d+\\s*(?=[:)]|\\.\\s)',
].join('|'), 'gi');
const REF_WORD = '(?:invoice|inv|bill|rechnung|facture|factura|fattura|ref|reference|purchase order|order|po|p\\.o\\.|receipt|grn|credit note)';
const REF = new RegExp(`(?<![\\w.,-])(?:([a-z]{1,10}[-_/]?\\d[\\w/-]*|(?:19|20)\\d{2}[-/]\\d{3,6}(?![\\w-]))|${REF_WORD}\\s*(?:no\\.?|number|nr\\.?|num)?\\s*[:#.]*\\s*(\\d[\\w/-]*)(?![.,]?\\d)|#\\s*(\\d[\\w/-]*)(?![.,]\\d)|(?<=^\\s*)(\\d+)(?=\\s*:))`, 'gi');
const CURRENCY_NUMBER = /^(?:usd|eur|gbp|jpy|cny|aud|cad|nzd|inr|ngn|chf|rs|us|x)\d/i;

/** INV-8841, inv 8841 and #8841 are one reference. */
export const refKey = (s: string): string => { const k = s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(?:INVOICE|INV|BILL|RECHNUNG|FACTURE|FACTURA|REF|NO)(?=\d)/, ''); return /^\d+$/.test(k) ? k.replace(/^0+(?=\d)/, '') : k; };
const kindOf = (t: string): Entry['kind'] => (/credit\s*(?:note|memo)|\bcn[-\s]?\d|\brefund|\breversal|\breversed|\breturned\b|write[-\s]?off/i.test(t) ? 'credit'
  : /\b(?:payments?|paid|deposit|remit\w*|settle\w*|wire[d]?|bank transfer)\b/i.test(t) ? 'payment' : /\b(?:balance|outstanding|unpaid|owing|open)\b/i.test(t) ? 'balance' : 'posting');
const sideOf = (t: string): Entry['side'] => { const m = [...t.matchAll(/\b(?:(dr|debit(?:ed)?)|(cr|credit(?:ed)?)(?!\s*(?:note|memo)))\b/gi)].at(-1); return m ? (m[1] ? 'debit' : 'credit') : undefined; };

type Label = 'subtotal' | 'tax' | 'paid' | 'due' | 'total' | 'discount' | 'extra';
const CHARGE = /\b(?:shipping|freight|handling|delivery|postage|carriage|courier|surcharge)\b/i;
function labelOf(t: string): Label | undefined {
  if (/\bsub-?\s?total|\bnet\b|\bbefore (?:tax|vat)|\bexcl/i.test(t)) return 'subtotal';
  if (/\b(?:vat|gst|hst|pst|tax(?:es)?|iva|tva|mwst|ust)\b/i.test(t) && !/\b(?:incl|inc|including|with|after)\b/i.test(t)) return 'tax';
  if (/\bdiscount|\brebate/i.test(t)) return 'discount';
  if (CHARGE.test(t) && !/\b(?:incl\w*|with|after|total)\b/i.test(t)) return 'extra';
  if (/\b(?:amount|balance|total)\s+(?:due|owing|outstanding|payable)|\bdue\b|\boutstanding\b|\bbalance\b/i.test(t)) return 'due';
  if (/\b(?:paid|deposit|prepaid|payments?)\b/i.test(t)) return 'paid';
  if (/\b(?:grand\s+)?total\b|\bamount\b|\bsumme?\b|\bgesamt|\bmontant\b|\bbetrag\b|\bimporte\b|\bgross\b|\binvoiced\b|\bbilled\b|\bvalue\b/i.test(t)) return 'total';
  return undefined;
}

const blank = (): Doc => ({ refs: [], lines: [], extras: [], entries: [] });
const clean = (s: string) => s.replace(/^[\s:,;.\-–|=]+|[\s:,;.\-–|=]+$/g, '').replace(/\s+/g, ' ');

function setLabel(d: Doc, label: Label, value: Money, context = '') {
  const name = CHARGE.exec(context)?.[0] ?? 'charge';
  if (label === 'discount') d.extras.push({ name: 'Discount', amount: value < 0n ? value : -value, early: d.subtotal === undefined });
  else if (label === 'extra') d.extras.push({ name: name[0].toUpperCase() + name.slice(1).toLowerCase(), amount: value, early: d.subtotal === undefined });
  else d[label] = label === 'tax' ? (d.tax ?? 0n) + value : value;
}

const QTY_FIRST = /^(\d[\d.,]*)\s*(?:[x×]\s+|(?:units?|pcs|pieces?|boxes|hours?|hrs?|days?)\s+(?:of\s+)?)?(.*?[a-z].*?)\s*(?:@|\bat\b|[x×])\s*$/i;
const QTY_LAST = /^(.*?[a-z].*?)[\s:–-]+(\d[\d.,]*)\s*(?:[a-z]+)?\s*(?:@|\bat\b|[x×])\s*$/i;

/** Words that say nothing about what an amount is. */
const FILLER = /\b(?:invoice|inv|bill|ledger|entry|entries|no|usd|eur|gbp|inr|aud|cad|jpy|ngn)\b/gi;
/** Numbers that follow these are account codes or line numbers. */
const CODE_BEFORE = /\b(?:accounts?|acct|a\/c|gl|codes?|page|line|entry|section|centre|center|id|no|to)\.?\s*[:#]?\s*$/i;

/** An amount given for comparison only: a limit, or a figure since corrected. */
const LIMIT_BEFORE = /\blimit\b\D*$/i, WAS_BEFORE = /\b(?:was|were|previously|formerly|originally|instead of|rather than|up from|down from)\W*$/i;
const hasMoney = (t: string) => amounts(t.replace(NOT_MONEY, ' ').replace(REF, (m, a) => (a && CURRENCY_NUMBER.test(a) ? m : ' '))).length > 0;
/** Invoices written the same way, such as INV-1 and INV-2, that one amount covers. */
const together = (as: string[]): string[] | undefined => { const own = [...new Set(as.filter((r) => !/^(?:po|cn|grn|so|je|txn)/i.test(r)))]; return own.length > 1 && new Set(own.map((r) => r.replace(/\d.*$/, '').toUpperCase())).size === 1 ? own : undefined; };

/** A whole question such as "reconcile invoice … against ledger entry …" may be sent for either side. */
function ownSide(text: string, role: 'invoice' | 'ledger'): string {
  const m = (role === 'invoice' ? /\b(?:against|with|to|versus|vs\.?|and)\s+(?:(?:the|an?|our|my)\s+)?(?:\w+\s+)?(?=ledger\b)/i : /\b(?:against|with|versus|vs\.?)\s+(?:(?:the|an?|our|my)\s+)?(?:\w+\s+)?(?=ledger\b)/i).exec(text);
  if (!m) return text;
  const [head, tail] = [text.slice(0, m.index), text.slice(m.index + m[0].length)];
  return !hasMoney(head) || !hasMoney(tail) ? text : role === 'invoice' ? head : /\b(?:invoice|inv|bill)\b/i.test(head) ? tail : text;
}

/** "3 x 19.99 + shipping 5.00 = 64.97" states its parts and then their total. */
function spellOut(clause: string): string {
  const named = clause.replace(/(^|[+:=]\s*|\d\s+)(\d+)\s*[x×*]\s*(?=[$£€₹¥₦]?\d)/gi, '$1$2 items x ');
  const [parts, result, more] = named.split(/\s*=\s*/);
  return result === undefined || more !== undefined || !/\d\)?\s*(?:[a-z]{3}\s*)?\+\s/i.test(parts) || !/^\D{0,4}\d/.test(result) ? named : `${parts.replace(/\s+\+\s+/g, ', ')}, total ${result}`;
}
const CENT = 10_000n, TAX_ON_TOP = /(?:\+|\bplus\b)\s*(\d+(?:[.,]\d+)?)\s*%\s*(?:sales\s+)?(?:vat|gst|hst|pst|tax|iva|tva|mwst|ust)\b/gi;

function readText(whole: string, known: string[], role: 'invoice' | 'ledger'): Doc {
  // "5 chairs, $250.00 each" is one line, not two.
  const text = ownSide(whole, role).replace(/(\b\d[\d,]*\s+[a-z][a-z ]*?),\s+(?=[^\s\w]{0,3}\s?\d[\d.,]*\s*(?:each|ea|apiece|per)\b)/gi, '$1 @ ');
  const d = blank(), european = commaDecimals(text), spare: Entry[] = [];
  let last: string[] = [];
  const loose: { name: string; value: Money }[] = [];
  for (const written of text.split(/\n|;|(?<=[\w)]{2})(?<!\b(?:incl|excl|inc|no|nr|vs|ltd|co|approx))\.\s+(?=[A-Z])/i)) {
    const clause = spellOut(written);
    // A whole question pasted into one field names the other side too.
    if (role === 'invoice' ? /^\W*(?:the\s+)?(?:\w+\s+)?ledger\b/i.test(clause) && d.entries.length : /^\W*(?:the\s+)?invoice\s+(?:total|amount|says|shows|is)\b/i.test(clause) && /\bledger\b/i.test(text)) continue;
    const pieces = clause.split(/,\s+|\s+\|\s+|\s+and\s+(?=[$£€₹¥₦]|\d)/).map((piece) => {
      const refs: { key: string; at: number; as: string }[] = [];
      let body = piece.replace(NOT_MONEY, (m) => ' '.repeat(m.length)).replace(REF, (m, a, b, c, e, at) => {
        const ref = a ?? b ?? c ?? e;
        if (a && CURRENCY_NUMBER.test(a)) return m;
        refs.push({ key: refKey(ref), at, as: ref });
        if (!d.ref && !/^(?:po|p\.o|cn|grn|so|purchase|order|receipt|credit)/i.test(m)) d.ref = a ?? (/^#/.test(m) ? m : ref);
        return ' '.repeat(m.length);
      });
      for (const k of known) body = body.replace(new RegExp(`(?<![\\w.,$£€₹¥₦])0*${k}(?![\\w]|[.,]\\d)`, 'gi'), (m, at) => { refs.push({ key: k, at, as: m }); return ' '.repeat(m.length); });
      return { piece, body, refs };
    });
    const inClause = [...new Set(pieces.flatMap((p) => p.refs.map((r) => r.key)))], already = d.entries.length;
    for (const { piece, body, refs } of pieces) {
      d.refs.push(...refs.map((r) => r.key));
      if (refs.length) last = refs.map((r) => r.key); else if (inClause.length === 1) last = inClause;
      const all = amounts(body, european).filter((a, i, xs) => { const lead = body.slice(xs[i - 1]?.end ?? 0, a.at); return !LIMIT_BEFORE.test(lead) && !(i > 0 && WAS_BEFORE.test(lead)); }), sure = all.some((a) => a.sure);
      // "1,000.00 net + 200.00 VAT": when nothing stands before the first amount, and words follow the last one, the words after each describe it.
      const says = (t: string) => /[a-z]/i.test(t.replace(FILLER, ''));
      const after1 = all.length > 0 && !says(body.slice(0, all[0].at)) && says(body.slice(all[0].end, all[1]?.at ?? body.length)) && says(body.slice(all.at(-1)!.end));
      let from = 0;
      all.forEach((a, i) => {
        const before = body.slice(from, a.at), follows = body.slice(a.end, all[i + 1]?.at ?? body.length).replace(/[(+=].*$/s, '');
        // In "$300.00 balance $400.00" the word belongs to the amount after it.
        const after = after1 || i === all.length - 1 || /^\s*(?:dr|cr|debit|credit)\b/i.test(follows) ? follows : '';
        const context = after1 ? after : says(before) ? before : `${before} ${after}`;
        const label = labelOf(context);
        // "including VAT of $200" is already inside another amount.
        const inside = !after1 && says(before) && /\b(?:incl\w*|inc|of which)\b.*\b(?:vat|gst|tax|iva|tva|mwst|shipping|freight|delivery|handling|postage)\b/i.test(before) && !/\btotal|\bamount/i.test(before) && loose.length + Number(d.total !== undefined) > 0;
        if (!sure && all.length === 1 && /\bentry\s*:\s*$/i.test(before)) spare.push({ refs: last, value: a.value, kind: 'posting', text: clean(piece) });
        if (inside || (sure ? !a.sure : all.length > 1 && !label || CODE_BEFORE.test(before) || /^\s*[a-z]/i.test(after) && !label && !/^\s*(?:for|on|to|in|dr|cr|posted|debit|credit|net|gross)\b/i.test(after))) return;
        const head = clean(before), item = QTY_FIRST.exec(head) ?? undefined, tail = item ? undefined : QTY_LAST.exec(head) ?? undefined;
        const previous = d.lines.at(-1);
        from = a.end;
        d.currency ??= a.currency;
        if (item || tail) {
          const qty = readAmount(item ? item[1] : tail![2], european);
          d.lines.push({ name: clean(item ? item[2] : tail![1]), ...(qty ? { qty: qty.value } : {}), price: a.value });
        } else if (previous?.price !== undefined && previous.amount === undefined && i > 0 && /^\s*(?:each|ea\.?|per \w+|\/\s*\w+)?\s*(?:=|:|for|\()?\s*$/i.test(before)) previous.amount = a.value;
        else if (label) setLabel(d, label, a.value, context);
        else loose.push({ name: clean(context.replace(/[()]/g, ' ')), value: a.value });
        const near = refs.filter((r) => r.at < a.at).map((r) => r.key), next = refs.filter((r) => r.at >= a.at).map((r) => r.key);
        const own = refs.length <= 1 || !near.length ? (refs.length ? refs.map((r) => r.key) : last) : [...near, ...(i === all.length - 1 ? next : [])];
        const said = `${before} ${/^\s*(?:dr|cr|debit|credit)\b/i.test(after) || !/[a-z]/i.test(before) ? after : ''}`;
        const as = (near.length ? refs.filter((r) => r.at < a.at).at(-1) : refs[0])?.as;
        d.entries.push({ refs: own, ...(as ? { ref: as } : {}), value: a.value, side: sideOf(said), kind: /total/i.test(before) && !/\bpaid|payment/i.test(before) ? 'balance' : kindOf(`${said} ${refs.map((r) => (r.key.startsWith('CN') ? 'credit note' : '')).join(' ')}`), currency: a.currency, text: clean(piece) });
      });
    }
    const joint = d.entries.length === already + 1 ? together(pieces.flatMap((p) => p.refs.map((r) => r.as))) : undefined;
    if (joint) Object.assign(d.entries[already], { shared: joint, refs: joint.map(refKey) });
  }
  // "Entry: 950" is a line number beside other amounts, and the amount itself when it stands alone.
  if (!d.entries.length && spare.length === 1) { d.entries.push(spare[0]); d.total = spare[0].value; }
  const stated = d.total !== undefined;
  if (loose.length === 1 && d.total === undefined && !d.lines.length && d.subtotal === undefined) d[d.tax === undefined && !d.extras.length ? 'total' : 'subtotal'] = loose[0].value;
  else if (loose.length) d.loose = true, d.lines.push(...loose.map((l) => ({ name: l.name, amount: l.value })));
  // "100 EUR + 19% VAT" gives the tax only as a rate.
  const rates = [...text.matchAll(TAX_ON_TOP)], net = amountOf(d)?.value;
  if (rates.length === 1 && d.tax === undefined && d.due === undefined && !stated && net !== undefined) {
    d.tax = (times(net, readAmount(rates[0][1])!.value) / 100n + CENT / 2n) / CENT * CENT;
    if (d.total !== undefined) { d.subtotal = d.total; delete d.total; }
    d.entries.push({ refs: last, value: d.tax, kind: 'posting', currency: d.currency, text: clean(rates[0][0]) });
  }
  // In "10 at 12.50, VAT 20% = 150.00" the last figure is the total: no tax is larger than what it is charged on.
  if (!stated && d.tax !== undefined && net !== undefined && d.tax > net - d.tax && net > d.tax) { d.total = d.tax; delete d.tax; }
  return d;
}

const key = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '');
const KEYS = {
  total: 'total grandtotal totalamount invoicetotal invoiceamount amount gross grossamount totalgross value totalinclvat totalincludingtax amounttotal ordertotal pototal',
  due: 'amountdue balancedue due outstanding totaldue balance', subtotal: 'subtotal net netamount nettotal totalnet totalexclvat', tax: 'tax vat gst salestax taxamount totaltax vatamount taxtotal',
  paid: 'paid amountpaid deposit prepaid', discount: 'discount discountamount', extra: 'shipping freight handling delivery postage surcharge shippingcost shippingamount shippingfee deliveryfee',
  lines: 'lines items lineitems invoices bills invoicelines products services orderlines receivedlines rows', entries: 'entries transactions postings journal ledger records lines items rows',
  ref: 'invoicenumber invoiceno invoiceid invoice invoiceref number no ref reference doc docno document documentnumber bill billnumber', po: 'po ponumber pono purchaseorder purchaseordernumber order ordernumber', id: 'id',
  currency: 'currency currencycode ccy', name: 'description item name product sku service title desc code itemname itemdescription material', qty: 'qty quantity units hours count qtyreceived quantityreceived received qtyordered ordered qtyinvoiced',
  price: 'unitprice price rate unitcost cost unit', amount: 'amount total linetotal extended extendedamount subtotal value lineamount netamount', debit: 'debit dr debitamount', credit: 'credit cr creditamount', words: 'type description memo account narration details note kind status category',
};
const names = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, v.split(' ')])) as Record<keyof typeof KEYS, string[]>;
type Row = Map<string, unknown>;
/** "amount_usd" is an amount and a currency. */
const WITH_CURRENCY = /^(.+)(usd|eur|gbp|ngn|inr|cad|aud|jpy|chf)$/, KNOWN = new Set(Object.values(names).flat());
const row = (o: object): Row => {
  const r: Row = new Map(Object.entries(o).map(([k, v]) => [key(k), v]));
  for (const [k, v] of [...r]) { const m = KNOWN.has(k) ? null : WITH_CURRENCY.exec(k); if (m && KNOWN.has(m[1]) && !r.has(m[1])) { r.set(m[1], v); if (!r.has('currency')) r.set('currency', m[2].toUpperCase()); } }
  return r;
};
const pick = (r: Row, k: keyof typeof KEYS): unknown => { for (const n of names[k]) { const v = r.get(n); if (v !== undefined && v !== null && v !== '') return v; } return undefined; };
const isRow = (v: unknown): v is object => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

function readJson(v: unknown, known: string[]): Doc {
  const d = blank();
  const european = commaDecimals(JSON.stringify(v));
  const money = (x: unknown) => { const a = readAmount(x, european); if (a?.currency) d.currency ??= a.currency; return a?.value; };
  let top = Array.isArray(v) ? new Map<string, unknown>([['lines', v]]) : row(v as object);
  // { "invoice": { … } } is the invoice itself.
  if (top.size <= 2) for (const inner of top.values()) if (isRow(inner) && top.size === 1) top = row(inner);
  const cur = pick(top, 'currency');
  if (typeof cur === 'string') d.currency = cur.trim().toUpperCase();
  // { "INV-1": 1000, "INV-2": 500 }
  if (isRow(v) && Object.keys(v).every((k) => /\d/.test(k))) { for (const [k, x] of Object.entries(v)) { const m = money(x); if (m !== undefined) d.entries.push({ refs: [refKey(k)], ref: k, value: m, kind: 'posting', currency: d.currency, text: k }); } return d; }
  const own = text(pick(top, 'ref')) || text(pick(top, 'id'));
  if (own) { d.ref = own; d.refs.push(refKey(own)); }
  if (text(pick(top, 'po'))) d.refs.push(refKey(text(pick(top, 'po'))));
  for (const k of ['total', 'due', 'subtotal', 'tax', 'paid'] as const) { const x = money(pick(top, k)); if (x !== undefined) d[k] = x; }
  const off = money(pick(top, 'discount'));
  const rows = [pick(top, 'lines'), pick(top, 'entries')].find(Array.isArray) as unknown[] | undefined;
  for (const o of rows ?? []) {
    if (!isRow(o)) { const x = money(o); if (x !== undefined) { d.lines.push({ name: '', amount: x }); d.entries.push({ refs: own ? [refKey(own)] : [], value: x, kind: 'posting', text: text(o) }); } continue; }
    const r = row(o), name = text(pick(r, 'name')), said = names.words.map((n) => text(r.get(n))).join(' ');
    const line: Line = { name, qty: money(pick(r, 'qty')), price: money(pick(r, 'price')), amount: money(pick(r, 'amount')) };
    const label = /^(?:grand )?(?:sub-?\s?)?total\b|^(?:vat|gst|tax|sales tax)\b/i.test(name) && line.amount !== undefined ? labelOf(name) : undefined;
    if (label && !names.debit.some((n) => r.has(n))) { setLabel(d, label, line.amount!); continue; }
    const beside = /^(?:shipping|freight|handling|delivery|postage|surcharge|discount|rebate)\b/i.test(name) && line.amount !== undefined && line.price === undefined ? labelOf(name) : undefined;
    if (beside === 'extra' || beside === 'discount') d.extras.push({ name, amount: beside === 'discount' && line.amount! > 0n ? -line.amount! : line.amount!, early: true });
    else if (line.qty !== undefined || line.price !== undefined || line.amount !== undefined) d.lines.push(line);
    const refs = [text(pick(r, 'ref')), text(pick(r, 'po')), ...(known.includes(refKey(text(pick(r, 'id')))) ? [text(pick(r, 'id'))] : []), ...[...said.matchAll(REF)].map((m) => m[1] ?? m[2] ?? m[3] ?? '')].filter(Boolean).map(refKey);
    const joint = text(pick(r, 'ref')) ? undefined : together([...said.matchAll(REF)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').filter(Boolean));
    // A balance column beside an amount column is a running balance.
    const running = [...names.amount, ...names.debit, ...names.credit].some((n) => r.has(n));
    const c = typeof pick(r, 'currency') === 'string' ? String(pick(r, 'currency')).toUpperCase() : undefined;
    for (const side of ['debit', 'credit', 'amount'] as const) {
      const raw = readAmount(pick(r, side) ?? (side === 'amount' && !running ? pick(r, 'due') : undefined), european);
      if (!raw || raw.value === 0n && side !== 'amount' || (side === 'amount' && (pick(r, 'debit') || pick(r, 'credit')))) continue;
      const as = text(pick(r, 'ref')) || (refs.length ? text(pick(r, 'id')) : '') || own;
      d.entries.push({ refs: [...new Set(refs.length ? refs : own ? [refKey(own)] : [])], ...(as ? { ref: as } : {}), value: raw.value, ...(side === 'amount' ? { side: sideOf(text(r.get('type')) || text(r.get('side'))) } : { side }), kind: side === 'amount' && !running ? 'balance' : kindOf(said), ...(joint ? { shared: joint } : {}), currency: raw.currency ?? c ?? d.currency, text: [refs[0], said || name].filter(Boolean).join(' ') });
      d.currency ??= raw.currency ?? c;
    }
  }
  for (const n of names.extra) { const x = money(top.get(n)); if (x) d.extras.push({ name: n[0].toUpperCase() + n.slice(1), amount: x, early: false }); }
  if (off) d.extras.push({ name: 'Discount', amount: off < 0n ? off : -off, early: false });
  if (!rows) for (const side of ['debit', 'credit', 'total', 'due'] as const) {
    const x = side === 'total' || side === 'due' ? d[side] : money(pick(top, side));
    if (x) { d.entries.push({ refs: [...new Set(d.refs)], value: x, ...(side === 'debit' || side === 'credit' ? { side } : {}), kind: side === 'due' ? 'balance' : kindOf(names.words.map((n) => text(top.get(n))).join(' ')), currency: d.currency, text: own }); break; }
  }
  return d;
}

/** A table with a header row, split by commas, tabs, semicolons or pipes. */
export function readTable(t: string): object[] | null {
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[|\s:+-]+$/.test(l));
  if (lines.length < 2) return null;
  for (const by of ['\t', '|', ',', ';']) {
    const cells = (l: string) => [...(by === '|' ? l.replace(/^\||\|$/g, '') : l).matchAll(new RegExp(`(?:^|\\${by === '\t' ? 't' : by})\\s*(?:"((?:[^"]|"")*)"|([^\\${by === '\t' ? 't' : by}]*))`, 'g'))].map((m) => (m[1]?.replace(/""/g, '"') ?? m[2] ?? '').trim());
    const head = cells(lines[0]);
    const all = Object.values(names).flat();
    if (head.length < 2 || head.some((h) => /\d/.test(h)) || head.filter((h) => all.includes(key(h)) || key(h) === 'date').length < 2) continue;
    return lines.slice(1).map((l) => { const c = cells(l); return Object.fromEntries(head.map((h, i) => [h, c[i] ?? ''])); });
  }
  return null;
}

export function readDoc(raw: string, role: 'invoice' | 'ledger' = 'invoice', known: string[] = []): Doc {
  const t = raw.trim();
  if (/^[[{]/.test(t)) { try { const v = JSON.parse(t); if (v && typeof v === 'object') return readJson(v, known); } catch { /* not JSON, so it is read as text */ } }
  const table = readTable(t);
  return table ? readJson(table, known) : readText(t, known, role);
}

export const lineAmount = (l: Line): Money | undefined => l.amount ?? (l.qty !== undefined && l.price !== undefined ? times(l.qty, l.price) : undefined);
const addUp = (xs: Extra[]): Money => sum(xs.map((x) => x.amount));
/** What the lines come to, when every line has an amount and each amount is known to be a line. */
function linesTotal(d: Doc): Money | undefined {
  const parts = d.lines.map(lineAmount);
  return !d.loose && parts.length && parts.every((p) => p !== undefined) ? sum(parts as Money[]) : undefined;
}
/** Which charges the subtotal already holds, and which come after it. Documents do either, so each way that fits is tried. */
function splits(d: Doc): { held: Money; later: Money }[] {
  const all = addUp(d.extras), early = addUp(d.extras.filter((x) => x.early));
  return [{ held: early, later: all - early }, { held: 0n, later: all }, ...(linesTotal(d) !== undefined ? [{ held: all, later: 0n }] : [])];
}
const linesFit = (d: Doc, held: Money): boolean => { const whole = linesTotal(d); return whole === undefined || d.subtotal === undefined || sameCents(whole + held, d.subtotal); };

/** The figure a document asks for: its stated total, or what its parts add up to. */
export function amountOf(d: Doc): { value: Money; how: 'stated' | 'added' } | undefined {
  if (d.total !== undefined) return { value: d.total, how: 'stated' };
  const parts = d.lines.map(lineAmount).filter((x): x is Money => x !== undefined), tax = d.tax ?? 0n;
  if (d.subtotal !== undefined) { const ways = splits(d), { later } = ways.find((w) => linesFit(d, w.held)) ?? ways[0]; return { value: d.subtotal + later + tax, how: d.tax === undefined && !d.extras.length ? 'stated' : 'added' }; }
  if (parts.length) return { value: sum(parts) + addUp(d.extras) + tax, how: 'added' };
  if (d.due !== undefined) return { value: d.due + (d.paid ?? 0n), how: 'stated' };
  return d.extras.length ? { value: addUp(d.extras) + tax, how: 'added' } : undefined;
}

/** What is wrong inside a document itself. */
export function ownArithmetic(d: Doc): string[] {
  const out = d.lines.filter((l) => l.qty !== undefined && l.price !== undefined && l.amount !== undefined && !sameCents(times(l.qty, l.price), l.amount))
    .map((l) => `${l.name || 'a line'}: ${plain(l.qty!).replace(/\.00$/, '')} × ${plain(l.price!)} is ${plain(times(l.qty!, l.price!))}, not ${plain(l.amount!)}`);
  const whole = linesTotal(d), beside = d.extras.length ? `, ${[...new Set(d.extras.map((x) => x.name.toLowerCase()))].join(', ')}` : '';
  if (d.subtotal === undefined) {
    const all = whole === undefined ? undefined : whole + addUp(d.extras) + (d.tax ?? 0n);
    if (d.total !== undefined && all !== undefined && !sameCents(all, d.total)) out.push(`the lines${beside}${d.tax ? ' and tax' : ''} add up to ${plain(all)}, not the stated total of ${plain(d.total)}`);
    return out;
  }
  const ways = splits(d), subtotal = d.subtotal, tax = d.tax;
  const totalFits = (later: Money) => d.total === undefined || tax === undefined || sameCents(subtotal + later + tax, d.total);
  if (ways.some((w) => linesFit(d, w.held) && totalFits(w.later))) return out;
  const way = ways.find((w) => linesFit(d, w.held)) ?? ways.find((w) => totalFits(w.later)) ?? ways[0];
  if (!totalFits(way.later)) out.push(`the subtotal${beside} and tax add up to ${plain(subtotal + way.later + tax!)}, not the stated total of ${plain(d.total!)}`);
  if (!linesFit(d, way.held)) out.push(`the lines add up to ${plain(whole! + way.held)}, not the stated subtotal of ${plain(subtotal)}`);
  return out;
}
