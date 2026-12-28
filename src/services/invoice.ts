import { amountOf, lineAmount, readDoc, refKey, type Doc, type Entry, type Line } from '../kit/ledger-text.ts';
import { abs, asNumber, currencyName, plain, readAmount, sameCents, sameCurrency, show, sum, times, type Money } from '../kit/money.ts';
import { norm } from '../kit/text.ts';
import { BadInput, type Service } from '../kit/types.ts';

const orderLike = /^(?:PO|CN|GRN|SO|JE|TXN)/;
const digits = (m: Money) => [...plain(abs(m)).replace(/\D/g, '')].sort().join('');
const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]);

/** What is wrong inside the invoice itself. */
function ownArithmetic(d: Doc): string[] {
  const out = d.lines.filter((l) => l.qty !== undefined && l.price !== undefined && l.amount !== undefined && !sameCents(times(l.qty, l.price), l.amount))
    .map((l) => `${l.name || 'a line'}: ${plain(l.qty!).replace(/\.00$/, '')} × ${plain(l.price!)} is ${plain(times(l.qty!, l.price!))}, not ${plain(l.amount!)}`);
  const parts = d.lines.map(lineAmount);
  const whole = !d.loose && parts.length && parts.every((p) => p !== undefined) ? sum(parts as Money[]) : undefined;
  if (d.total !== undefined && d.subtotal !== undefined && d.tax !== undefined && !sameCents(d.subtotal + d.tax, d.total)) out.push(`the subtotal and tax add up to ${plain(d.subtotal + d.tax)}, not the stated total of ${plain(d.total)}`);
  else if (d.total !== undefined && whole !== undefined && d.subtotal === undefined && !sameCents(whole + (d.tax ?? 0n), d.total)) out.push(`the lines${d.tax ? ' and tax' : ''} add up to ${plain(whole + (d.tax ?? 0n))}, not the stated total of ${plain(d.total)}`);
  if (d.subtotal !== undefined && whole !== undefined && !sameCents(whole, d.subtotal)) out.push(`the lines add up to ${plain(whole)}, not the stated subtotal of ${plain(d.subtotal)}`);
  return out;
}

type Posted = { value: Money; paid?: Money; notes: string[]; none?: boolean };
/** What the ledger holds for this invoice. */
function posted(entries: Entry[], invoiceTotal: Money, cur?: string): Posted | undefined {
  const of = (k: Entry['kind']) => entries.filter((e) => e.kind === k), total = (xs: Entry[]) => sum(xs.map((e) => e.value));
  const notes: string[] = [], postings = of('posting'), payments = of('payment'), credits = of('credit');
  const paid = payments.length ? abs(total(payments)) : undefined;
  if (!postings.length && !credits.length) {
    if (payments.length) { notes.push('The ledger shows only payments for it, not the invoice itself.'); return { value: paid!, notes }; }
    const b = of('balance').at(-1);
    return b && { value: b.value, notes };
  }
  const [dr, cr] = [total(postings.filter((e) => e.side === 'debit')), total(postings.filter((e) => e.side === 'credit'))];
  let value = total(postings.filter((e) => !e.side)) + (abs(dr) > abs(cr) ? dr : cr);
  if (dr && cr && dr !== cr) notes.push(`The journal is not balanced: debits come to ${show(dr, cur)} and credits to ${show(cr, cur)}.`);
  const twins = postings.filter((e) => e.value === invoiceTotal);
  if (twins.length > 1 && value === invoiceTotal * BigInt(twins.length)) notes.push(`The invoice looks to have been posted ${twins.length === 2 ? 'twice' : `${twins.length} times`}.`);
  if (credits.length) { const c = abs(total(credits)); value -= c; notes.push(`A credit note of ${show(c, cur)} is taken off the ledger figure.`); }
  return { value, paid, notes };
}

type Mismatch = { line: string; problem: string };
const sameLine = (a: Line, b: Line) => { const [x, y] = [norm(a.name), norm(b.name)]; return x === y || (x.length > 3 && y.length > 3 && (x.replace(/s$/, '') === y.replace(/s$/, '') || x.startsWith(`${y} `) || y.startsWith(`${x} `))); };
const count = (m: Money) => plain(m).replace(/\.00$/, '');
/** Compares the invoice line by line with the order and with what was received. */
function threeWay(inv: Doc, order?: Doc, receipt?: Doc): Mismatch[] {
  const out: Mismatch[] = [];
  for (const l of inv.lines.filter((x) => x.name)) {
    const problems: string[] = [];
    const [o, r] = [order?.lines.find((x) => sameLine(l, x)), receipt?.lines.find((x) => sameLine(l, x))];
    if (order?.lines.length) {
      if (!o) problems.push('it is not on the purchase order');
      else {
        if (l.price !== undefined && o.price !== undefined && l.price !== o.price) problems.push(`invoiced at ${plain(l.price)} but ordered at ${plain(o.price)}`);
        if (l.qty !== undefined && o.qty !== undefined && l.qty > o.qty) problems.push(`${count(l.qty)} invoiced but ${count(o.qty)} ordered`);
        const [a, b] = [lineAmount(l), lineAmount(o)];
        if (!problems.length && (l.price === undefined || o.price === undefined) && a !== undefined && b !== undefined && a > b) problems.push(`invoiced for ${plain(a)} but ordered for ${plain(b)}`);
      }
    }
    if (receipt?.lines.length && (o || !order?.lines.length)) {
      if (!r) problems.push('nothing was received');
      else if (l.qty !== undefined && r.qty !== undefined && l.qty > r.qty) problems.push(`${count(l.qty)} invoiced but ${count(r.qty)} received`);
    }
    if (problems.length) out.push({ line: l.name, problem: problems.join('; ') });
  }
  const [i, o] = [amountOf(inv)?.value, order && amountOf(order)?.value];
  if (order && !order.lines.length && i !== undefined && o !== undefined && i > o) out.push({ line: 'Total', problem: `invoiced for ${plain(i)} but ordered for ${plain(o)}` });
  return out;
}

const LIMIT = 'This compares only the figures sent in the request. It does not open an accounting system or check that the invoice is genuine.';

export const invoice: Service = {
  id: 'invoice',
  intent: 'INVOICE_LEDGER_RECONCILE_GENERAL',
  title: 'Last Mile Invoice Reconciliation',
  description: "Compares an invoice with ledger entries using exact decimal arithmetic. Says whether they reconcile, by how much they differ and the likely reason, and checks the invoice's own sums, duplicate postings, payments, credit notes and currencies. Can also match lines against a purchase order and goods receipt.",
  method: 'POST',
  params: [
    { name: 'invoice', type: 'string', required: true, description: 'The invoice with its amounts, as text or JSON, such as "INV-1001, total $1,250.00".', aliases: ['invoice_text', 'invoice_data', 'invoice_details', 'bill'] },
    { name: 'ledger', type: 'string', required: true, description: 'The ledger entries with their amounts, as text, JSON or a table with a header row.', aliases: ['ledger_text', 'ledger_data', 'ledger_entries', 'entries', 'account'] },
    { name: 'purchase_order', type: 'string', required: false, description: 'The purchase order lines, for a three-way match.', aliases: ['po', 'order'] },
    { name: 'receipt', type: 'string', required: false, description: 'The goods received, for a three-way match.', aliases: ['goods_receipt', 'grn', 'delivery'] },
    { name: 'tolerance', type: 'string', required: false, description: 'The largest difference to accept, in the same currency. Zero when left out.' },
  ],
  example: { invoice: 'INV-1001, total $1,250.00', ledger: 'INV-1001 posted $1,205.00; INV-1002 posted $300.00' },
  mapping: { input: { invoice: { from: 'invoice' }, ledger: { from: 'ledger' } }, output: Object.fromEntries(['reconciled', 'discrepancy', 'explanation'].map((f) => [f, { path: f }])) },
  async run(q) {
    if (!/[\p{L}\p{N}]/u.test(q.invoice) || !/[\p{L}\p{N}]/u.test(q.ledger)) throw new BadInput('Send the invoice and the ledger entries with their amounts.');
    const tolerance = q.tolerance ? readAmount(q.tolerance)?.value : 0n;
    if (tolerance === undefined || tolerance < 0n) throw new BadInput(`"${q.tolerance}" is not an amount for the tolerance.`);
    const inv = readDoc(q.invoice);
    const mine = [...new Set([...(inv.ref ? [refKey(inv.ref)] : []), ...inv.refs])];
    const led = readDoc(q.ledger, 'ledger', mine);
    const as_of = new Date().toISOString(), amount = amountOf(inv);
    // Several invoices, each with its own amount, are compared one by one as well as in total.
    const each = (d: Doc) => { const m = new Map<string, { as: string; value: Money }>(); for (const e of d.entries) if (e.ref && e.refs.length === 1 && e.kind === 'posting' && !orderLike.test(e.refs[0])) m.set(e.refs[0], { as: e.ref, value: (m.get(e.refs[0])?.value ?? 0n) + e.value }); return m; };
    const many = each(inv), several = many.size > 1, held = each(led);
    const wrong = several && held.size ? [...many].filter(([k, x]) => held.get(k)?.value !== x.value).map(([k, x]) => ({ invoice: x.as, invoice_amount: asNumber(x.value), ...(held.has(k) ? { ledger_amount: asNumber(held.get(k)!.value) } : {}) })) : [];
    const name = several ? `the ${many.size} invoices` : inv.ref ? (/invoice/i.test(inv.ref) ? inv.ref : `invoice ${inv.ref}`) : 'the invoice', fits = (yes: boolean) => (several ? (yes ? 'reconcile' : 'do not reconcile') : yes ? 'reconciles' : 'does not reconcile'), Name = name[0].toUpperCase() + name.slice(1);

    // Entries that carry another invoice's number belong to that invoice.
    const about = led.entries.filter((e) => e.refs.some((r) => mine.includes(r)));
    const other = led.entries.filter((e) => !about.includes(e) && e.refs.some((r) => !orderLike.test(r)));
    const listed = inv.ref ? [...about, ...(about.length ? [] : led.entries.filter((e) => !other.includes(e)))] : led.entries;
    const missing = amount && inv.ref && !listed.length && other.length > 0;
    const cur = inv.currency, ledgerCur = listed.find((e) => e.currency)?.currency ?? led.currency;
    const figure = amount && (missing ? { value: 0n, notes: [], none: true } as Posted : posted(listed, amount.value, ledgerCur ?? cur));

    if (!amount || !figure) {
      const lacks = !amount && !led.entries.length ? 'the invoice or the ledger' : !amount ? 'the invoice' : 'the ledger';
      const explanation = `No amount was given for ${lacks}, so there are no two figures to compare.`;
      return {
        fields: { status: 'insufficient information', explanation, ...(inv.ref ? { invoice_ref: inv.ref } : {}), ...(amount ? { invoice_amount: asNumber(amount.value) } : {}) },
        answer: `${Name} cannot be reconciled from this request. ${explanation} Send the invoice total or its lines, and the ledger entries with their amounts, as text, JSON or a table.`,
        as_of, sources: [], limits: [LIMIT],
      };
    }

    const order = q.purchase_order ? readDoc(q.purchase_order) : undefined, receipt = q.receipt ? readDoc(q.receipt) : undefined;
    const mismatched = order || receipt ? threeWay(inv, order, receipt) : [];
    const own = ownArithmetic(inv);
    const both = `The ${several ? 'invoices come' : 'invoice comes'} to ${show(amount.value, cur)} and the ledger shows ${show(figure.value, ledgerCur ?? cur)}`;
    const extra = [
      several && !held.size ? 'The ledger gives one total, so the invoices were not checked one by one.' : '',
      wrong.length ? `Not matching: ${wrong.map((w) => `${w.invoice} (${plain(many.get(refKey(w.invoice))!.value)} against ${w.ledger_amount === undefined ? 'nothing in the ledger' : plain(held.get(refKey(w.invoice))!.value)})`).join(', ')}.` : '',
      own.length ? `The invoice's own arithmetic is off: ${own.join('; ')}.` : '',
      figure.paid !== undefined ? `Payments of ${show(figure.paid, ledgerCur ?? cur)} are recorded, which leaves ${show(figure.value - figure.paid, ledgerCur ?? cur)} outstanding.` : '',
      mismatched.length ? `Lines that do not match: ${mismatched.map((m) => `${m.line} (${m.problem})`).join(', ')}.` : order || receipt ? `Every line matches ${join([order ? 'the purchase order' : '', receipt ? 'the goods receipt' : ''].filter(Boolean))}.` : '',
    ];
    const base = { ...(inv.ref && !several ? { invoice_ref: inv.ref } : {}), invoice_amount: asNumber(amount.value), ledger_amount: asNumber(figure.value) };
    const tail = { ...(several ? { mismatched_invoices: wrong } : {}), ...(figure.paid !== undefined ? { paid: asNumber(figure.paid), outstanding: asNumber(figure.value - figure.paid) } : {}), ...(own.length ? { invoice_errors: own } : {}), ...(order || receipt ? { mismatched_lines: mismatched } : {}) };

    if (!sameCurrency(cur, ledgerCur)) {
      const explanation = `The invoice is in ${currencyName(cur!)} and the ledger is in ${currencyName(ledgerCur!)}, so the amounts cannot be compared without an agreed exchange rate.`;
      return { fields: { reconciled: false, explanation, ...base, invoice_currency: cur, ledger_currency: ledgerCur, ...tail }, answer: [`No, ${name} ${fits(false)}.`, `${both}.`, explanation, ...extra].filter(Boolean).join(' '), as_of, sources: [], limits: [LIMIT] };
    }

    const gap = figure.value - amount.value, size = abs(gap), close = size <= tolerance;
    const reconciled = close && !mismatched.length && !wrong.length;
    const twin = missing ? other.find((e) => e.value === amount.value) : undefined;
    const line = inv.lines.find((l) => lineAmount(l) !== undefined && lineAmount(l) === size && inv.lines.length > 1);
    const why = !size || close ? [] : [
      missing ? `${inv.ref} is not in the ledger entries sent.${twin ? ` The same amount is posted under ${twin.text.match(/[A-Z]+[-_/]?\d[\w/-]*/i)?.[0] ?? twin.refs[0]}, which may be a wrong reference.` : ''}` : '',
      ...(figure.notes),
      !figure.none && figure.value === -amount.value ? 'The ledger holds the same amount with the opposite sign.' : '',
      !figure.none && figure.value !== -amount.value && digits(figure.value) === digits(amount.value) ? 'The two amounts use the same digits in a different order, so two digits may have been swapped.' : '',
      figure.value !== 0n && (figure.value === amount.value * 10n || figure.value * 10n === amount.value || figure.value === amount.value * 100n || figure.value * 100n === amount.value) ? 'One amount is the other with the decimal point moved.' : '',
      inv.tax && size === inv.tax ? 'The difference equals the tax, so the tax may be missing on one side.' : line ? `The difference equals the invoice line "${line.name}", so that line may be missing.` : '',
    ].filter(Boolean);
    const measured = size ? `a difference of ${show(size, cur ?? ledgerCur)}${missing ? '' : `, so the ledger is ${gap < 0n ? 'less' : 'more'} than the invoice`}` : 'no difference';
    const explanation = [`${both}: ${measured}${size && close ? `, within the tolerance of ${plain(tolerance)}` : ''}.`, ...(why.length ? why : figure.notes)].join(' ');
    return {
      fields: { reconciled, discrepancy: asNumber(size), explanation, ...base, ...(cur ?? ledgerCur ? { currency: cur ?? ledgerCur } : {}), ...tail },
      answer: [reconciled ? `Yes, ${name} ${fits(true)}.` : mismatched.length && close ? `No, ${name} fails the ${order && receipt ? 'three-way' : 'line'} match, although its total agrees with the ledger.` : `No, ${name} ${fits(false)}.`, explanation, ...extra].filter(Boolean).join(' '),
      as_of, sources: [], limits: [LIMIT],
    };
  },
};
