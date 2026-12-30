import { getJson, HttpError, postJson, stamped } from '../kit/fetch.ts';
import { amountOf, ownArithmetic, readDoc, readTable, refKey } from '../kit/ledger-text.ts';
import { amounts, asNumber, plain, readAmount, sameCurrency, show, type Money } from '../kit/money.ts';
import { parts, sameCompany } from '../kit/names.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Reply, type Service, type Source } from '../kit/types.ts';

type Order = { number: string; vendor: string; amount?: Money; currency?: string; buyer?: string; date?: string; ends?: string; about?: string; kind: string; url: string };
type Register = { name: string; fits: RegExp; covers: string; find(n: string): Promise<Order[]> };

const day = (s?: string | null, hours = 0) => (s ? new Date(Date.parse(s) + hours * 3600_000).toISOString().slice(0, 10) : undefined);
const US = 'https://api.usaspending.gov/api/v2/search/spending_by_award/';
const REGISTERS: Register[] = [
  {
    name: 'AusTender, the Australian Government contract register', fits: /^CN\d{4,9}(?:A\d+)?$/, covers: 'AusTender lists published Australian Government contracts. Small ones are not published.',
    find: async (n) => {
      const url = `https://api.tenders.gov.au/ocds/findById/${n.replace(/A(\d+)$/, '-A$1')}`;
      const b = await getJson<any>(url, { timeoutMs: 12_000 }).catch((e) => { if (e instanceof HttpError && (e.status === 400 || e.status === 404)) return { releases: [] }; throw e; });
      const r = b.releases?.at(-1), c = r?.contracts?.[0];
      if (!c) return [];
      const named = (role: string) => r.parties?.find((p: any) => p.roles?.includes(role))?.name;
      // Dates are local midnight written in UTC.
      return [{ number: c.id, vendor: named('supplier') ?? '', amount: readAmount(c.value?.amount)?.value, currency: c.value?.currency ?? 'AUD', buyer: named('procuringEntity'), date: day(c.period?.startDate, 12), ends: day(c.period?.endDate, 12), about: c.description, kind: 'contract', url }];
    },
  },
  {
    name: 'USAspending.gov, the US federal spending record', fits: /^(?!(?:PO|INV|CN)\d)(?=.*[A-Z])(?=.*\d)[A-Z0-9]{9,17}$/, covers: 'USAspending.gov lists US federal awards since October 2007, and defence orders appear up to 90 days late.',
    find: async (n) => {
      const b = await postJson<any>(US, { filters: { award_ids: [n], award_type_codes: ['A', 'B', 'C', 'D'], time_period: [{ start_date: '2007-10-01', end_date: day(new Date().toISOString()) }] }, fields: ['Award ID', 'Recipient Name', 'Award Amount', 'Start Date', 'End Date', 'Awarding Agency', 'Awarding Sub Agency', 'Description', 'Contract Award Type', 'Base Obligation Date'], limit: 25 }, { timeoutMs: 17_000 });
      return b.results.filter((r: any) => refKey(r['Award ID']) === refKey(n)).map((r: any): Order => ({ number: r['Award ID'], vendor: r['Recipient Name'], amount: readAmount(r['Award Amount'])?.value, currency: 'USD', buyer: r['Awarding Sub Agency'] ?? r['Awarding Agency'], date: r['Base Obligation Date'] ?? r['Start Date'], ends: r['End Date'], about: r.Description, kind: String(r['Contract Award Type'] ?? 'order').toLowerCase(), url: `https://www.usaspending.gov/award/${r.generated_internal_id}` }));
    },
  },
];

/** PO-1001, "PO: PO-1001" and "Purchase Order No. 1001" are one number. */
const poKey = (s: string) => refKey(s).replace(/^(?:(?:PURCHASEORDER|ORDER|PO)(?:NUMBER|NUM|NO|NR)?)+(?=\w*\d)/, '').replace(/^0+(?=\d)/, '');
/** "The Acme Company" is Acme. */
const vendorName = (s: string) => s.trim().replace(/^the\s+(?=\S)/i, '');
/** The same firm, or a shorter form of its registered name: "Acme" for "Acme Corp", "Dutch Valley" for "Dutch Valley Supply Co". */
function sameVendor(asked: string, held: string): boolean {
  [asked, held] = [asked, held].map(vendorName);
  if (sameCompany(asked, held)) return true;
  const [a, b] = [parts(asked).core, parts(held).core];
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length > 0 && short.join('').length > 2 && short.every((w, i) => long[i] === w);
}

function readNumber(s: string): string {
  const words = s.replace(/[#"'?]/g, ' ').match(/[A-Za-z0-9][A-Za-z0-9/_.-]*/g) ?? [];
  const good = words.map((w) => w.replace(/[.,-]+$/, '')).filter((w) => /\d/.test(w) && !/^\d+\.\d+$/.test(w));
  const best = good.find((w) => /^P\.?O/i.test(w)) ?? good.find((w) => /[A-Za-z]/.test(w)) ?? good[0];
  if (!best) throw new BadInput(`"${s}" does not contain a purchase order number. Send something like PO-2231.`);
  return best;
}

const STATUS: [string, RegExp][] = [
  ['pending', /\b(?:pending|awaiting|not (?:yet )?approved|unapproved|submitted|in review)\b/i], ['rejected', /\b(?:rejected|declined|denied)\b/i], ['cancelled', /\b(?:cancell?ed|void(?:ed)?|withdrawn)\b/i], ['draft', /\bdraft\b/i],
  ['closed', /(?<!\bnot (?:yet )?)\b(?:closed|completed?|fulfilled|received)\b/i], ['approved', /\b(?:approved|authori[sz]ed)\b/i], ['open', /\b(?:open|issued|sent|placed|active|released)\b/i],
];
const DEAD = new Set(['cancelled', 'rejected']);

/** Where a vendor's name ends inside a sentence. */
const NAME = "((?!(?:PO|Order|Invoice|ID|No|Number|Code|Name)\\b)[A-Z0-9][^,;|\\n]*?)(?=\\s+(?:for|on|dated|in|at|total|amount|worth|by|and|status|ship|bill|deliver\\w*|approved|is|was|has|under)\\b|\\s*(?:[,;|\\n($€£₹¥₦]|[-–—]\\s|\\b[A-Z]{3}\\s?\\d)|\\s+\\d|\\.(?:\\s|$)|\\s*$)";
const VENDOR_IN_TEXT = [new RegExp(`\\b(?:[Vv]endor|VENDOR|[Ss]upplier|SUPPLIER|[Ss]eller|[Pp]ayee|[Cc]ontractor)(?:\\s+[Nn]ame)?\\s*(?:[:=]|is\\b)?\\s*${NAME}`), new RegExp(`\\b(?:issued|placed|sent|raised|awarded)\\s+(?:by\\s+[^,;\\n]+?\\s+)?(?:to|with)\\s+${NAME}`)];
/** Parties named for another reason than selling. */
const OTHER_PARTY = /\b(?:(?:ship|bill|deliver|sold|invoice)(?:ped|ed|ing)?[\s-]*to|buyer|customer|client|purchaser)\b[^,;\n]*/gi;
const NOT_THERE = /\bno (?:such |matching )?(?:purchase orders?|orders?|po|records?)\b(?!\.)(?!\s*(?:no\b|number\b|[#:]))|(?:\bnot|n't|\bnever|\bcannot be)\s+(?:been\s+)?(?:found|exist|on (?:file|record)|listed|in (?:our|the|any) (?:system|records?|books?|files?))\b|\bnon-?existent\b/i;
type Sent = { text: string; fields: Map<string, string>; /** The record itself says there is no such order. */ denied?: boolean; vendor?: string; status?: string; numbers: string[]; count: number };

/** Finds the order asked about inside the record sent, which may be a list, a table or a sentence. */
function readRecord(raw: string, want: string): Sent | null {
  const make = (o: Record<string, unknown>, count: number): Sent => {
    const f = new Map(Object.entries(o).filter(([, v]) => v !== null && v !== '').map(([k, v]) => [k.toLowerCase().replace(/[^a-z]/g, ''), typeof v === 'object' ? ((v as any).name ?? JSON.stringify(v)) : String(v)]));
    const get = (keys: string) => keys.split(' ').map((k) => f.get(k)).find(Boolean);
    const said = get('status state approvalstatus') ?? (get('approved isapproved') === 'true' || get('approvedby approvaldate') ? 'approved' : get('approved isapproved') === 'false' ? 'not approved' : '');
    return { text: JSON.stringify(o), fields: f, denied: NOT_THERE.test(said), vendor: get('vendor vendorname supplier suppliername seller payee company contractor'), status: STATUS.find(([, re]) => re.test(said))?.[0] ?? (said.toLowerCase() || undefined), numbers: [get('ponumber pono po purchaseordernumber purchaseorder ordernumber orderno order number no id ref reference')].filter((x): x is string => Boolean(x)), count };
  };
  let v: unknown = null;
  try { v = /^\s*[[{]/.test(raw) ? JSON.parse(raw) : readTable(raw); } catch { /* read as text below */ }
  if (v && typeof v === 'object') {
    if (!Array.isArray(v)) { const inner = Object.entries(v).find(([k, x]) => /^(?:purchase_?)?(?:orders|pos)$/i.test(k) && Array.isArray(x)); if (inner) v = inner[1]; }
    const rows = (Array.isArray(v) ? v : [v]).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object');
    const all = rows.map((r) => make(r, rows.length));
    return all.find((r) => r.numbers.some((n) => poKey(n) === want)) ?? (all.length === 1 ? all[0] : null);
  }
  const say = (text: string, count: number): Sent => ({ text, fields: new Map(), denied: NOT_THERE.test(text), vendor: VENDOR_IN_TEXT.map((re) => re.exec(text)?.[1].trim()).find(Boolean), status: STATUS.find(([, re]) => re.test(text))?.[0], numbers: (text.match(/\b(?:P\.?O\.?[\s#:-]*)?[A-Za-z]{0,6}[-_/]?\d[\w/-]*/gi) ?? []).filter((n) => /^P\.?O/i.test(n) || poKey(n) === want).map((n) => n.replace(/^(?:P\.?O\.?[\s#:-]*)+/i, 'PO-')), count });
  const clauses = raw.split(/\n|;/).filter((c) => /\d/.test(c)).map((c) => say(c, 0)), named = clauses.filter((c) => c.numbers.length);
  if (named.length > 1) { const hit = named.find((c) => c.numbers.some((n) => poKey(n) === want)); return hit ? { ...hit, count: named.length } : null; }
  return say(raw, 1);
}

const LIMIT = 'An order record sent with the request is taken as it stands. This does not show that the record itself is genuine.';

export const purchaseOrder: Service = {
  id: 'purchase-order',
  intent: 'PURCHASE_ORDER_VERIFY_GENERAL',
  documents: true,
  title: 'Last Mile Purchase Order Check',
  description: 'Verifies US federal and Australian Government purchase orders by number against the public contract registers. For a private order, checks the order record you send against the number, vendor, amount, limit and its own arithmetic, and says plainly when there is nothing to check against.',
  params: [
    { name: 'po_number', type: 'string', required: true, description: 'Purchase order or contract number, such as SPE4A624P1234, CN4100000 or PO-2231.', aliases: ['po', 'purchase_order', 'order_number', 'number', 'id', 'query', 'q'] },
    { name: 'vendor', type: 'string', required: true, description: 'Vendor the order was placed with.', aliases: ['supplier', 'vendor_name', 'seller', 'company'] },
    { name: 'amount', type: 'string', required: false, description: 'Amount you expect on the order, such as 42000 USD.', aliases: ['total', 'expected_amount'] },
    { name: 'record', type: 'string', required: false, description: 'The order itself, as text, JSON or a table. Needed for private orders.', aliases: ['details', 'order', 'order_details', 'po_details', 'document', 'text'] },
    { name: 'limit', type: 'string', required: false, description: 'Budget or approval limit the order must stay within.', aliases: ['budget', 'budget_line', 'approval_limit'] },
  ],
  example: { po_number: 'SPE4A624P1234', vendor: 'Dutch Valley Supply Co' },
  mapping: { input: { po_number: { from: 'po_number' }, vendor: { from: 'vendor' } }, output: Object.fromEntries(['po_number', 'verified', 'status', 'amount', 'vendor'].map((f) => [f, { path: f }])) },
  async run(q) {
    const asked = readNumber(q.po_number), want = poKey(asked), vendor = q.vendor;
    if (!norm(vendor)) throw new BadInput(`"${vendor}" is not a vendor name.`);
    const money = (s: string | undefined, what: string) => { if (!s) return undefined; const a = readAmount(s); if (!a) throw new BadInput(`"${s}" is not an amount for the ${what}.`); return a; };
    const expected = money(q.amount, 'order') ?? amounts(q.po_number).find((a) => a.sure || /[,.]\d{3}\b/.test(q.po_number.slice(a.at, a.end)));
    let limit = money(q.limit, 'limit');
    const now = new Date().toISOString();

    const wrong: string[] = [], notes: string[] = [];
    const compare = (value: Money | undefined, currency?: string) => {
      if (expected && value !== undefined && (expected.value !== value || !sameCurrency(expected.currency, currency))) wrong.push(`the amount on record is ${show(value, currency)}, not the ${show(expected.value, expected.currency)} expected`);
      if (expected && value === undefined) notes.push('The record gives no amount to compare.');
      if (limit && value !== undefined) notes.push(value <= limit.value ? `It is within the limit of ${plain(limit.value)}.` : `It is over the limit of ${plain(limit.value)} by ${plain(value - limit.value)}.`);
      return limit && value !== undefined ? { within_limit: value <= limit.value } : {};
    };
    const finish = (fields: Record<string, unknown>, about: string, sources: Source[], as_of: string, limits: string[]): Reply => {
      const verified = !wrong.length;
      return { fields: { verified, ...fields, ...(wrong.length ? { mismatches: wrong } : {}) }, answer: `${verified ? 'Yes' : 'No'}, ${about}${wrong.length ? ` It does not match: ${wrong.join('; ')}.` : ''}${notes.length ? ` ${notes.join(' ')}` : ''}`, as_of, sources, limits };
    };

    const id = asked.toUpperCase().replace(/[^A-Z0-9]/g, ''), register = REGISTERS.find((r) => r.fits.test(id));
    let absent: { source: Source } | undefined;
    if (register) {
      try {
        const { value: found, read_at } = await stamped(`order ${id}`, 30 * 60_000, () => register.find(id));
        const best = found.find((o) => sameVendor(vendor, o.vendor)) ?? found[0];
        if (best) {
          const right = sameVendor(vendor, best.vendor);
          if (!right) wrong.push(`it was placed with ${best.vendor}, not ${vendor}`);
          const status = best.ends && best.ends < now.slice(0, 10) ? 'awarded, period ended' : 'awarded';
          const within = compare(best.amount, best.currency);
          if (best.amount === 0n) notes.push('Zero means that no money is committed to it now, even if it was when the order was placed.');
          return finish(
            { po_number: best.number, status, vendor: best.vendor, ...(best.amount !== undefined ? { amount: asNumber(best.amount) } : {}), ...(best.currency ? { currency: best.currency } : {}), ...(best.buyer ? { buyer: best.buyer } : {}), ...(best.date ? { order_date: best.date } : {}), ...(best.ends ? { end_date: best.ends } : {}), ...(best.about ? { description: best.about } : {}), ...within },
            `${wrong.length ? `order ${best.number} exists but could not be verified as described.` : `order ${best.number} is verified.`} ${register.name.includes(',') ? `${register.name},` : register.name} records a ${best.kind} placed with ${best.vendor}${best.buyer ? ` by the ${best.buyer.replace(/^the /i, '')}` : ''}${best.date ? ` on ${best.date}` : ''}${best.amount !== undefined ? ` for ${show(best.amount, best.currency)}` : ''}.`,
            [{ name: register.name, url: best.url, read_at }], read_at, [register.covers],
          );
        }
        absent = { source: { name: register.name, url: register === REGISTERS[0] ? 'https://www.tenders.gov.au' : 'https://www.usaspending.gov', read_at } };
      } catch (e) {
        console.warn(`source failed: ${register.name}: ${(e as Error).message}`);
        if (!q.record) throw new SourcesDown(`${register.name} could not be reached just now, so ${asked} was not checked. Try again shortly.`);
        notes.push(`${register.name} could not be reached just now, so only the record sent was checked.`);
      }
    }

    if (q.record) {
      const r = readRecord(q.record, want);
      if (!r) return { fields: { po_number: asked, verified: false, status: 'not in the record' }, answer: `No, ${asked} is not among the orders in the record sent, so it is not verified.`, as_of: now, sources: absent ? [absent.source] : [], limits: [LIMIT] };
      const doc = readDoc(r.text), amount = amountOf(doc)?.value;
      limit ??= readAmount(r.fields.get('limit') ?? r.fields.get('budget') ?? r.fields.get('approvallimit')) ?? undefined;
      if (r.denied) wrong.push('the record says there is no such order');
      else if (!r.numbers.length) wrong.push('the record shows no order number');
      else if (!r.numbers.some((n) => poKey(n) === want)) wrong.push(`the record is for ${r.numbers[0]}, not ${asked}`);
      const named = r.vendor ? sameVendor(vendor, r.vendor) : ` ${norm(r.text.replace(OTHER_PARTY, ' '))} `.includes(` ${parts(vendorName(vendor)).core.join(' ')} `);
      if (!named && !r.denied) wrong.push(r.vendor ? `the record names ${r.vendor}, not ${vendor}` : `the record does not name ${vendor}`);
      wrong.push(...ownArithmetic(doc));
      if (r.status && DEAD.has(r.status)) wrong.push(`the order is ${r.status}`);
      else if (r.status === 'pending' || r.status === 'draft') notes.push(`It is ${r.status === 'draft' ? 'a draft' : 'still pending'}, so it is not yet approved.`);
      const within = compare(amount, doc.currency);
      return finish(
        { po_number: asked, status: r.denied ? 'not found' : r.status ?? 'recorded', vendor: r.vendor ?? vendor, ...(amount !== undefined ? { amount: asNumber(amount) } : {}), ...(doc.currency && doc.currency !== '$' ? { currency: doc.currency } : {}), ...within },
        `${wrong.length ? `order ${asked} is not verified against the record sent.` : `order ${asked} matches the record sent: placed with ${r.vendor ?? vendor}${amount !== undefined ? ` for ${show(amount, doc.currency)}` : ''}${r.status ? `, status ${r.status}` : ''}.`}`,
        absent ? [absent.source] : [], now, [LIMIT],
      );
    }
    if (absent) return { fields: { po_number: asked, verified: false, status: 'not found' }, answer: `No, ${asked} is not on record in ${register!.name}, so an order with ${vendor} is not verified. ${register!.covers}`, as_of: absent.source.read_at, sources: [absent.source], limits: ['If this is a private order, send the order itself as "record" and it will be checked.'] };
    return {
      fields: { po_number: asked, verified: false, status: 'unverified: no order record supplied' },
      answer: `No, ${asked} with ${vendor} could not be verified. Private purchase orders are in no public register and no order record was sent. This does not show that the order is fake. Send the order itself as "record" (text, JSON or a table) to check its vendor, amount and status.`,
      as_of: now, sources: [], limits: ['Only US federal and Australian Government orders can be looked up by number.'],
    };
  },
};
