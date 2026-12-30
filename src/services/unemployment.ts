import data from '../../data/unemployment.json' with { type: 'json' };
import { findCountry } from '../kit/countries.ts';
import { norm } from '../kit/text.ts';
import { BadInput, type Service } from '../kit/types.ts';

type Area = { name: string; rates: Record<string, number> };
const areas: Record<string, Area> = data.areas;
const CODE = 'SL.UEM.TOTL.ZS';
const regions = new Map<string, string>([['global', 'WLD'], ['worldwide', 'WLD'], ['eu', 'EUU'], ['euro zone', 'EMU'], ['eurozone', 'EMU'], ['oecd', 'OED']]);
for (const [code, a] of Object.entries(areas)) { regions.set(norm(a.name), code); regions.set(norm(code), code); }

function findArea(q: string): { code: string; name: string } | null {
  const c = findCountry(q);
  if (c) return { code: c.iso3, name: c.name };
  const code = regions.get(norm(q));
  return code ? { code, name: areas[code].name } : null;
}

const PLAIN = new Set('the a an of in for as and to what is was rate rates ratio total overall headline general national annual yearly average percentage percent pct share labour labor force workforce latest current official country indicator data figure figures statistic statistics value modeled modelled ilo estimate estimates world bank wdi'.split(' '));
/** Whether the words ask for the total rate and nothing narrower or different, such as claims, benefits, one group or a count. */
function asksTotal(what: string, country: string): boolean {
  if (!what) return true;
  const all = what.toLowerCase().replace(/\bsl\.uem\.totl\.zs\b/g, ' unemployment ').replace(/\bnational estimates?\b/g, ' nationalestimate ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');
  if (!all.some((w) => /^(?:unemploy(?:ment|ed)|jobless(?:ness)?)$/.test(w))) return false;
  const rest = all.filter((w) => !PLAIN.has(w) && !/^(?:unemploy(?:ment|ed)|jobless(?:ness)?|(?:19|20)\d\d)$/.test(w));
  const own = norm(country).split(' '), left = rest.filter((w) => !own.includes(norm(w)));
  return !left.length || findArea(rest.join(' '))?.code === findArea(country)?.code && !!findArea(country);
}

export const unemployment: Service = {
  id: 'unemployment',
  intent: 'MACRO_ECONOMIC_INDICATOR_GENERAL',
  title: 'Last Mile Unemployment Rate',
  description: 'Unemployment rate by country and year, as a percentage of the labour force, from the World Bank (indicator SL.UEM.TOTL.ZS, ILO modelled estimate).',
  params: [
    { name: 'indicator', type: 'string', required: false, description: 'Only "unemployment rate" is covered.', aliases: ['metric', 'series'] },
    { name: 'country', type: 'string', required: true, description: 'Country name or two- or three-letter code. World and regional totals also work.', aliases: ['country_name', 'country_code', 'location', 'query', 'q'] },
    { name: 'year', type: 'integer', required: false, description: 'Year, such as 2020. Leave out for the latest.', aliases: ['date', 'period'] },
  ],
  example: { indicator: 'unemployment rate', country: 'Nigeria', year: '2024' },
  mapping: {
    input: { indicator: { from: 'indicator' }, country: { from: 'country' }, year: { from: 'year' } },
    output: { rate_pct: { path: 'rate_pct' } },
  },
  async run(q) {
    const sources = [{ name: 'World Bank, World Development Indicators', url: `https://data.worldbank.org/indicator/${CODE}`, read_at: data.read_at, note: `World Bank update of ${data.updated}. CC BY 4.0` }];
    const as_of = data.updated;
    const none = (answer: string, fields: Record<string, unknown> = {}) => ({ fields: { country: q.country, ...fields }, answer, as_of, sources });

    const what = (q.indicator ?? '').trim();
    if (!asksTotal(what, q.country)) return none(`"${what}" is not covered. This service gives only the total unemployment rate (World Bank ${CODE}).`);

    const area = findArea(q.country);
    if (!area) return none(`No country called "${q.country}" was found, so no rate is given. Send a country name or code.`);
    const rates = areas[area.code]?.rates ?? {};
    const years = Object.keys(rates).map(Number).sort((a, b) => a - b);
    const known = { country: area.name, country_code: area.code, indicator: 'unemployment, total (% of total labour force, ILO modelled estimate)', series_code: CODE };
    if (!years.length) return none(`The World Bank publishes no unemployment rate for ${area.name}, so none is given.`, known);

    const asked = (q.year ?? '').trim().replace(/^(\d{4})[-/](?:0?[1-9]|1[0-2]|Q[1-4])(?:[-/]\d{1,2})?$/i, '$1');
    if (asked && !/^(latest|current|now|\d{4})$/i.test(asked)) throw new BadInput(`"${asked}" is not a year. Send something like 2020, or leave it out for the latest.`);
    const year = /^\d{4}$/.test(asked) ? Number(asked) : years.at(-1)!;
    if (!(year in rates)) {
      const near = [years.findLast((y) => y < year), years.find((y) => y > year)].filter((y) => y !== undefined);
      return none(`The World Bank has no unemployment rate for ${area.name} in ${year}, so none is given. Nearest with a figure: ${near.map((y) => `${y} (${rates[y]}%)`).join(' and ')}.`, { ...known, year });
    }
    const part = /^(england|scotland|wales|northern ireland)$/.test(norm(q.country));
    return {
      fields: { rate_pct: rates[year], ...known, year },
      answer: `The unemployment rate in ${area.name} in ${year}${year === years.at(-1) ? ', the latest year published,' : ''} was ${rates[year]}% of the labour force (World Bank series ${CODE}, an ILO modelled estimate).`,
      as_of, sources,
      limits: ['National statistics offices may publish different figures because they count unemployment differently.', ...(part ? [`This is for the ${area.name} as a whole, not ${q.country.trim()} alone.`] : [])],
    };
  },
};
