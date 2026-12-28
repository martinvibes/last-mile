import { amounts, commaDecimals, plain, readAmount, sameCents, sum, times, type Money } from './money.ts';

/** Reads invoices, orders and ledgers written as plain text, JSON or a table. */
export type Line = { name: string; qty?: Money; price?: Money; amount?: Money };
export type Entry = { refs: string[]; /** The reference as written. */ ref?: string; value: Money; side?: 'debit' | 'credit'; kind: 'posting' | 'payment' | 'credit' | 'balance'; currency?: string; text: string };
export type Doc = { refs: string[]; ref?: string; currency?: string; total?: Money; due?: Money; subtotal?: Money; tax?: Money; paid?: Money; lines: Line[]; entries: Entry[]; /** Some amounts had no clear role, so their sum proves nothing. */ loose?: boolean };

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const NOT_MONEY = new RegExp([
  '\\b\\d{4}-\\d{2}-\\d{2}(?:[T ]\\d{2}:\\d{2}(?::\\d{2})?(?:\\.\\d+)?Z?)?\\b', '\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b', `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?\\b`, `\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`, `\\b${MONTH}\\s+\\d{4}\\b`,
  '\\b(?:q[1-4]|h[12])(?:[\\s-]*(?:20)?\\d{2})?\\b', '\\b(?:20\\d{2})-q[1-4]\\b', '\\bfy\\s?\\d{2,4}\\b', '\\d+(?:[.,]\\d+)?\\s*%', '\\bnet\\s+\\d+\\b(?![.,]\\d)', '\\b\\d+\\s+days?\\b(?!\\s+(?:of|@|at|x|×))',
].join('|'), 'gi');
const REF_WORD = '(?:invoice|inv|bill|rechnung|facture|factura|fattura|ref|reference|purchase order|order|po|p\\.o\\.|receipt|grn|credit note)';
const REF = new RegExp(`(?<![\\w.,-])(?:([a-z]{1,10}[-_/]?\\d[\\w/-]*)|${REF_WORD}\\s*(?:no\\.?|number|nr\\.?|num)?\\s*[:#.]*\\s*(\\d[\\w/-]*)(?![.,]?\\d)|#\\s*(\\d[\\w/-]*)(?![.,]\\d)|(?<=^\\s*)(\\d+)(?=\\s*:))`, 'gi');
const CURRENCY_NUMBER = /^(?:usd|eur|gbp|jpy|cny|aud|cad|nzd|inr|ngn|chf|rs|us|x)\d/i;

/** INV-8841, inv 8841 and #8841 are one reference. */
export const refKey = (s: string): string => { const k = s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(?:INVOICE|INV|BILL|RECHNUNG|FACTURE|FACTURA|REF|NO)(?=\d)/, ''); return /^\d+$/.test(k) ? k.replace(/^0+(?=\d)/, '') : k; };
const kindOf = (t: string): Entry['kind'] => (/credit\s*(?:note|memo)|\bcn[-\s]?\d|\brefund|\breversal|\breversed|\breturned\b|write[-\s]?off/i.test(t) ? 'credit'
  : /\b(?:payments?|paid|deposit|remit\w*|settle\w*|wire[d]?|bank transfer)\b/i.test(t) ? 'payment' : /\b(?:balance|outstanding|unpaid|owing|open)\b/i.test(t) ? 'balance' : 'posting');
const sideOf = (t: string): Entry['side'] => { const m = [...t.matchAll(/\b(?:(dr|debit(?:ed)?)|(cr|credit(?:ed)?)(?!\s*(?:note|memo)))\b/gi)].at(-1); return m ? (m[1] ? 'debit' : 'credit') : undefined; };

type Label = 'subtotal' | 'tax' | 'paid' | 'due' | 'total' | 'discount';
function labelOf(t: string): Label | undefined {
  if (/\bsub-?\s?total|\bnet\b|\bbefore (?:tax|vat)|\bexcl/i.test(t)) return 'subtotal';
  if (/\b(?:vat|gst|hst|pst|tax(?:es)?|iva|tva|mwst|ust)\b/i.test(t) && !/\b(?:incl|inc|including|with|after)\b/i.test(t)) return 'tax';
  if (/\bdiscount|\brebate/i.test(t)) return 'discount';
  if (/\b(?:amount|balance|total)\s+(?:due|owing|outstanding|payable)|\bdue\b|\boutstanding\b|\bbalance\b/i.test(t)) return 'due';
  if (/\b(?:paid|deposit|prepaid|payments?)\b/i.test(t)) return 'paid';
  if (/\b(?:grand\s+)?total\b|\bamount\b|\bsumme?\b|\bgesamt|\bmontant\b|\bbetrag\b|\bimporte\b|\bgross\b|\binvoiced\b|\bbilled\b|\bvalue\b/i.test(t)) return 'total';
  return undefined;
}

const blank = (): Doc => ({ refs: [], lines: [], entries: [] });
const clean = (s: string) => s.replace(/^[\s:,;.\-–|=]+|[\s:,;.\-–|=]+$/g, '').replace(/\s+/g, ' ');

function setLabel(d: Doc, label: Label, value: Money) {
  if (label === 'discount') d.lines.push({ name: 'Discount', amount: value < 0n ? value : -value });
  else d[label] = label === 'tax' ? (d.tax ?? 0n) + value : value;
}

const QTY_FIRST = /^(\d[\d.,]*)\s*(?:[x×]\s+|(?:units?|pcs|pieces?|boxes|hours?|hrs?|days?)\s+(?:of\s+)?)?(.*?[a-z].*?)\s*(?:@|\bat\b|[x×])\s*$/i;
const QTY_LAST = /^(.*?[a-z].*?)[\s:–-]+(\d[\d.,]*)\s*(?:[a-z]+)?\s*(?:@|\bat\b|[x×])\s*$/i;

/** Words that say nothing about what an amount is. */
const FILLER = /\b(?:invoice|inv|bill|ledger|entry|entries|no|usd|eur|gbp|inr|aud|cad|jpy|ngn)\b/gi;
/** Numbers that follow these are account codes or line numbers. */
const CODE_BEFORE = /\b(?:accounts?|acct|a\/c|gl|codes?|page|line|entry|section|centre|center|id|no|to)\.?\s*[:#]?\s*$/i;

function readText(text: string, known: string[], role: 'invoice' | 'ledger'): Doc {
  const d = blank(), european = commaDecimals(text);
  let last: string[] = [];
  const loose: { name: string; value: Money }[] = [];
  for (const clause of text.split(/\n|;|(?<=[\w)]{2})(?<!\b(?:incl|excl|inc|no|nr|vs|ltd|co|approx))\.\s+(?=[A-Z])/i)) {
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
    const inClause = [...new Set(pieces.flatMap((p) => p.refs.map((r) => r.key)))];
    for (const { piece, body, refs } of pieces) {
      d.refs.push(...refs.map((r) => r.key));
      if (refs.length) last = refs.map((r) => r.key); else if (inClause.length === 1) last = inClause;
      const all = amounts(body, european), sure = all.some((a) => a.sure);
      // "1,000.00 net + 200.00 VAT": when nothing stands before the first amount, and words follow the last one, the words after each describe it.
      const says = (t: string) => /[a-z]/i.test(t.replace(FILLER, ''));
      const after1 = all.length > 0 && !says(body.slice(0, all[0].at)) && says(body.slice(all[0].end, all[1]?.at ?? body.length)) && says(body.slice(all.at(-1)!.end));
      let from = 0;
      all.forEach((a, i) => {
        const before = body.slice(from, a.at), after = body.slice(a.end, all[i + 1]?.at ?? body.length).replace(/[(+=].*$/s, '');
        const context = after1 ? after : says(before) ? before : `${before} ${after}`;
        const label = labelOf(context);
        // "including VAT of $200" is already inside another amount.
        const inside = !after1 && says(before) && /\b(?:incl\w*|inc|of which)\b.*\b(?:vat|gst|tax|iva|tva|mwst)\b/i.test(before) && !/\btotal|\bamount/i.test(before) && loose.length + Number(d.total !== undefined) > 0;
        if (inside || (sure ? !a.sure : all.length > 1 && !label || CODE_BEFORE.test(before) || /^\s*[a-z]/i.test(after) && !label && !/^\s*(?:for|on|to|in|dr|cr|posted|debit|credit|net|gross)\b/i.test(after))) return;
        const head = clean(before), item = QTY_FIRST.exec(head) ?? undefined, tail = item ? undefined : QTY_LAST.exec(head) ?? undefined;
        const previous = d.lines.at(-1);
        from = a.end;
        d.currency ??= a.currency;
        if (item || tail) {
          const qty = readAmount(item ? item[1] : tail![2], european);
          d.lines.push({ name: clean(item ? item[2] : tail![1]), ...(qty ? { qty: qty.value } : {}), price: a.value });
        } else if (previous?.price !== undefined && previous.amount === undefined && i > 0 && /^\s*(?:each|ea\.?|per \w+|\/\s*\w+)?\s*(?:=|:|for|\()?\s*$/i.test(before)) previous.amount = a.value;
        else if (label) setLabel(d, label, a.value);
        else loose.push({ name: clean(context.replace(/[()]/g, ' ')), value: a.value });
        const near = refs.filter((r) => r.at < a.at).map((r) => r.key), next = refs.filter((r) => r.at >= a.at).map((r) => r.key);
        const own = refs.length <= 1 || !near.length ? (refs.length ? refs.map((r) => r.key) : last) : [...near, ...(i === all.length - 1 ? next : [])];
        const said = `${before} ${/^\s*(?:dr|cr|debit|credit)\b/i.test(after) || !/[a-z]/i.test(before) ? after : ''}`;
        const as = (near.length ? refs.filter((r) => r.at < a.at).at(-1) : refs[0])?.as;
        d.entries.push({ refs: own, ...(as ? { ref: as } : {}), value: a.value, side: sideOf(said), kind: /total/i.test(before) && !/\bpaid|payment/i.test(before) ? 'balance' : kindOf(`${said} ${refs.map((r) => (r.key.startsWith('CN') ? 'credit note' : '')).join(' ')}`), currency: a.currency, text: clean(piece) });
      });
    }
  }
  if (loose.length === 1 && d.total === undefined && !d.lines.length && d.subtotal === undefined) d[d.tax === undefined ? 'total' : 'subtotal'] = loose[0].value;
  else if (loose.length) d.loose = true, d.lines.push(...loose.map((l) => ({ name: l.name, amount: l.value })));
  return d;
}

const key = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '');
const KEYS = {
  total: 'total grandtotal totalamount invoicetotal invoiceamount amount gross grossamount totalgross value totalinclvat totalincludingtax amounttotal ordertotal pototal',
  due: 'amountdue balancedue due outstanding totaldue balance', subtotal: 'subtotal net netamount nettotal totalnet totalexclvat', tax: 'tax vat gst salestax taxamount totaltax vatamount taxtotal',
  paid: 'paid amountpaid deposit prepaid', discount: 'discount discountamount', extra: 'shipping freight handling delivery',
  lines: 'lines items lineitems invoices bills invoicelines products services orderlines receivedlines rows', entries: 'entries transactions postings journal ledger records lines items rows',
  ref: 'invoicenumber invoiceno invoiceid invoice invoiceref number no ref reference doc docno document documentnumber bill billnumber', po: 'po ponumber pono purchaseorder purchaseordernumber order ordernumber', id: 'id',
  currency: 'currency currencycode ccy', name: 'description item name product sku service title desc code itemname itemdescription material', qty: 'qty quantity units hours count qtyreceived quantityreceived received qtyordered ordered qtyinvoiced',
  price: 'unitprice price rate unitcost cost unit', amount: 'amount total linetotal extended extendedamount subtotal value lineamount netamount', debit: 'debit dr debitamount', credit: 'credit cr creditamount', words: 'type description memo account narration details note kind status category',
};
const names = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, v.split(' ')])) as Record<keyof typeof KEYS, string[]>;
type Row = Map<string, unknown>;
const row = (o: object): Row => new Map(Object.entries(o).map(([k, v]) => [key(k), v]));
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
    if (line.qty !== undefined || line.price !== undefined || line.amount !== undefined) d.lines.push(line);
    const refs = [text(pick(r, 'ref')), text(pick(r, 'po')), ...(known.includes(refKey(text(pick(r, 'id')))) ? [text(pick(r, 'id'))] : []), ...[...said.matchAll(REF)].map((m) => m[1] ?? m[2] ?? m[3] ?? '')].filter(Boolean).map(refKey);
    const c = typeof pick(r, 'currency') === 'string' ? String(pick(r, 'currency')).toUpperCase() : undefined;
    for (const side of ['debit', 'credit', 'amount'] as const) {
      const raw = readAmount(pick(r, side) ?? (side === 'amount' ? pick(r, 'due') : undefined), european);
      if (!raw || raw.value === 0n && side !== 'amount' || (side === 'amount' && (pick(r, 'debit') || pick(r, 'credit')))) continue;
      const as = text(pick(r, 'ref')) || (refs.length ? text(pick(r, 'id')) : '') || own;
      d.entries.push({ refs: [...new Set(refs.length ? refs : own ? [refKey(own)] : [])], ...(as ? { ref: as } : {}), value: raw.value, ...(side === 'amount' ? { side: sideOf(text(r.get('type')) || text(r.get('side'))) } : { side }), kind: kindOf(said), currency: raw.currency ?? c ?? d.currency, text: [refs[0], said || name].filter(Boolean).join(' ') });
      d.currency ??= raw.currency ?? c;
    }
  }
  for (const n of names.extra) { const x = money(top.get(n)); if (x) d.lines.push({ name: n[0].toUpperCase() + n.slice(1), amount: x }); }
  if (off) d.lines.push({ name: 'Discount', amount: off < 0n ? off : -off });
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
/** The figure a document asks for: its stated total, or what its parts add up to. */
export function amountOf(d: Doc): { value: Money; how: 'stated' | 'added' } | undefined {
  if (d.total !== undefined) return { value: d.total, how: 'stated' };
  const parts = d.lines.map(lineAmount).filter((x): x is Money => x !== undefined);
  if (d.subtotal !== undefined) return { value: d.subtotal + (d.tax ?? 0n), how: d.tax === undefined ? 'stated' : 'added' };
  if (parts.length) return { value: sum(parts) + (d.tax ?? 0n), how: 'added' };
  return d.due !== undefined ? { value: d.due + (d.paid ?? 0n), how: 'stated' } : undefined;
}

/** What is wrong inside a document itself. */
export function ownArithmetic(d: Doc): string[] {
  const out = d.lines.filter((l) => l.qty !== undefined && l.price !== undefined && l.amount !== undefined && !sameCents(times(l.qty, l.price), l.amount))
    .map((l) => `${l.name || 'a line'}: ${plain(l.qty!).replace(/\.00$/, '')} × ${plain(l.price!)} is ${plain(times(l.qty!, l.price!))}, not ${plain(l.amount!)}`);
  const parts = d.lines.map(lineAmount);
  const whole = !d.loose && parts.length && parts.every((p) => p !== undefined) ? sum(parts as Money[]) : undefined;
  if (d.total !== undefined && d.subtotal !== undefined && d.tax !== undefined && !sameCents(d.subtotal + d.tax, d.total)) out.push(`the subtotal and tax add up to ${plain(d.subtotal + d.tax)}, not the stated total of ${plain(d.total)}`);
  else if (d.total !== undefined && whole !== undefined && d.subtotal === undefined && !sameCents(whole + (d.tax ?? 0n), d.total)) out.push(`the lines${d.tax ? ' and tax' : ''} add up to ${plain(whole + (d.tax ?? 0n))}, not the stated total of ${plain(d.total)}`);
  if (d.subtotal !== undefined && whole !== undefined && !sameCents(whole, d.subtotal)) out.push(`the lines add up to ${plain(whole)}, not the stated subtotal of ${plain(d.subtotal)}`);
  return out;
}
