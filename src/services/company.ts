import { countryByCode, findCountry } from '../kit/countries.ts';
import { getJson, HttpError, postJson, stamped, within } from '../kit/fetch.ts';
import { parts, sameCompany } from '../kit/names.ts';
import { findRegion, regionName } from '../kit/regions.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';
import famous from '../../data/companies.json' with { type: 'json' };

type Entry = {
  /** In Latin letters when the register has it so, with the original beside it. */
  legal_name: string; original?: string; registration_id: string; lei?: string; active: boolean; status: string; country: string; region?: string;
  address?: string; incorporated?: string; ended?: string;
  /** Something a reader must know before trusting the entry. */
  caution?: string;
  /** The day a renewal was due and did not come. */
  lapsed?: string;
  /** Size class, 3 for the largest companies. Only France states one. */
  size?: number;
  /** Its legal name in other languages, names it trades under, and legal names given up. */
  also: string[]; trading: string[]; former: string[];
};
type Register = { name: string; page: string; search(name: string): Promise<Entry[]>; byNumber(n: string): Promise<Entry[]>; isNumber: RegExp };

const list = (...xs: unknown[]) => xs.flat().map((x) => String(x ?? '').trim()).filter(Boolean).join(', ') || undefined;
/** The French register writes 1900-01-01 when it does not know the day. */
const day = (s?: string | null) => (s && !String(s).startsWith('1900-01-01') ? String(s).slice(0, 10) : undefined);
const none = (e: unknown): never[] => { if (e instanceof HttpError && (e.status === 404 || e.status === 410)) return []; throw e; };
const encode = (o: Record<string, string>) => new URLSearchParams(o).toString();

const BRREG = 'https://data.brreg.no/enhetsregisteret/api/enheter';
const fromNorway = (e: any): Entry => {
  const status = e.slettedato ? 'deleted from the register' : e.konkurs ? 'bankrupt' : e.underTvangsavviklingEllerTvangsopplosning ? 'being dissolved by the authorities' : e.underAvvikling ? 'being wound up' : 'registered';
  const a = e.forretningsadresse;
  return { legal_name: e.navn, registration_id: e.organisasjonsnummer, active: status === 'registered', status, country: 'NO', address: a && list(a.adresse, [a.postnummer, a.poststed].filter(Boolean).join(' '), a.land), incorporated: day(e.stiftelsesdato ?? e.registreringsdatoEnhetsregisteret), ended: day(e.slettedato ?? e.konkursdato), also: [], trading: [], former: (e.historiskeNavn ?? []).map((h: any) => h.navn) };
};
const SIRENE = 'https://recherche-entreprises.api.gouv.fr/search';
const fromFrance = (e: any): Entry => ({ legal_name: e.nom_raison_sociale ?? e.nom_complet, registration_id: e.siren, active: e.etat_administratif === 'A', status: e.etat_administratif === 'A' ? 'active' : 'ceased', country: 'FR', address: /PROT[ÉE]G/i.test(e.siege?.adresse ?? '') ? undefined : e.siege?.adresse ?? undefined, incorporated: day(e.date_creation), ended: day(e.date_fermeture), also: [], trading: [e.nom_complet, e.sigle, ...[...String(e.nom_complet ?? '').matchAll(/\(([^)]+)\)/g)].map((m) => m[1])].filter(Boolean), former: [], size: ({ GE: 3, ETI: 2, PME: 1 } as Record<string, number>)[e.categorie_entreprise] });
const ARES = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty';
const fromCzechia = (e: any): Entry => {
  const status = e.datumZaniku ? 'dissolved' : /v likvidaci/i.test(e.obchodniJmeno) ? 'in liquidation' : /v konkurs|v úpadku/i.test(e.obchodniJmeno) ? 'insolvent' : 'active';
  return { legal_name: e.obchodniJmeno, registration_id: e.ico, active: status === 'active', status, country: 'CZ', address: e.sidlo?.textovaAdresa, incorporated: day(e.datumVzniku), ended: day(e.datumZaniku), also: [], trading: [], former: [] };
};
const PRH = 'https://avoindata.prh.fi/opendata-ytj-api/v3/companies';
const fromFinland = (e: any): Entry => {
  const own = e.names.find((n: any) => n.type === '1' && !n.endDate) ?? e.names[0], a = e.addresses?.find((x: any) => x.type === 1) ?? e.addresses?.[0];
  // 1 is the name, 2 the same name in another language, 3 a trading name.
  const named = (type: string, ended: boolean) => e.names.filter((n: any) => n !== own && n.type === type && !!n.endDate === ended).map((n: any) => n.name);
  const trouble = (e.companySituations ?? []).filter((s: any) => !s.endDate);
  const status = e.endDate || e.tradeRegisterStatus === '4' ? 'ceased' : trouble.length ? 'in bankruptcy, liquidation or restructuring' : 'registered';
  return { legal_name: own.name, registration_id: e.businessId.value, active: status === 'registered', status, country: 'FI', address: a && list([a.street, a.buildingNumber].filter(Boolean).join(' '), [a.postCode, (a.postOffices?.find((p: any) => p.languageCode === '1') ?? a.postOffices?.[0])?.city].filter(Boolean).join(' ')), incorporated: day(e.registrationDate), ended: day(e.endDate), also: named('2', false), trading: named('3', false), former: named('1', true) };
};
const CRO = 'https://opendata.cro.ie/api/3/action/datastore_search?resource_id=3fef41bc-b8f4-4b10-8434-ce51c29b1bba';
const fromIreland = (e: any): Entry => {
  const status = e.company_status.trim();
  return { legal_name: e.company_name, registration_id: String(e.company_num), active: status === 'Normal', status, country: 'IE', address: list(e.company_address_1, e.company_address_2, e.company_address_3, e.company_address_4), incorporated: day(e.company_reg_date), ended: day(e.comp_dissolved_date), also: [], trading: [], former: [] };
};
const GLEIF = 'https://api.gleif.org/api/v1/lei-records';
const fromGleif = (d: any): Entry => {
  const e = d.attributes.entity, a = e.legalAddress, region = /^[A-Z]{2}-/.test(e.jurisdiction ?? '') ? e.jurisdiction : undefined;
  // Dates are local midnight written in UTC, so the nearest day is the right one. Exactly noon is a date without a time, and stays.
  const nearest = (s: string) => new Date(Date.parse(s) + 12 * 3600_000 - 1).toISOString().slice(0, 10);
  // GLEIF leaves the status at ACTIVE while a company is being wound up, and says so only in its list of events.
  const events = (e.eventGroups ?? []).flatMap((g: any) => g.events ?? []).filter((v: any) => v.status !== 'WITHDRAWN_CANCELLED');
  const event = (...types: string[]) => events.find((v: any) => types.includes(v.type));
  const since = (v: any) => (v.effectiveDate ? ` since ${nearest(v.effectiveDate)}` : '');
  const ending = event('LIQUIDATION', 'DISSOLUTION'), insolvent = event('INSOLVENCY'), reg = d.attributes.registration;
  const status = e.status === 'ACTIVE' && ending ? `${ending.type === 'LIQUIDATION' ? 'in liquidation' : 'being dissolved'}${since(ending)}` : String(e.status).toLowerCase();
  const caution = insolvent ? `insolvency proceedings${since(insolvent)}` : undefined;
  const lapsed = reg?.status === 'LAPSED' && reg.nextRenewalDate ? nearest(reg.nextRenewalDate) : undefined;
  const others = (want: (type: string) => boolean) => [...(e.otherNames ?? []), ...(e.transliteratedOtherNames ?? [])].filter((o: any) => want(String(o.type))).map((o: any) => o.name);
  const trades = (type: string) => /TRADING|OPERATING|BRAND/.test(type), gone = (type: string) => type === 'PREVIOUS_LEGAL_NAME';
  const latin = (n: string) => /[a-z]{2}/.test(norm(n)), also = others((x) => !trades(x) && !gone(x));
  const english = latin(e.legalName.name) ? undefined : also.find(latin);
  return { legal_name: english ?? e.legalName.name, ...(english ? { original: e.legalName.name } : {}), registration_id: e.registeredAs ?? d.id, lei: d.id, active: status === 'active', status, caution, lapsed, country: (e.jurisdiction ?? a.country).slice(0, 2), region, address: list(a.addressLines, [a.postalCode, a.city].filter(Boolean).join(' '), a.region && regionName(a.region), a.country), incorporated: e.creationDate ? day(nearest(e.creationDate)) : undefined, also: [e.legalName.name, ...also], trading: others(trades), former: others(gone) };
};
const askGleif = async (filter: Record<string, string>, timeoutMs = 6000): Promise<Entry[]> => (await getJson<any>(`${GLEIF}?${encode({ ...Object.fromEntries(Object.entries(filter).map(([k, v]) => [`filter[${k}]`, v])), 'page[size]': '100' })}`, { headers: { accept: 'application/vnd.api+json' }, timeoutMs })).data.map(fromGleif);

/** The name without its legal form, in its own spelling, because registers search for words as written. */
const bare = (name: string) => { name = name.replace(/(?<!\p{L})(\p{L})\.\s+(?=(?:\p{L}\.\s*)+$)/gu, '$1.'); const form = (w: string) => parts(`x ${w}`).forms !== ''; const words = name.replace(/[(),;"]/g, ' ').split(/\s+/).filter(Boolean); return words.filter((w) => !form(w)).join(' ') || words.join(' '); };
/** What to search for. One letter is too short to search for alone, so its legal form goes with it. Two or three letters are tried both ways. */
const wanted = (name: string) => {
  const size = parts(name).core.join('').length, full = name.replace(/[(),;"]/g, ' ').replace(/\s+/g, ' ').trim();
  return size > 3 || !parts(name).forms ? [bare(name)] : size === 1 ? [full] : [bare(name), full];
};
/** Looks in every kind of name first. When that is slow or fails, looks in legal names only, which is quicker. */
const searchGleif = (name: string, where: Record<string, string>, left: () => number) => within(6000, askGleif({ 'entity.names': name, ...where })).catch(() => within(Math.min(9000, left()), askGleif({ 'entity.legalName': name, ...where }, 9000)));

const NATIONAL: Record<string, Register> = {
  NO: { name: 'Brønnøysund Register Centre (Norway)', page: 'https://data.brreg.no/enhetsregisteret/api', isNumber: /^\d{9}$/, search: async (n) => ((await getJson<any>(`${BRREG}?${encode({ navn: bare(n), size: '100' })}`))._embedded?.enheter ?? []).map(fromNorway), byNumber: (n) => getJson<any>(`${BRREG}/${n}`).then((e) => [fromNorway(e)], none) },
  FR: { name: 'INSEE Sirene, through the French state company search', page: 'https://annuaire-entreprises.data.gouv.fr', isNumber: /^\d{9}(\d{5})?$/, // A common name has dozens of tiny holders, so the largest companies are asked for as well.
    search: async (n) => (await Promise.all([getJson<any>(`${SIRENE}?${encode({ q: bare(n), per_page: '25' })}`), getJson<any>(`${SIRENE}?${encode({ q: bare(n), categorie_entreprise: 'GE', per_page: '10' })}`).catch(() => ({ results: [] }))])).flatMap((r) => r.results).map(fromFrance), byNumber: async (n) => (await getJson<any>(`${SIRENE}?${encode({ q: n.slice(0, 9), per_page: '1' })}`)).results.map(fromFrance).filter((e: Entry) => e.registration_id === n.slice(0, 9)) },
  CZ: { name: 'ARES, the Czech register of economic subjects', page: 'https://ares.gov.cz', isNumber: /^\d{6,8}$/, search: async (n) => (await postJson<any>(`${ARES}/vyhledat`, { obchodniJmeno: bare(n), pocet: 50 })).ekonomickeSubjekty.map(fromCzechia), byNumber: (n) => getJson<any>(`${ARES}/${n.padStart(8, '0')}`).then((e) => [fromCzechia(e)], none) },
  FI: { name: 'Finnish Patent and Registration Office (PRH)', page: 'https://avoindata.prh.fi', isNumber: /^\d{7}-?\d$/, search: async (n) => (await getJson<any>(`${PRH}?${encode({ name: n })}`)).companies.map(fromFinland), byNumber: async (n) => (await getJson<any>(`${PRH}?${encode({ businessId: n.replace(/^(\d{7})-?(\d)$/, '$1-$2') })}`)).companies.map(fromFinland) },
  IE: { name: 'Companies Registration Office (Ireland)', page: 'https://opendata.cro.ie', isNumber: /^\d{2,7}$/, search: async (n) => (await getJson<any>(`${CRO}&${encode({ q: JSON.stringify({ company_name: bare(n) }), limit: '100' })}`)).result.records.map(fromIreland), byNumber: async (n) => (await getJson<any>(`${CRO}&${encode({ filters: JSON.stringify({ company_num: Number(n) }) })}`)).result.records.map(fromIreland) },
};

/** Names everybody uses that a register does not list, with the entry each one means. Only the link is ours: the facts are read from the register. */
const KNOWN: { names: string[]; lei: string; country: string; kind: 'former name' | 'short name' }[] = [
  { names: ['Facebook, Inc.'], lei: 'BQ4BKCS1HXDV9HN80Z93', country: 'US', kind: 'former name' },
  { names: ['Statoil ASA', 'StatoilHydro ASA'], lei: 'OW6OFBNCKXC4US5C7523', country: 'NO', kind: 'former name' },
  { names: ['Total SA', 'Total SE'], lei: '529900S21EQ1BO4ESM68', country: 'FR', kind: 'former name' },
  { names: ['Daimler AG'], lei: '529900R27DL06UVNT076', country: 'DE', kind: 'former name' },
  { names: ['Square, Inc.'], lei: '549300OHIIUWSTIZME52', country: 'US', kind: 'former name' },
  { names: ['Raytheon Technologies Corporation'], lei: 'I07WOS4YJ0N7YRFE7309', country: 'US', kind: 'former name' },
  { names: ['France Télécom SA'], lei: '969500MCOONR8990S771', country: 'FR', kind: 'former name' },
  { names: ['Fiat Chrysler Automobiles NV'], lei: '549300LKT9PW7ZIBDF31', country: 'NL', kind: 'former name' },
  { names: ['SpaceX'], lei: '549300B9WLO96RQCXP87', country: 'US', kind: 'short name' },
  { names: ['IBM Corporation'], lei: 'VGRQXHF3J8VDLUA7XE92', country: 'US', kind: 'short name' },
  { names: ['LVMH SE'], lei: 'IOG4E947OATN0KJYSD45', country: 'FR', kind: 'short name' },
  { names: ['BMW AG'], lei: 'YEH5ZCD6E441RHVHD759', country: 'DE', kind: 'short name' },
  { names: ['Norwegian ASA'], lei: '549300IEUH2FEM2Y6B51', country: 'NO', kind: 'short name' },
  { names: ['Ericsson'], lei: '549300W9JLPW15XIFM52', country: 'SE', kind: 'short name' },
  { names: ['ING Groep NV'], lei: '549300NYKK9MWM7GGW15', country: 'NL', kind: 'short name' },
  { names: ['GM'], lei: '54930070NSV60J38I987', country: 'US', kind: 'short name' },
  { names: ['GE'], lei: '3C7474T6CDKPR9K6YT90', country: 'US', kind: 'short name' },
  { names: ['P&G'], lei: '2572IBTT8CCZW6AU4141', country: 'US', kind: 'short name' },
  { names: ['J&J'], lei: '549300G0CFPGEF6X2043', country: 'US', kind: 'short name' },
  { names: ['JPMorgan', 'JP Morgan'], lei: '8I5DZWZKVSZI1NUHU748', country: 'US', kind: 'short name' },
  { names: ['Goldman Sachs'], lei: '784F5XWPLTWKTBV3E584', country: 'US', kind: 'short name' },
  { names: ['Citi'], lei: '6SHGI4ZSSLCXXQSBB395', country: 'US', kind: 'short name' },
  { names: ['KLM NV'], lei: '724500LQC3HN5O30LK18', country: 'NL', kind: 'short name' },
  { names: ['Meta'], lei: 'BQ4BKCS1HXDV9HN80Z93', country: 'US', kind: 'short name' },
  { names: ['Sony'], lei: '529900R5WX9N2OI2N910', country: 'JP', kind: 'short name' },
  { names: ['Dell'], lei: '549300TJB5YBRUPOG437', country: 'US', kind: 'short name' },
  { names: ['PayPal'], lei: '5493005X2GO78EFZ3E94', country: 'US', kind: 'short name' },
  { names: ['Zurich', 'Zurich Insurance'], lei: '529900QVNRBND50TXP03', country: 'CH', kind: 'short name' },
  { names: ['Rolls-Royce'], lei: '213800EC7997ZBLZJH69', country: 'GB', kind: 'short name' },
  { names: ['Ford'], lei: '20S05OYHG0MQM4VUIC57', country: 'US', kind: 'short name' },
  { names: ['Mercedes-Benz', 'Mercedes'], lei: '529900R27DL06UVNT076', country: 'DE', kind: 'short name' },
  { names: ['Coca-Cola', 'Coke'], lei: 'UWJKFUJFZ02DKWI3RY53', country: 'US', kind: 'short name' },
  { names: ['Disney', 'Walt Disney'], lei: '549300GZKULIZ0WOW665', country: 'US', kind: 'short name' },
  { names: ['UPS'], lei: 'D01LMJZU09ULLNCY6Z23', country: 'US', kind: 'short name' },
  { names: ['Foxconn', 'Hon Hai'], lei: '30030004CM3GSZXX7O56', country: 'TW', kind: 'short name' },
  { names: ['OpenAI'], lei: '254900OPT2UAFWS7HF59', country: 'US', kind: 'short name' },
  { names: ['Zoom'], lei: '549300T9GCHU0ODOM055', country: 'US', kind: 'short name' },
  { names: ['Kraken'], lei: '254900IE1ULEZR01BF54', country: 'US', kind: 'short name' },
  { names: ['IKEA'], lei: '5493008E81TB1MN1VT78', country: 'NL', kind: 'short name' },
];
/** "Statoil" and "Statoil ASA" mean Equinor. "Statoil AS" was another company. */
const wellKnown = (asked: string, country?: string) => {
  const a = parts(asked), core = a.core.filter((w) => !/^gro(?:up|ep)$/.test(w)).join('');
  return KNOWN.find((k) => (!country || k.country === country) && k.names.some((n) => parts(n).core.filter((w) => w !== 'groep').join('') === core && (!a.forms || a.forms === parts(n).forms)));
};

const COMPANIES = famous.companies as unknown as Record<string, [country: string, name: string]>;
/** The well-known companies people mean by this name, best known first. The links are from Wikidata, checked against the LEI register. */
const bestKnown = (asked: string, country?: string): string[] => {
  const a = parts(asked), held = (famous.names as Record<string, string[]>)[a.core.join('')] ?? [];
  const formFits = (name: string) => !a.forms || !/[a-z]{2}/.test(norm(name)) || parts(name).forms === a.forms;
  return held.filter((lei) => (!country || COMPANIES[lei][0] === country) && formFits(COMPANIES[lei][1]));
};

/** Words a company often adds to the name people call it by. */
const EXTRA = new Set('the group groupe groep holding holdings enterprises international global worldwide of and australian societe automobiles'.split(' '));
/** 5 is the same legal name, 4 the same apart from words like "Group", 3 a former legal name, 2 a trading name, 1 a longer name that starts the same way. */
function closeness(asked: string, e: Entry): number {
  const a = parts(asked);
  // "X Corp" is not every company called X.
  const formFits = (n: string) => a.core.join('').length > 3 || !a.forms || parts(n).forms === a.forms;
  if ([e.legal_name, ...e.also].some((n) => sameCompany(asked, n) && formFits(n))) return 5;
  // Words may be missing from the name asked for, but none of its own words may be ignored: "Air France" is not "France Air".
  const place = new Set([...norm(countryByCode(e.country)?.name ?? '').split(' '), ...norm(e.region ? regionName(e.region) ?? '' : '').split(' ')]);
  const own = a.core.filter((w) => !EXTRA.has(w)).join(''), theirs = parts(e.legal_name).core.filter((w) => !EXTRA.has(w));
  const without = (drop: (w: string) => boolean) => theirs.filter((w) => !drop(w)).join('');
  if (own && formFits(e.legal_name) && [without(() => false), without((w) => place.has(w)), without((w) => w === 'bank'), without((w) => w === 'bank' || place.has(w))].includes(own)) return 4;
  if (e.former.some((n) => sameCompany(asked, n) && formFits(n))) return 3;
  if (e.trading.some((n) => sameCompany(asked, n) && formFits(n))) return 2;
  return formFits(e.legal_name) && a.core.every((w, i) => parts(e.legal_name).core[i] === w) ? 1 : 0;
}

/** Finds the company, and sometimes the place, inside a question. */
function readQuestion(s: string): { company: string; place?: string } {
  const tail = String.raw`(?:(?:still|currently|now|an?|the|legally|officially)\s+)*(?:active|registered|in business|operating|trading|existing?|dissolved|closed|bankrupt|incorporated|in good standing|company)\b`;
  const m = new RegExp(String.raw`^(?:is|was|does|did|has|are)\s+(.+?)\s+${tail}(.*)$`, 'i').exec(s) ?? /^(?:what|who|where|when|which|find|look up|check|verify|tell me)\b.*?\b(?:of|for)\s+(.+?)(\s+(?:registered|incorporated|founded|based)\b.*)?\s*\??$/i.exec(s);
  if (!m) return { company: s.replace(/\s*\?+$/, '') };
  return { company: m[1].trim(), place: /\bin\s+([\p{L}][\p{L} .-]+?)\s*\??$/u.exec(m[2] ?? '')?.[1] };
}

const tidyNumber = (s: string) => s.replace(/^(?:company|registration|registered|reg|org|organisation|business)?\s*(?:number|no|nr|id|abn|acn|siren|siret|ičo|ico|lei)?\s*[.:#]*\s*/i, '').trim();
const LEI = /^[0-9A-Z]{18}\d{2}$/i;
/** India's numbers mix letters and digits: L22210MH1995PLC084781 for a company, 09ADBFS0463K1ZX for its tax number. */
const INDIAN = /^(?:[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}|\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3})$/i;
const looksLikeNumber = (s: string) => /^[A-Z]{0,4}[\s-]?\d[\d\s./-]{3,}[A-Z]?$/i.test(s) || INDIAN.test(s);

function readPlace(s?: string): { country?: string; region?: string; unread?: boolean } {
  if (!s) return {};
  for (const part of [s, ...s.split(/[,(/)]/).reverse()].map((p) => p.trim()).filter(Boolean)) {
    const region = findRegion(part) ?? s.split(/[,(/)]/).map((p) => findRegion(p)).find(Boolean);
    if (region) return { country: region.slice(0, 2), region };
    const c = /^england and wales$/i.test(part) ? countryByCode('GB') : findCountry(part.replace(/^([A-Z]{2})-[A-Z0-9]{1,3}$/i, '$1'));
    if (c) return { country: c.iso2 };
  }
  return { unread: true };
}
const the = (place: string) => (/^(United|Netherlands|Philippines|Bahamas|Maldives|Gambia|Isle|Cayman|British|Marshall|Faroe|Dominican|Central)/.test(place) ? `the ${place}` : place.replace(/^The /, 'the '));
const placeName = (e: Entry) => { const c = countryByCode(e.country)?.name ?? e.country; const r = e.region && regionName(e.region); return r ? `${r}, ${c}` : c; };

export const company: Service = {
  id: 'company',
  intent: 'CORPORATE_REGISTRY_LOOKUP_GENERAL',
  title: 'Last Mile Company Register Lookup',
  description: 'Says whether a company is active, with its registered legal name, number, address and start date. Reads the national registers of Norway, France, Czechia, Finland and Ireland, and the global LEI register for every other country. Finds companies by legal name, company number or LEI, and by a former or trading name where the register records one.',
  params: [
    { name: 'company', type: 'string', required: true, description: 'Company name, company number or LEI, such as Equinor ASA.', aliases: ['name', 'company_name', 'legal_name', 'entity', 'company_number', 'registration_id', 'lei', 'query', 'q'] },
    { name: 'jurisdiction', type: 'string', required: false, description: 'Country, US state or Canadian province of registration, such as Norway or Delaware.', aliases: ['country', 'state', 'country_code', 'location'] },
  ],
  example: { company: 'Equinor ASA', jurisdiction: 'Norway' },
  mapping: { input: { company: { from: 'company' }, jurisdiction: { from: 'jurisdiction' } }, output: Object.fromEntries(['legal_name', 'registration_id', 'active', 'jurisdiction', 'registered_address', 'incorporated'].map((f) => [f, { path: f }])) },
  async run(sent) {
    const began = Date.now(), left = () => 17_500 - (Date.now() - began);
    const read = readQuestion(sent.company);
    const q = { company: read.company, jurisdiction: sent.jurisdiction ?? (read.place && !readPlace(read.place).unread ? read.place : undefined) };
    const place = readPlace(q.jurisdiction);
    const inside = [...q.company.matchAll(/\(([^)]{3,})\)/g)].map((m) => m[1].trim());
    const outside = q.company.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    // "Kraken (Payward, Inc.)" is two names, and "Statoil (UK) Limited" is one.
    const names = [...new Set([q.company, ...inside.filter((x) => parts(x).forms || LEI.test(x) || looksLikeNumber(tidyNumber(x))), ...(inside.length ? [outside] : [])])].filter((n) => parts(n).core.length);
    if (!names.length) throw new BadInput(`"${q.company}" is not a company name. Send something like Equinor ASA.`);
    const id = names.map(tidyNumber).find((n) => LEI.test(n) || looksLikeNumber(n))?.replace(INDIAN, (n) => n.toUpperCase());
    const national = place.country ? NATIONAL[place.country] : undefined;
    const digits = id?.replace(/[\s./]/g, '') ?? '';

    const limits: string[] = [];
    let source: Source | undefined, rows: Entry[] = [], reached = false;
    const from = async (name: string, page: string, key: string, work: () => Promise<Entry[]>) => {
      const r = await stamped(`company ${name} ${key}`, 30 * 60_000, work);
      reached = true;
      source = { name, url: page, read_at: r.read_at };
      return r.value;
    };
    const sameForm = (e: Entry) => names.some((n) => parts(n).forms && parts(n).forms === parts(e.legal_name).forms);
    const best = (entries: Entry[]) => {
      const seen = new Set<string>();
      return entries.filter((e) => !seen.has(e.registration_id + e.legal_name) && seen.add(e.registration_id + e.legal_name))
        .map((e) => ({ e, near: id && !LEI.test(id) ? 5 : Math.max(...names.map((n) => closeness(n, e))) }))
        .sort((a, b) => b.near - a.near || Number(b.e.region === place.region) - Number(a.e.region === place.region) || Number(sameForm(b.e)) - Number(sameForm(a.e)) || Number(b.e.active) - Number(a.e.active) || (b.e.size ?? 0) - (a.e.size ?? 0) || Number(!!a.e.lapsed) - Number(!!b.e.lapsed) || parts(a.e.legal_name).core.length - parts(b.e.legal_name).core.length);
    };

    const GLOBAL = ['GLEIF global LEI register', 'https://search.gleif.org'] as const;
    // A national register is asked first, because it can put the largest company first and knows more about it.
    const known = id || national ? [] : names.map((n) => bestKnown(n, place.country)).find((x) => x.length) ?? [];
    let link: { lei: string; kind: 'former name' | 'short name' | 'best known' } | undefined = id ? undefined : names.map((n) => wellKnown(n, place.country)).find(Boolean) ?? (known.length ? { lei: known[0], kind: 'best known' } : undefined);
    if (link) {
      const { lei } = link;
      const read = () => within(8000, askGleif({ lei }, 8000));
      try { rows = (await from(...GLOBAL, lei, () => read().catch(read))).filter((e) => e.lei === lei); } catch { throw new SourcesDown('The company register could not be reached just now. Try again shortly.'); }
      if (!rows.length) { link = undefined; reached = false; }
    }

    if (!link && national && !(id && LEI.test(id))) {
      try {
        rows = await from(national.name, national.page, q.company, () => within(6500, id && national.isNumber.test(digits) ? national.byNumber(digits) : Promise.all(names.map((n) => national.search(n))).then((x) => x.flat())));
      } catch (e) {
        console.warn(`source failed: ${national.name}: ${(e as Error).message}`);
        limits.push(`${national.name} could not be reached just now, so the global LEI register was used instead.`);
      }
    }
    if (link?.kind === 'best known') {
      const close = Math.max(...names.map((n) => closeness(n, rows[0])));
      if (close === 3) link.kind = 'former name';
      else if (close < 5) link.kind = 'short name';
      else if (names.some((n) => parts(n).forms)) link = undefined;
    }
    let ranked = known.length && rows.length ? [{ e: rows[0], near: 5 }] : link ? [{ e: rows[0], near: 5 }] : best(rows);
    let elsewhere: Entry[] = [];
    const deadLikeness = (r?: (typeof ranked)[number]) => r?.near === 4 && !r.e.active;
    if (!ranked.length || ranked[0].near < 3 || (!id && deadLikeness(ranked[0]))) {
      const where: Record<string, string> = place.country ? { 'entity.legalAddress.country': place.country } : {};
      const kept = { ranked, source };
      try {
        const spaced = (n: string) => n.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3').replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4');
        rows = await from(...GLOBAL, `${q.company} ${place.country}`, async () => (await Promise.all(
          id && LEI.test(id) ? [within(9000, askGleif({ lei: id.toUpperCase() }, 9000))]
            : id ? [...new Set([id, digits, spaced(digits), digits.padStart(8, '0')])].map((n) => within(9000, askGleif({ 'entity.registeredAs': n, ...where }, 9000)))
              : [...new Set(names.flatMap(wanted))].map((n) => searchGleif(n, where, left)))).flat());
        ranked = best(rows);
        if (id && LEI.test(id)) ranked = ranked.map((r) => ({ ...r, near: 5 }));
        if (!id && (!ranked.length || ranked[0].near < 2) && left() > 1500) {
          const first = [...new Set(names.map((n) => bare(n).split(' ')[0]))].filter((w) => w.length > 3 && !names.some((n) => bare(n) === w));
          const soon = (filter: Record<string, string>) => within(Math.min(6000, left()), askGleif(filter)).catch(() => []);
          const [wider, abroad] = await Promise.all([Promise.all(first.map((w) => soon({ 'entity.names': w, ...where }))).then((x) => x.flat()), place.country ? Promise.all([...new Set(names.flatMap(wanted))].map((n) => soon({ 'entity.names': n }))).then((x) => x.flat()) : []]);
          ranked = best([...rows, ...wider]);
          elsewhere = best(abroad.filter((e) => e.country !== place.country)).filter((r) => r.near >= 1).slice(0, 3).map((r) => r.e);
        }
        const worth = (r?: (typeof ranked)[number]) => (r ? r.near + (r.e.active ? 0.5 : 0) : 0);
        if (kept.ranked[0]?.near >= 1 && worth(ranked[0]) <= worth(kept.ranked[0])) ({ ranked, source } = kept);
      } catch (e) {
        console.warn(`source failed: GLEIF: ${(e as Error).message}`);
        if (!reached) throw new SourcesDown('The company registers could not be reached just now. Try again shortly.');
      }
    }

    // A company that is gone does not stand in for a live one with nearly the same name, unless its full name was given.
    let gone: Entry | undefined;
    const live = ranked.find((r) => r.e.active && r.near >= 4);
    if (!id && ranked[0] && !ranked[0].e.active && live && names.every((n) => !parts(n).forms)) {
      gone = ranked[0].e;
      ranked = [live, ...ranked.filter((r) => r !== live)];
    }
    const unsure = !id && deadLikeness(ranked[0]) && ranked.some((r) => r.near === 1 && r.e.active);
    if (unsure) ranked = [...ranked].sort((a, b) => Number(b.e.active) - Number(a.e.active));

    const near = ranked[0]?.near ?? 0;
    const starts = ranked.filter((r) => r.near === 1);
    const found = unsure ? undefined : near >= 2 || (near === 1 && starts.length === 1 && names.some((n) => parts(n).core.join('').length > 3)) ? ranked[0].e : undefined;
    const isGleif = source!.name.startsWith('GLEIF');
    if (isGleif) limits.push('The global LEI register lists only companies that hold a Legal Entity Identifier, so most small companies are missing from it.');
    const asked = q.company, there = place.country ? ` in ${place.region ? `${regionName(place.region)}, ` : ''}${place.region ? countryByCode(place.country)!.name : the(countryByCode(place.country)!.name)}` : '';
    if (place.unread) limits.push(`"${q.jurisdiction}" was not recognised as a country or state, so every country was searched.`);

    if (!found) {
      const similar = ranked.filter((r) => r.near >= 1 || (names.some((n) => { const words = parts(r.e.legal_name).core; return parts(n).core.every((w) => words.includes(w)); }))).slice(0, 5).map((r) => r.e);
      return {
        fields: { found: false, ...(similar.length ? { similar: similar.map((e) => ({ legal_name: e.legal_name, registration_id: e.registration_id, active: e.active })) } : {}), ...(elsewhere.length ? { registered_elsewhere: elsewhere.map((e) => ({ legal_name: e.legal_name, registration_id: e.registration_id, jurisdiction: placeName(e), active: e.active })) } : {}) },
        answer: `No company ${id ? 'with the number' : 'called'} ${asked} was found${there} in ${isGleif ? 'the global LEI register' : source!.name}. This does not show that it does not exist${isGleif ? ', because that register lists only companies that hold an LEI' : ''}.${similar.length ? ` Similar names${there}: ${similar.map((e) => e.legal_name).join('; ')}. Send the full legal name to check one.` : ''}${elsewhere.length ? ` Registered elsewhere: ${elsewhere.map((e) => `${e.legal_name} (${placeName(e)})`).join('; ')}.` : ''}`,
        as_of: source!.read_at, sources: [source!], limits,
      };
    }

    const same = near === 5 && !id && !link ? ranked.filter((r) => r.near === 5).map((r) => r.e) : [], twins = same.length || 1;
    const rest = same.filter((e) => e !== found).slice(0, 3).map((e) => `${e.registration_id} (${[e.active ? 'active' : 'not active', e.address?.slice(0, 90)].filter(Boolean).join(', ')})`);
    const former = near === 3 ? found.former.find((n) => names.some((x) => sameCompany(x, n))) : undefined;
    const trading = near === 2 ? found.trading.find((n) => names.some((x) => sameCompany(x, n))) : undefined;
    const register = isGleif ? 'the global LEI register' : source!.name;
    const notes = [
      found.caution && !found.active ? `The register also records ${found.caution}.` : '',
      found.lapsed && !found.active ? `Its entry was due for renewal on ${found.lapsed} and was not renewed, so later changes may be missing.` : '',
      link?.kind === 'best known' ? `It is the best-known company called ${asked}, and smaller ones may share the name.` : link ? `"${asked}" is ${link.kind === 'former name' ? 'its former name' : 'the short name people use for it'}. That link comes from this service's own list of well-known names; the facts are from the register.` : '',
      known.length > 1 && link ? `${known.slice(1).map((l) => `${COMPANIES[l][1]} (${countryByCode(COMPANIES[l][0])?.name ?? COMPANIES[l][0]})`).join(' and ')} also ${known.length > 2 ? 'go' : 'goes'} by that name.` : '',
      former ? `It was formerly ${former}. Another company may have used a similar name, so check the number.` : '',
      trading ? `"${trading}" is a trading name it uses, not its legal name, so another company may be the one you mean.` : '',
      near === 1 || near === 4 ? `This is the closest registered name to "${asked}"; there is no exact match.` : '',
      twins > 1 ? `${twins} companies in this register share the name; this is ${found.size && ranked.filter((r) => r.near === 5 && r.e.size === found.size).length === 1 ? 'the largest of them' : found.active ? 'the first active one listed' : 'the first one listed'}. ${rest.length === 1 ? 'The other is' : twins > 4 ? 'Others are' : 'The others are'} ${rest.length > 1 ? `${rest.slice(0, -1).join(', ')} and ${rest.at(-1)}` : rest[0]}.` : '',
      gone ? `${gone.legal_name} (${gone.registration_id}) also has that name and is no longer active (${gone.status}${gone.ended ? `, ${gone.ended}` : ''}).` : '',
      place.region && found.region !== place.region ? `It is registered in ${placeName(found)}, not in ${regionName(place.region)}.` : '',
    ].filter(Boolean);
    const called = `${found.legal_name}${found.original ? ` (${found.original})` : ''}`;
    const opening = !found.active ? `No, ${called} is not active (${found.status}${found.ended ? `, ${found.ended}` : ''}) according to ${register}`
      : found.lapsed ? `${called} was last listed as active in ${register}, but its entry was due for renewal on ${found.lapsed} and was not renewed, so it may have closed or merged since${found.caution ? `. The register also records ${found.caution}` : ''}`
        : `Yes, ${called} is active according to ${register}${found.caution ? `, but the register records ${found.caution}` : ''}`;
    const others = near < 5 ? ranked.slice(1).filter((r) => r.near >= 1).slice(0, 4).map((r) => r.e.legal_name) : [];
    return {
      fields: {
        legal_name: found.legal_name, ...(found.original ? { legal_name_original: found.original } : {}), registration_id: found.registration_id, active: found.active, register_status: found.active && found.lapsed ? `${found.status} when last updated; entry not renewed since ${found.lapsed}` : found.status, jurisdiction: placeName(found),
        ...(found.address ? { registered_address: found.address } : {}), ...(found.incorporated ? { incorporated: found.incorporated } : {}), ...(found.ended ? { ended: found.ended } : {}), ...(found.lei ? { lei: found.lei } : {}),
        name_match: link ? link.kind : near === 5 ? 'exact' : near === 3 ? 'former name' : near === 2 ? 'trading name' : 'closest', ...(former ? { former_name: former } : {}), ...(twins > 1 ? { same_name_count: twins } : {}), ...(others.length ? { other_close_names: others } : {}),
      },
      answer: `${opening}. Its registration number is ${found.registration_id} in ${the(placeName(found))}${found.address ? `, its registered address is ${found.address}` : ''}${found.incorporated ? `, and it was registered on ${found.incorporated}` : ''}.${notes.length ? ` ${notes.join(' ')}` : ''}`,
      as_of: source!.read_at, sources: [source!], limits,
    };
  },
};
