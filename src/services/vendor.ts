import { countryByCode } from '../kit/countries.ts';
import { getJson, stamped, within } from '../kit/fetch.ts';
import { readGstin } from '../kit/gstin.ts';
import { nowIso } from '../kit/num.ts';
import { parts } from '../kit/names.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';
import { company } from './company.ts';
import { LISTS, alike, dates, possible } from './sanctions.ts';

const VIES = 'https://ec.europa.eu/taxation_customs/vies';
/** The whole check answers in about 12 seconds, even when a register does not. */
const PATIENCE = 11_000;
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
    const b = await getJson<any>(`${VIES}/rest-api/ms/${country}/vat/${encodeURIComponent(number)}`, { timeoutMs: PATIENCE });
    if (b.userError === 'VALID') return { valid: true, name: tidy(b.name), address: tidy(b.address) };
    if (b.userError === 'INVALID' || b.userError === 'INVALID_INPUT') return { valid: false };
    // The service writes isValid: false here too, but the number was never looked up.
    if (tries || b.userError === 'MS_UNAVAILABLE') throw new RegisterDown(String(b.userError));
    await new Promise((ok) => setTimeout(ok, 1500));
  }
});

type Company = { legal_name: string; register_number: string; lei?: string; active: boolean; status: string; address?: string; name_match: string };
type Lookup = { found: Company | null; note: string; register: string; source: Source };
/** Asks the company register service, which knows short, former and shared names. */
async function lookUp(name: string, country?: string): Promise<Lookup> {
  const r = await within(PATIENCE, company.run({ company: name, ...(country ? { jurisdiction: countryByCode(country)?.name ?? country } : {}) })), f = r.fields as any;
  const register = r.sources[0].name.startsWith('GLEIF') ? 'the global LEI register' : r.sources[0].name;
  if (!f.legal_name) return { found: null, register, source: r.sources[0], note: f.similar ? ` Similar names there: ${f.similar.slice(0, 3).map((s: any) => s.legal_name).join('; ')}.` : '' };
  // A longer name that starts the same way can be another company, so it is mentioned and not taken for the vendor.
  if (f.name_match === 'closest') return { found: null, register, source: r.sources[0], note: ` The closest name there is ${f.legal_name}, number ${f.registration_id}${f.registered_address ? `, ${f.registered_address}` : ''}, which may be another company.` };
  const how: Record<string, string> = {
    'best known': ` It is the best-known company called ${name}, and others may share the name.`, 'short name': ` "${name}" is the short name people use for it.`,
    'former name': ` "${name}" is its former name.`, 'trading name': ` "${name}" is a name it trades under.`,
  };
  return {
    found: { legal_name: f.legal_name, register_number: f.registration_id, ...(f.lei ? { lei: f.lei } : {}), active: f.active, status: f.register_status, ...(f.registered_address ? { address: f.registered_address } : {}), name_match: f.name_match },
    register, source: r.sources[0],
    note: `${how[f.name_match] ?? ''}${f.same_name_count > 1 ? ` ${f.same_name_count} companies in that register share the name, so check the number.` : ''}`,
  };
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
    let vat: ReturnType<typeof readVat> | null = null, unread: string | undefined;
    const gst = q.vat_number && !leiAsked ? readGstin(q.vat_number) : null;
    if (q.vat_number && !leiAsked && !gst) try { vat = readVat(q.vat_number); } catch (e) { if (!name) throw e; unread = q.vat_number; }
    const covered = vat && COVERED[vat.country];
    const warn = (what: string) => (e: Error) => { console.warn(`source failed: ${what}: ${e.message}`); return e; };
    const place = vat ? ({ EL: 'GR', XI: 'GB' } as Record<string, string>)[vat.country] ?? vat.country : gst ? 'IN' : undefined;
    const [vies, reg, holder] = await Promise.all([
      covered ? within(PATIENCE, readVies(vat!.country, vat!.number)).catch(warn('VIES')) : null,
      leiAsked ?? name ? lookUp(leiAsked ?? name, leiAsked ? undefined : place).catch((e) => { if (e instanceof BadInput) return null; return warn('company register')(e); }) : null,
      gst?.fits ? lookUp(gst.number, 'IN').catch(warn('company register, by GST number')) : null,
    ]);
    const viesDown = vies instanceof Error, regDown = reg instanceof Error;
    const wrongDigit = vat?.country === 'DE' && !germanDigitFits(vat.number);
    if (regDown && (viesDown || !vies) && !wrongDigit && !gst) throw new SourcesDown('The VAT and company registers could not be reached just now. Try again shortly.');

    const read = viesDown || !vies ? null : vies;
    const holds = holder instanceof Error ? null : holder?.found ?? null;
    const looked = regDown ? null : reg, found = holds ?? looked?.found ?? null;
    const id = leiAsked ?? gst?.number ?? (vat ? vat.country + vat.number : undefined);
    const valid = leiAsked && !regDown ? found?.active ?? false : gst ? (gst.fits ? holds?.active : false) : read ? read.value.valid : wrongDigit ? false : undefined;
    const regName = leiAsked ? found?.legal_name : holds?.legal_name ?? read?.value.name;
    const regAddress = leiAsked ? found?.address : holds ? holds.address : read?.value.address;
    const agrees = name && regName ? namesAgree(name, regName) : null;

    const say: string[] = [];
    if (unread) say.push(`"${unread}" is not a VAT number with a country code in front, such as IE6388047V, so no VAT number was checked.`);
    if (gst) {
      const from = gst.state ? ` from ${gst.state}` : '';
      if (!gst.fits) say.push(`${id} is not a valid Indian GST number: its last character is a check character, and for this number it would be ${gst.check}, not ${gst.number[14]}.`);
      else if (holds) say.push(`${id} is an Indian GST number${from}, and the global LEI register lists it for ${holds.legal_name}${agrees === false ? `, not for ${name}` : holds.address ? `, ${holds.address}` : ''}.${holds.active ? '' : ` That company is not active (${holds.status}).`}`);
      else say.push(`${id} is a well-formed Indian GST number${from}: its check character is right. India's tax portal cannot be read by a program, so whether it is registered, and to whom, was not checked. Look it up at https://services.gst.gov.in/services/searchtp.`);
    } else if (id && !leiAsked && !covered) say.push(`${id} is not in the EU's VAT register, which covers EU countries and Northern Ireland only, so it was not checked.${vat?.country === 'GB' ? ' UK numbers can be checked at https://www.gov.uk/check-uk-vat-number.' : ''}`);
    else if (valid === undefined && id) say.push(`${id} could not be checked: ${covered && vies instanceof RegisterDown ? `the VAT register of ${covered} is not answering` : 'the register is not answering'} just now. This does not mean the number is invalid.`);
    else if (valid === false) say.push(`No, ${id} is not ${leiAsked ? 'valid' : 'a valid VAT number'}${read ? `, according to ${covered}'s VAT register` : leiAsked ? ': there is no active company with this LEI' : ': its check digit is wrong, so it cannot be a German VAT number'}.`);
    else if (valid) {
      say.push(!regName ? `Yes, ${id} is a valid VAT number in the EU's VAT register. ${covered} does not publish who holds it, so ${name ? `ask ${name} to confirm that the number is theirs` : 'ask the company to confirm that the number is theirs'}.`
        : agrees === false ? `${id} is a valid VAT number, but it is registered to ${regName}, not to ${name}.`
          : `Yes, ${id} is ${leiAsked ? 'valid' : 'a valid VAT number'}, registered to ${regName}${regAddress ? `, ${regAddress}` : ''}${agrees && name ? `, which matches ${name}` : ''}.${agrees === null && name ? ` That name is in another alphabet, so it was not compared with ${name}.` : ''}`);
    }
    if (found && !leiAsked && !holds) say.push(`${/^the /.test(looked!.register) ? 'The global LEI register' : `${looked!.register}${looked!.register.includes(',') ? ',' : ''}`} lists ${found.legal_name}, number ${found.register_number}${found.address ? `, ${found.address}` : ''}.${found.active ? '' : ` It is not active (${found.status}).`}${/not renewed/.test(found.status) ? ' Its entry was not renewed, so check that it still exists.' : ''}${looked!.note}`);
    else if (!id && name && !regDown) say.push(`${unread ? '' : 'No VAT number was given, and '}${name} was not found in ${looked?.register ?? 'the company registers'}. That does not show that it does not exist.${looked?.note ?? ''}`);

    const screened = [...new Set([name, regName].filter((n): n is string => Boolean(n)))];
    const hits = screened.map((n) => ({ asked: n, ...possible(n) })).filter((s) => s.hits.length).sort((a, b) => b.hits[0].score - a.hits[0].score);
    const sameCompany = hits.length ? [...hits[0].party, ...hits[0].linked] : [];
    const lists = [...new Set(sameCompany.map((m) => LISTS[m.list].short))];
    if (hits.length) say.push(`Possible sanctions match: "${hits[0].asked}" is close to ${hits[0].hits[0].name} on the ${lists.join(', ')} ${lists.length > 1 ? 'lists' : 'list'}. Check before paying.`);
    else if (screened.length) say.push('No close match on the US, UK, EU or UN sanctions lists.');

    const sources: Source[] = [];
    if (read) sources.push({ name: 'European Commission VIES', url: `${VIES}/`, read_at: read.read_at });
    if (holds) sources.push((holder as Lookup).source);
    else if (reg && !regDown) sources.push(reg.source);
    if (gst && !gst.fits) sources.push({ name: 'Check-character rule for Indian GST numbers', url: 'https://services.gst.gov.in/services/searchtp', read_at: nowIso() });
    if (screened.length) sources.push({ name: 'US, UK, EU and UN sanctions lists', url: LISTS.US.url, read_at: `${dates.UN}T00:00:00Z`, note: `list dates: US ${dates.US}, UK ${dates.UK}, EU ${dates.EU}, UN ${dates.UN}` });
    return {
      fields: {
        ...(name ? { vendor: name } : {}), ...(id ? { vat_number: id } : {}), ...(valid === undefined ? {} : { valid }),
        ...(regName ? { registered_name: regName } : {}), ...(regAddress ? { registered_address: regAddress } : {}),
        ...(agrees === null ? {} : { name_matches: agrees }), ...(screened.length ? { sanctions_possible_match: hits.length > 0 } : {}),
        ...(found && !leiAsked ? { company_register: found } : {}),
        ...(hits.length ? { sanctions_matches: sameCompany.slice(0, 4).map((m) => ({ name: m.name, list: m.list_name, reference: m.reference, score: m.score })) } : {}),
      },
      answer: say.join(' '),
      as_of: read?.read_at ?? nowIso(),
      sources,
      limits: [...(valid ? ['A valid VAT number shows that a business is registered, not that it is trustworthy or solvent.'] : []), ...(regDown ? ['The company register could not be reached, so it was not used.'] : [])],
    };
  },
};
