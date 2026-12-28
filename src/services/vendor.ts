import { getJson, stamped } from '../kit/fetch.ts';
import { nowIso } from '../kit/num.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';
import { LISTS, MATCH, alike, dates, screen } from './sanctions.ts';

const VIES = 'https://ec.europa.eu/taxation_customs/vies';
const GLEIF = 'https://api.gleif.org/api/v1/lei-records';
/** Countries in the EU's VAT register. EL is Greece, XI is Northern Ireland. */
const COVERED: Record<string, string> = { AT: 'Austria', BE: 'Belgium', BG: 'Bulgaria', CY: 'Cyprus', CZ: 'Czechia', DE: 'Germany', DK: 'Denmark', EE: 'Estonia', EL: 'Greece', ES: 'Spain', FI: 'Finland', FR: 'France', HR: 'Croatia', HU: 'Hungary', IE: 'Ireland', IT: 'Italy', LT: 'Lithuania', LU: 'Luxembourg', LV: 'Latvia', MT: 'Malta', NL: 'the Netherlands', PL: 'Poland', PT: 'Portugal', RO: 'Romania', SE: 'Sweden', SI: 'Slovenia', SK: 'Slovakia', XI: 'Northern Ireland' };

export function readVat(text: string): { country: string; number: string } {
  const s = text.toUpperCase().replace(/\b(?:VAT|TVA|IVA|BTW|MWST|UST|UID)\b[\s.-]*(?:(?:REGISTRATION|REG|ID|IDNR|NO|NR|NUMBER)\b[\s.:#-]*)*/g, ' ').replace(/[^A-Z0-9+*]/g, '');
  const m = /^([A-Z]{2})(?=(?:.*\d){2})([A-Z0-9+*]{2,13})$/.exec(s);
  if (!m) throw new BadInput('Send the VAT number with its two-letter country code first, such as IE6388047V.');
  return { country: m[1] === 'GR' ? 'EL' : m[1], number: m[2] };
}

/** The last digit of a German number follows from the first eight (ISO 7064, MOD 11,10). */
function germanDigitFits(n: string): boolean {
  if (!/^\d{9}$/.test(n)) return false;
  let p = 10;
  for (const d of n.slice(0, 8)) p = ((((Number(d) + p) % 10) || 10) * 2) % 11;
  return (11 - p) % 10 === Number(n[8]);
}

const LONG_FORMS: [RegExp, string][] = [[/\baktiengesellschaft\b/g, 'ag'], [/\bgesellschaft mit beschrankter haftung\b/g, 'gmbh'], [/\b(?:public limited company)\b/g, 'plc'], [/\bdesignated activity company\b/g, 'dac'], [/\b(?:societe anonyme|sociedad anonima|sociedade anonima)\b/g, 'sa'], [/\bsocieta per azioni\b/g, 'spa'], [/\bbesloten vennootschap\b/g, 'bv'], [/\bnaamloze vennootschap\b/g, 'nv'], [/\bsocietas europaea\b/g, 'se'], [/\baktiebolag\b/g, 'ab'], [/\baktieselskab\b/g, 'as'], [/\blimited\b/g, 'ltd'], [/\bincorporated\b/g, 'inc'], [/\bcorporation\b/g, 'corp'], [/\bcompany\b/g, 'co'], [/\bs p a\b/g, 'spa'], [/\bs a\b/g, 'sa']];
const FORMS = new Set('ag gmbh plc dac sa spa bv nv se ab as ltd inc corp co llc kg srl sarl sas oy oyj aps ug lda sl kft zrt doo sro'.split(' '));
/** Splits a company name into its own words and its legal form, so "Siemens AG" equals "Siemens Aktiengesellschaft". */
function parts(name: string): { core: string[]; forms: string } {
  let s = norm(name);
  for (const [long, short] of LONG_FORMS) s = s.replace(long, short);
  const all = s.split(' ').filter(Boolean);
  const core = all.filter((w) => !FORMS.has(w));
  return { core: core.length ? core : all, forms: core.length ? all.filter((w) => FORMS.has(w)).sort().join(' ') : '' };
}
const sameCompany = (a: string, b: string): boolean => {
  const [x, y] = [parts(a), parts(b)];
  return x.core.join('') === y.core.join('') && (!x.forms || !y.forms || x.forms === y.forms);
};
/** True when every word of the shorter name appears in the longer one. Null when the two use different alphabets. */
export function namesAgree(a: string, b: string): boolean | null {
  const latin = (s: string) => /[a-z]{2}/.test(norm(s));
  if (latin(a) !== latin(b)) return null;
  const [x, y] = [parts(a).core, parts(b).core].sort((p, q) => p.length - q.length);
  return x.join('') === y.join('') || x.every((w) => y.some((v) => alike(w, v) >= 0.92));
}

type Vat = { valid: boolean; name?: string; address?: string };
const tidy = (s?: string) => { const v = (s ?? '').replace(/\|\|/g, ' / ').replace(/\s+/g, ' ').trim(); return v && !/^-+$/.test(v) ? v : undefined; };
class RegisterDown extends Error {}

const readVies = (country: string, number: string) => stamped(`vies ${country}${number}`, (v: Vat) => (v.valid ? 60 : 10) * 60_000, async (): Promise<Vat> => {
  for (let tries = 0; ; tries++) {
    const b = await getJson<any>(`${VIES}/rest-api/ms/${country}/vat/${encodeURIComponent(number)}`, { timeoutMs: 20_000 });
    if (b.userError === 'VALID') return { valid: true, name: tidy(b.name), address: tidy(b.address) };
    if (b.userError === 'INVALID' || b.userError === 'INVALID_INPUT') return { valid: false };
    // The service writes isValid: false here too, but the number was never looked up.
    if (tries || b.userError === 'MS_UNAVAILABLE') throw new RegisterDown(String(b.userError));
    await new Promise((ok) => setTimeout(ok, 1500));
  }
});

type Company = { lei: string; legal_name: string; status: string; address: string; register_number?: string };
const company = (d: any): Company => {
  const e = d.attributes.entity, a = e.legalAddress;
  return { lei: d.id, legal_name: e.legalName.name, status: e.status, address: [...(a.addressLines ?? []), [a.postalCode, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', '), ...(e.registeredAs ? { register_number: e.registeredAs } : {}) };
};
/** The one company in the global LEI register with this name, or null when there is none or more than one. */
async function findCompany(name: string, country?: string) {
  const bare = parts(name).core.join(' ');
  const ask = (q: string) => `${GLEIF}?${new URLSearchParams({ 'filter[entity.legalName]': q, ...(country ? { 'filter[entity.legalAddress.country]': country } : {}), 'page[size]': '50' })}`;
  const url = ask(bare);
  return stamped(`${url} ${name}`, 60 * 60_000, async () => {
    const full = norm(name).replace(/\bag$/, 'aktiengesellschaft').replace(/\bltd$/, 'limited');
    const lists = await Promise.all([...new Set([bare, full])].map((q) => getJson<any>(ask(q), { headers: { accept: 'application/vnd.api+json' } })));
    const same = new Map<string, Company>(lists.flatMap((l) => l.data).map(company).filter((c: Company) => sameCompany(name, c.legal_name)).map((c: Company) => [c.lei, c]));
    const live = [...same.values()].filter((c) => c.status === 'ACTIVE');
    return { found: live.length === 1 ? live[0] : null, url };
  });
}

export const vendor: Service = {
  id: 'vendor',
  intent: 'VENDOR_VERIFY_GENERAL',
  title: 'Last Mile Vendor Check',
  description: "Checks an EU VAT number in the European Commission's VIES register, compares the registered name with the vendor, finds the company in the global LEI register, and screens it against the US, UK, EU and UN sanctions lists. Says so when a national register is down instead of calling the number invalid.",
  params: [
    { name: 'vendor', type: 'string', required: false, description: 'Company name, such as Google Ireland Limited.', aliases: ['name', 'company', 'vendor_name', 'supplier', 'company_name', 'query', 'q'] },
    { name: 'vat_number', type: 'string', required: false, description: 'VAT number with its country code first, such as IE6388047V. A 20-character LEI also works.', aliases: ['vat', 'vat_id', 'tax_id', 'vatNumber', 'lei'] },
  ],
  example: { vendor: 'Google Ireland Limited', vat_number: 'IE6388047V' },
  mapping: { input: { vendor: { from: 'vendor' }, vat_number: { from: 'vat_number' } }, output: Object.fromEntries(['vendor', 'vat_number', 'valid', 'registered_name', 'registered_address'].map((f) => [f, { path: f }])) },
  async run(q) {
    const name = q.vendor;
    if (!name && !q.vat_number) throw new BadInput('Send `vendor`, `vat_number`, or both.');
    const leiAsked = /^[0-9A-Z]{18}\d{2}$/i.test(q.vat_number ?? '') ? q.vat_number.toUpperCase() : null;
    const vat = q.vat_number && !leiAsked ? readVat(q.vat_number) : null;
    const covered = vat && COVERED[vat.country];
    const warn = (what: string) => (e: Error) => { console.warn(`source failed: ${what}: ${e.message}`); return e; };
    const place = vat ? ({ EL: 'GR', XI: 'GB' } as Record<string, string>)[vat.country] ?? vat.country : undefined;
    const [vies, reg] = await Promise.all([
      covered ? readVies(vat.country, vat.number).catch(warn('VIES')) : null,
      leiAsked ? stamped(`lei ${leiAsked}`, 60 * 60_000, async () => ({ found: ((await getJson<any>(`${GLEIF}?filter[lei]=${leiAsked}`, { headers: { accept: 'application/vnd.api+json' } })).data as any[]).map(company)[0] ?? null, url: `${GLEIF}/${leiAsked}` })).catch(warn('GLEIF'))
        : name ? findCompany(name, place).catch(warn('GLEIF')) : null,
    ]);
    const viesDown = vies instanceof Error, regDown = reg instanceof Error;
    const wrongDigit = vat?.country === 'DE' && !germanDigitFits(vat.number);
    if (regDown && (viesDown || !vies) && !wrongDigit) throw new SourcesDown('The VAT and company registers could not be reached just now. Try again shortly.');

    const read = viesDown || !vies ? null : vies;
    const found = regDown ? null : reg?.value.found ?? null;
    const id = leiAsked ?? (vat ? vat.country + vat.number : undefined);
    const valid = leiAsked && !regDown ? found?.status === 'ACTIVE' : read ? read.value.valid : wrongDigit ? false : undefined;
    const regName = leiAsked ? found?.legal_name : read?.value.name;
    const regAddress = leiAsked ? found?.address : read?.value.address;
    const agrees = name && regName ? namesAgree(name, regName) : null;

    const say: string[] = [];
    if (id && !leiAsked && !covered) say.push(`${id} is not in the EU's VAT register, which covers EU countries and Northern Ireland only, so it was not checked.${vat?.country === 'GB' ? ' UK numbers can be checked at https://www.gov.uk/check-uk-vat-number.' : ''}`);
    else if (valid === undefined && id) say.push(`${id} could not be checked: ${covered && vies instanceof RegisterDown ? `the VAT register of ${covered} is not answering` : 'the register is not answering'} just now. This does not mean the number is invalid.`);
    else if (valid === false) say.push(`${id} is not valid${read ? ` according to ${covered}'s VAT register` : leiAsked ? ': there is no active company with this LEI' : ': its check digit is wrong, so it cannot be a German VAT number'}.`);
    else if (valid) {
      say.push(!regName ? `${id} is a valid VAT number, but ${covered} does not give the registered name or address, so this register cannot confirm that it belongs to ${name ?? 'a particular company'}.`
        : agrees === false ? `${id} is a valid number, but it is registered to ${regName}, not to ${name}.`
          : `${id} is valid and registered to ${regName}${regAddress ? `, ${regAddress}` : ''}.${agrees === null && name ? ` That name is in another alphabet, so it was not compared with ${name}.` : ''}`);
    }
    if (found && !leiAsked) say.push(`The global LEI register lists ${found.legal_name}, ${found.address}.`);
    else if (!id && name) say.push(`No VAT number was given, and ${name} was not found under exactly that name in the global LEI register.`);

    const screened = [...new Set([name, regName].filter((n): n is string => Boolean(n)))];
    const hit = screened.flatMap((n) => screen(n).map((m) => ({ ...m, asked: n }))).filter((m) => m.score >= MATCH).sort((a, b) => b.score - a.score);
    const lists = [...new Set(hit.map((m) => LISTS[m.list].short))];
    if (hit.length) say.push(`Possible sanctions match: "${hit[0].asked}" is close to ${hit[0].name} on the ${lists.join(', ')} ${lists.length > 1 ? 'lists' : 'list'}. Check before paying.`);
    else if (screened.length) say.push('No close match on the US, UK, EU or UN sanctions lists.');

    const sources: Source[] = [];
    if (read) sources.push({ name: 'European Commission VIES', url: `${VIES}/`, read_at: read.read_at });
    if (reg && !regDown) sources.push({ name: 'GLEIF global LEI register', url: reg.value.url, read_at: reg.read_at });
    if (screened.length) sources.push({ name: 'US, UK, EU and UN sanctions lists', url: LISTS.US.url, read_at: `${dates.UN}T00:00:00Z`, note: `list dates: US ${dates.US}, UK ${dates.UK}, EU ${dates.EU}, UN ${dates.UN}` });
    return {
      fields: {
        ...(name ? { vendor: name } : {}), ...(id ? { vat_number: id } : {}), ...(valid === undefined ? {} : { valid }),
        ...(regName ? { registered_name: regName } : {}), ...(regAddress ? { registered_address: regAddress } : {}),
        ...(agrees === null ? {} : { name_matches: agrees }), ...(screened.length ? { sanctions_possible_match: hit.length > 0 } : {}),
        ...(found && !leiAsked ? { company_register: found } : {}),
        ...(hit.length ? { sanctions_matches: hit.slice(0, 3).map((m) => ({ name: m.name, list: m.list_name, reference: m.reference, score: m.score })) } : {}),
      },
      answer: say.join(' '),
      as_of: read?.read_at ?? nowIso(),
      sources,
      limits: [...(valid ? ['A valid VAT number shows that a business is registered, not that it is trustworthy or solvent.'] : []), ...(regDown ? ['The LEI register could not be reached, so it was not used.'] : [])],
    };
  },
};
