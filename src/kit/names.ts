import { norm } from './text.ts';

const LONG_FORMS: [RegExp, string][] = [[/\baktiengesellschaft\b/g, 'ag'], [/\bgesellschaft mit beschrankter haftung\b/g, 'gmbh'], [/\b(?:public limited company)\b/g, 'plc'], [/\bdesignated activity company\b/g, 'dac'], [/\b(?:societe anonyme|sociedad anonima|sociedade anonima)\b/g, 'sa'], [/\bsocieta per azioni\b/g, 'spa'], [/\bbesloten vennootschap\b/g, 'bv'], [/\bnaamloze vennootschap\b/g, 'nv'], [/\bsocietas europaea\b/g, 'se'], [/\baktiebolag\b/g, 'ab'], [/\baktieselskab\b/g, 'as'], [/\blimited\b/g, 'ltd'], [/\bincorporated\b/g, 'inc'], [/\bcorporation\b/g, 'corp'], [/\bcompany\b/g, 'co'], [/\bproprietary\b/g, 'pty'], [/\bosakeyhtio\b/g, 'oy'], [/\bakciova spolecnost\b/g, 'as'], [/\b(?:spol )?s r o\b/g, 'sro'], [/\bs p a\b/g, 'spa'], [/\bs a\b/g, 'sa'], [/\ba s\b/g, 'as']];
const FORMS = new Set('ag gmbh plc dac sa spa bv nv se ab as ltd inc corp co llc kg srl sarl sas oy oyj aps ug lda sl kft zrt nyrt doo sro pty pte sdn bhd asa ou abp ulc lp llp lda tbk'.split(' '));
/** Splits a company name into its own words and its legal form, so "Siemens AG" equals "Siemens Aktiengesellschaft". */
export function parts(name: string): { core: string[]; forms: string } {
  let s = norm(name);
  for (const [long, short] of LONG_FORMS) s = s.replace(long, short);
  const all = s.split(' ').filter(Boolean);
  const core = all.filter((w) => !FORMS.has(w));
  return { core: core.length ? core : all, forms: core.length ? all.filter((w) => FORMS.has(w)).sort().join(' ') : '' };
}
export const sameCompany = (a: string, b: string): boolean => {
  const [x, y] = [parts(a), parts(b)];
  return x.core.join('') === y.core.join('') && (!x.forms || !y.forms || x.forms === y.forms);
};
