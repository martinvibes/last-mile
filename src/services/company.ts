import { countryByCode, findCountry } from '../kit/countries.ts';
import { getJson, HttpError, postJson, stamped } from '../kit/fetch.ts';
import { parts, sameCompany } from '../kit/names.ts';
import { findRegion, regionName } from '../kit/regions.ts';
import { norm } from '../kit/text.ts';
import { BadInput, SourcesDown, type Service, type Source } from '../kit/types.ts';

type Entry = {
  legal_name: string; registration_id: string; lei?: string; active: boolean; status: string; country: string; region?: string;
  address?: string; incorporated?: string; ended?: string;
  /** Something a reader must know before trusting the entry. */
  caution?: string;
  /** Other names in use now, and names given up. */
  also: string[]; former: string[];
};
type Register = { name: string; page: string; search(name: string): Promise<Entry[]>; byNumber(n: string): Promise<Entry[]>; isNumber: RegExp };

const list = (...xs: unknown[]) => xs.flat().map((x) => String(x ?? '').trim()).filter(Boolean).join(', ') || undefined;
const day = (s?: string | null) => (s ? String(s).slice(0, 10) : undefined);
const none = (e: unknown): never[] => { if (e instanceof HttpError && (e.status === 404 || e.status === 410)) return []; throw e; };
const encode = (o: Record<string, string>) => new URLSearchParams(o).toString();

const BRREG = 'https://data.brreg.no/enhetsregisteret/api/enheter';
const fromNorway = (e: any): Entry => {
  const status = e.slettedato ? 'deleted from the register' : e.konkurs ? 'bankrupt' : e.underTvangsavviklingEllerTvangsopplosning ? 'being dissolved by the authorities' : e.underAvvikling ? 'being wound up' : 'registered';
  const a = e.forretningsadresse;
  return { legal_name: e.navn, registration_id: e.organisasjonsnummer, active: status === 'registered', status, country: 'NO', address: a && list(a.adresse, [a.postnummer, a.poststed].filter(Boolean).join(' '), a.land), incorporated: day(e.stiftelsesdato ?? e.registreringsdatoEnhetsregisteret), ended: day(e.slettedato ?? e.konkursdato), also: [], former: (e.historiskeNavn ?? []).map((h: any) => h.navn) };
};
const SIRENE = 'https://recherche-entreprises.api.gouv.fr/search';
const fromFrance = (e: any): Entry => ({ legal_name: e.nom_raison_sociale ?? e.nom_complet, registration_id: e.siren, active: e.etat_administratif === 'A', status: e.etat_administratif === 'A' ? 'active' : 'ceased', country: 'FR', address: e.siege?.adresse ?? undefined, incorporated: day(e.date_creation), ended: day(e.date_fermeture), also: [e.nom_complet, e.sigle].filter(Boolean), former: [] });
const ARES = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty';
const fromCzechia = (e: any): Entry => {
  const status = e.datumZaniku ? 'dissolved' : /v likvidaci/i.test(e.obchodniJmeno) ? 'in liquidation' : /v konkurs|v úpadku/i.test(e.obchodniJmeno) ? 'insolvent' : 'active';
  return { legal_name: e.obchodniJmeno, registration_id: e.ico, active: status === 'active', status, country: 'CZ', address: e.sidlo?.textovaAdresa, incorporated: day(e.datumVzniku), ended: day(e.datumZaniku), also: [], former: [] };
};
const PRH = 'https://avoindata.prh.fi/opendata-ytj-api/v3/companies';
const fromFinland = (e: any): Entry => {
  const own = e.names.find((n: any) => n.type === '1' && !n.endDate) ?? e.names[0], a = e.addresses?.find((x: any) => x.type === 1) ?? e.addresses?.[0];
  const trouble = (e.companySituations ?? []).filter((s: any) => !s.endDate);
  const status = e.endDate || e.tradeRegisterStatus === '4' ? 'ceased' : trouble.length ? 'in bankruptcy, liquidation or restructuring' : 'registered';
  return { legal_name: own.name, registration_id: e.businessId.value, active: status === 'registered', status, country: 'FI', address: a && list([a.street, a.buildingNumber].filter(Boolean).join(' '), [a.postCode, (a.postOffices?.find((p: any) => p.languageCode === '1') ?? a.postOffices?.[0])?.city].filter(Boolean).join(' ')), incorporated: day(e.registrationDate), ended: day(e.endDate), also: e.names.filter((n: any) => n !== own && !n.endDate).map((n: any) => n.name), former: e.names.filter((n: any) => n.endDate).map((n: any) => n.name) };
};
const CRO = 'https://opendata.cro.ie/api/3/action/datastore_search?resource_id=3fef41bc-b8f4-4b10-8434-ce51c29b1bba';
const fromIreland = (e: any): Entry => {
  const status = e.company_status.trim();
  return { legal_name: e.company_name, registration_id: String(e.company_num), active: status === 'Normal', status, country: 'IE', address: list(e.company_address_1, e.company_address_2, e.company_address_3, e.company_address_4), incorporated: day(e.company_reg_date), ended: day(e.comp_dissolved_date), also: [], former: [] };
};
const GLEIF = 'https://api.gleif.org/api/v1/lei-records';
const fromGleif = (d: any): Entry => {
  const e = d.attributes.entity, a = e.legalAddress, region = /^[A-Z]{2}-/.test(e.jurisdiction ?? '') ? e.jurisdiction : undefined;
  // Dates are local midnight written in UTC, so the nearest day is the right one.
  const nearest = (s: string) => new Date(Date.parse(s) + 12 * 3600_000).toISOString().slice(0, 10);
  // GLEIF leaves the status at ACTIVE while a company is being wound up, and says so only in its list of events.
  const events = (e.eventGroups ?? []).flatMap((g: any) => g.events ?? []).filter((v: any) => v.status !== 'WITHDRAWN_CANCELLED');
  const event = (...types: string[]) => events.find((v: any) => types.includes(v.type));
  const since = (v: any) => (v.effectiveDate ? ` since ${nearest(v.effectiveDate)}` : '');
  const ending = event('LIQUIDATION', 'DISSOLUTION'), insolvent = event('INSOLVENCY'), reg = d.attributes.registration;
  const status = e.status === 'ACTIVE' && ending ? `${ending.type === 'LIQUIDATION' ? 'in liquidation' : 'being dissolved'}${since(ending)}` : String(e.status).toLowerCase();
  const caution = [insolvent ? `The register records insolvency proceedings${since(insolvent)}.` : '', reg?.status === 'LAPSED' && reg.nextRenewalDate ? `Its entry was due for renewal on ${nearest(reg.nextRenewalDate)} and was not renewed, so later changes may be missing.` : ''].filter(Boolean).join(' ') || undefined;
  const others = (kind: boolean) => (e.otherNames ?? []).filter((o: any) => (o.type === 'PREVIOUS_LEGAL_NAME') === kind).map((o: any) => o.name);
  return { legal_name: e.legalName.name, registration_id: e.registeredAs ?? d.id, lei: d.id, active: status === 'active', status, caution, country: (e.jurisdiction ?? a.country).slice(0, 2), region, address: list(a.addressLines, [a.postalCode, a.city].filter(Boolean).join(' '), a.region && regionName(a.region), a.country), incorporated: e.creationDate ? nearest(e.creationDate) : undefined, also: others(false), former: others(true) };
};
const askGleif = async (filter: Record<string, string>): Promise<Entry[]> => (await getJson<any>(`${GLEIF}?${encode({ ...Object.fromEntries(Object.entries(filter).map(([k, v]) => [`filter[${k}]`, v])), 'page[size]': '100' })}`, { headers: { accept: 'application/vnd.api+json' }, timeoutMs: 9000 })).data.map(fromGleif);

/** The name without its legal form, in its own spelling, because registers search for words as written. */
const bare = (name: string) => { name = name.replace(/(?<!\p{L})(\p{L})\.\s+(?=(?:\p{L}\.\s*)+$)/gu, '$1.'); const form = (w: string) => parts(`x ${w}`).forms !== ''; const words = name.replace(/[(),;"]/g, ' ').split(/\s+/).filter(Boolean); return words.filter((w) => !form(w)).join(' ') || words.join(' '); };

const NATIONAL: Record<string, Register> = {
  NO: { name: 'Brønnøysund Register Centre (Norway)', page: 'https://data.brreg.no/enhetsregisteret/api', isNumber: /^\d{9}$/, search: async (n) => ((await getJson<any>(`${BRREG}?${encode({ navn: bare(n), size: '100' })}`))._embedded?.enheter ?? []).map(fromNorway), byNumber: (n) => getJson<any>(`${BRREG}/${n}`).then((e) => [fromNorway(e)], none) },
  FR: { name: 'INSEE Sirene, through the French state company search', page: 'https://annuaire-entreprises.data.gouv.fr', isNumber: /^\d{9}(\d{5})?$/, search: async (n) => (await getJson<any>(`${SIRENE}?${encode({ q: bare(n), per_page: '25' })}`)).results.map(fromFrance), byNumber: async (n) => (await getJson<any>(`${SIRENE}?${encode({ q: n.slice(0, 9), per_page: '1' })}`)).results.map(fromFrance).filter((e: Entry) => e.registration_id === n.slice(0, 9)) },
  CZ: { name: 'ARES, the Czech register of economic subjects', page: 'https://ares.gov.cz', isNumber: /^\d{6,8}$/, search: async (n) => (await postJson<any>(`${ARES}/vyhledat`, { obchodniJmeno: bare(n), pocet: 50 })).ekonomickeSubjekty.map(fromCzechia), byNumber: (n) => getJson<any>(`${ARES}/${n.padStart(8, '0')}`).then((e) => [fromCzechia(e)], none) },
  FI: { name: 'Finnish Patent and Registration Office (PRH)', page: 'https://avoindata.prh.fi', isNumber: /^\d{7}-?\d$/, search: async (n) => (await getJson<any>(`${PRH}?${encode({ name: n })}`)).companies.map(fromFinland), byNumber: async (n) => (await getJson<any>(`${PRH}?${encode({ businessId: n.replace(/^(\d{7})-?(\d)$/, '$1-$2') })}`)).companies.map(fromFinland) },
  IE: { name: 'Companies Registration Office (Ireland)', page: 'https://opendata.cro.ie', isNumber: /^\d{2,7}$/, search: async (n) => (await getJson<any>(`${CRO}&${encode({ q: JSON.stringify({ company_name: bare(n) }), limit: '100' })}`)).result.records.map(fromIreland), byNumber: async (n) => (await getJson<any>(`${CRO}&${encode({ filters: JSON.stringify({ company_num: Number(n) }) })}`)).result.records.map(fromIreland) },
};

/** Words a company often adds to the name people call it by. */
const EXTRA = new Set('the group holding holdings enterprises international global worldwide of and australian'.split(' '));
/** 4 is the same name, 3 a former name, 2 the same apart from words like "Group", 1 a longer name that starts the same way. */
function closeness(asked: string, e: Entry): number {
  if ([e.legal_name, ...e.also].some((n) => sameCompany(asked, n))) return 4;
  if (e.former.some((n) => sameCompany(asked, n))) return 3;
  const place = new Set([...norm(countryByCode(e.country)?.name ?? '').split(' '), ...norm(e.region ? regionName(e.region) ?? '' : '').split(' ')]);
  const strip = (n: string) => parts(n).core.filter((w) => !EXTRA.has(w) && !place.has(w)).join('');
  if (strip(asked) && strip(asked) === strip(e.legal_name)) return 2;
  const [a, b] = [parts(asked).core, parts(e.legal_name).core];
  return a.every((w, i) => b[i] === w) ? 1 : 0;
}

const tidyNumber = (s: string) => s.replace(/^(?:company|registration|registered|reg|org|organisation|business)?\s*(?:number|no|nr|id|abn|acn|siren|siret|ičo|ico|lei)?\s*[.:#]*\s*/i, '').trim();
const LEI = /^[0-9A-Z]{18}\d{2}$/i;
const looksLikeNumber = (s: string) => /^[A-Z]{0,4}[\s-]?\d[\d\s./-]{3,}[A-Z]?$/i.test(s);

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
const the = (place: string) => (/^(United|Netherlands|Philippines|Bahamas|Maldives|Gambia|Isle|Cayman|British|Marshall|Faroe|Dominican|Central)/.test(place) ? `the ${place}` : place);
const placeName = (e: Entry) => { const c = countryByCode(e.country)?.name ?? e.country; const r = e.region && regionName(e.region); return r ? `${r}, ${c}` : c; };

export const company: Service = {
  id: 'company',
  intent: 'CORPORATE_REGISTRY_LOOKUP_GENERAL',
  title: 'Last Mile Company Register Lookup',
  description: 'Says whether a company is active, with its registered legal name, number, address and start date. Reads the national registers of Norway, France, Czechia, Finland and Ireland, and the global LEI register for every other country. Finds companies by legal name, short name, former name, company number or LEI.',
  params: [
    { name: 'company', type: 'string', required: true, description: 'Company name, company number or LEI, such as Equinor ASA.', aliases: ['name', 'company_name', 'legal_name', 'entity', 'company_number', 'registration_id', 'lei', 'query', 'q'] },
    { name: 'jurisdiction', type: 'string', required: false, description: 'Country, US state or Canadian province of registration, such as Norway or Delaware.', aliases: ['country', 'state', 'country_code', 'location'] },
  ],
  example: { company: 'Equinor ASA', jurisdiction: 'Norway' },
  mapping: { input: { company: { from: 'company' }, jurisdiction: { from: 'jurisdiction' } }, output: Object.fromEntries(['legal_name', 'registration_id', 'active', 'jurisdiction', 'registered_address', 'incorporated'].map((f) => [f, { path: f }])) },
  async run(q) {
    const place = readPlace(q.jurisdiction);
    const inside = [...q.company.matchAll(/\(([^)]{3,})\)/g)].map((m) => m[1].trim());
    const outside = q.company.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    // "Kraken (Payward, Inc.)" is two names, and "Statoil (UK) Limited" is one.
    const names = [...new Set([q.company, ...inside.filter((x) => parts(x).forms || LEI.test(x) || looksLikeNumber(tidyNumber(x))), ...(inside.length ? [outside] : [])])].filter((n) => parts(n).core.length);
    if (!names.length) throw new BadInput(`"${q.company}" is not a company name. Send something like Equinor ASA.`);
    const id = names.map(tidyNumber).find((n) => LEI.test(n) || looksLikeNumber(n));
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
    const best = (entries: Entry[]) => {
      const seen = new Set<string>();
      return entries.filter((e) => !seen.has(e.registration_id + e.legal_name) && seen.add(e.registration_id + e.legal_name))
        .map((e) => ({ e, near: id && !LEI.test(id) ? 4 : Math.max(...names.map((n) => closeness(n, e))) }))
        .sort((a, b) => b.near - a.near || Number(b.e.region === place.region) - Number(a.e.region === place.region) || Number(b.e.active) - Number(a.e.active) || parts(a.e.legal_name).core.length - parts(b.e.legal_name).core.length);
    };

    if (national && !(id && LEI.test(id))) {
      try {
        rows = await from(national.name, national.page, q.company, async () => (id && national.isNumber.test(digits) ? national.byNumber(digits) : (await Promise.all(names.map((n) => national.search(n)))).flat()));
      } catch (e) {
        console.warn(`source failed: ${national.name}: ${(e as Error).message}`);
        limits.push(`${national.name} could not be reached just now, so the global LEI register was used instead.`);
      }
    }
    let ranked = best(rows);
    let elsewhere: Entry[] = [];
    if (!ranked.length || ranked[0].near < 2) {
      const where: Record<string, string> = place.country ? { 'entity.legalAddress.country': place.country } : {};
      const kept = { ranked, source };
      try {
        const spaced = (n: string) => n.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3').replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4');
        rows = await from('GLEIF global LEI register', 'https://search.gleif.org', `${q.company} ${place.country}`, async () => (await Promise.all(
          id && LEI.test(id) ? [askGleif({ lei: id.toUpperCase() })]
            : id ? [...new Set([id, digits, spaced(digits), digits.padStart(8, '0')])].map((n) => askGleif({ 'entity.registeredAs': n, ...where }))
              : [...new Set(names.map(bare))].map((n) => askGleif({ 'entity.names': n, ...where })))).flat());
        ranked = best(rows);
        if (id && LEI.test(id)) ranked = ranked.map((r) => ({ ...r, near: 4 }));
        if (!id && (!ranked.length || ranked[0].near < 2)) {
          const first = [...new Set(names.map((n) => bare(n).split(' ')[0]))].filter((w) => w.length > 3 && !names.some((n) => bare(n) === w));
          const [wider, abroad] = await Promise.all([Promise.all(first.map((w) => askGleif({ 'entity.names': w, ...where }))).then((x) => x.flat(), () => []), place.country ? Promise.all(names.map((n) => askGleif({ 'entity.names': bare(n) }))).then((x) => x.flat(), () => []) : []]);
          ranked = best([...rows, ...wider]);
          elsewhere = best(abroad.filter((e) => e.country !== place.country)).filter((r) => r.near >= 1).slice(0, 3).map((r) => r.e);
        }
        if (kept.ranked[0]?.near >= 1 && !(ranked[0]?.near > kept.ranked[0].near)) ({ ranked, source } = kept);
      } catch (e) {
        console.warn(`source failed: GLEIF: ${(e as Error).message}`);
        if (!reached) throw new SourcesDown('The company registers could not be reached just now. Try again shortly.');
      }
    }

    const near = ranked[0]?.near ?? 0;
    const starts = ranked.filter((r) => r.near === 1);
    const found = near >= 2 || (near === 1 && starts.length === 1) ? ranked[0].e : undefined;
    const isGleif = source!.name.startsWith('GLEIF');
    if (isGleif) limits.push('The global LEI register lists only companies that hold a Legal Entity Identifier, so most small companies are missing from it.');
    const asked = q.company, there = place.country ? ` in ${place.region ? `${regionName(place.region)}, ` : ''}${place.region ? countryByCode(place.country)!.name : the(countryByCode(place.country)!.name)}` : '';
    if (place.unread) limits.push(`"${q.jurisdiction}" was not recognised as a country or state, so every country was searched.`);

    if (!found) {
      const similar = ranked.filter((r) => r.near === 1 || (names.some((n) => { const words = parts(r.e.legal_name).core; return parts(n).core.every((w) => words.includes(w)); }))).slice(0, 5).map((r) => r.e);
      return {
        fields: { found: false, ...(similar.length ? { similar: similar.map((e) => ({ legal_name: e.legal_name, registration_id: e.registration_id, active: e.active })) } : {}), ...(elsewhere.length ? { registered_elsewhere: elsewhere.map((e) => ({ legal_name: e.legal_name, registration_id: e.registration_id, jurisdiction: placeName(e), active: e.active })) } : {}) },
        answer: `No company ${id ? 'with the number' : 'called'} ${asked} was found${there} in ${isGleif ? 'the global LEI register' : source!.name}. This does not show that it does not exist${isGleif ? ', because that register lists only companies that hold an LEI' : ''}.${similar.length ? ` Similar names${there}: ${similar.map((e) => e.legal_name).join('; ')}. Send the full legal name to check one.` : ''}${elsewhere.length ? ` Registered elsewhere: ${elsewhere.map((e) => `${e.legal_name} (${placeName(e)})`).join('; ')}.` : ''}`,
        as_of: source!.read_at, sources: [source!], limits,
      };
    }

    const twins = near === 4 && !id ? ranked.filter((r) => r.near === 4).length : 1;
    const former = near === 3 ? found.former.find((n) => names.some((x) => sameCompany(x, n))) : undefined;
    const notes = [
      found.caution ?? '',
      former ? `It was formerly ${former}. Another company may have used a similar name, so check the number.` : '',
      near <= 2 ? `This is the closest registered name to "${asked}"; there is no exact match.` : '',
      twins > 1 ? `${twins} companies in this register share the name; this is the ${found.active ? 'first active one' : 'first one'} listed.` : '',
      place.region && found.region !== place.region ? `It is registered in ${placeName(found)}, not in ${regionName(place.region)}.` : '',
    ].filter(Boolean);
    const others = near < 4 ? ranked.slice(1).filter((r) => r.near >= 1).slice(0, 4).map((r) => r.e.legal_name) : [];
    return {
      fields: {
        legal_name: found.legal_name, registration_id: found.registration_id, active: found.active, register_status: found.status, jurisdiction: placeName(found),
        ...(found.address ? { registered_address: found.address } : {}), ...(found.incorporated ? { incorporated: found.incorporated } : {}), ...(found.ended ? { ended: found.ended } : {}), ...(found.lei ? { lei: found.lei } : {}),
        name_match: near === 4 ? 'exact' : near === 3 ? 'former name' : 'closest', ...(former ? { former_name: former } : {}), ...(twins > 1 ? { same_name_count: twins } : {}), ...(others.length ? { other_close_names: others } : {}),
      },
      answer: `${found.active ? `Yes, ${found.legal_name} is active` : `No, ${found.legal_name} is not active (${found.status}${found.ended ? `, ${found.ended}` : ''})`} according to ${isGleif ? 'the global LEI register' : source!.name}. Its registration number is ${found.registration_id} in ${the(placeName(found))}${found.address ? `, its registered address is ${found.address}` : ''}${found.incorporated ? `, and it was registered on ${found.incorporated}` : ''}.${notes.length ? ` ${notes.join(' ')}` : ''}`,
      as_of: source!.read_at, sources: [source!], limits,
    };
  },
};
