/** The questions a visitor can ask at the top of the front page. The page asks the live service and shows what it says. */
type Reply = Record<string, any>;
export type Question = {
  label: string;
  service: string;
  before: string;
  value: string;
  after: string;
  inputs(value: string): Record<string, string>;
  /** A few words that sum up the answer. Nothing when only the full answer is safe to show. */
  verdict(r: Reply): string | undefined;
};

const NONE = 'It won’t guess.';
const LISTS = ['US', 'UK', 'EU', 'UN'];
const and = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]);

export const questions: Question[] = [
  {
    label: 'Sanctions', service: 'sanctions', before: 'Is', value: 'Garantex', after: ' under sanctions?',
    inputs: (name) => ({ name }),
    verdict(r) {
      if (r.matched === false) return 'No, not on the US, UK, EU or UN lists.';
      if (!r.matched) return undefined;
      const on = LISTS.filter((x) => (r.lists ?? []).some((l: string) => l.startsWith(x)));
      return !String(r.answer).startsWith('Yes') ? 'Possibly. Compare the details.' : on.length ? `Yes, on the ${and(on)} list${on.length > 1 ? 's' : ''}.` : undefined;
    },
  },
  {
    label: 'Company', service: 'vendor', before: 'Is', value: 'Siemens AG', after: ' a real company?',
    inputs: (vendor) => ({ vendor }),
    verdict: ({ company_register: c }) => (c?.active && c.name_match === 'exact' ? `Yes. ${c.legal_name}, active.` : undefined),
  },
  {
    label: 'Weather', service: 'forecast', before: 'Will it rain in', value: 'Lagos', after: '?',
    inputs: (location) => ({ location, window_hours: '24' }),
    verdict(r) {
      if (typeof r.precipitation_mm !== 'number') return NONE;
      const next = `the next ${r.window_hours} hours.`;
      return r.precipitation_mm === 0 ? `No, it stays dry for ${next}` : r.temp_min_c > 3 ? `Yes, ${r.precipitation_mm} mm in ${next}` : `${r.precipitation_mm} mm of rain or snow in ${next}`;
    },
  },
  {
    label: 'Coin price', service: 'crypto-price', before: 'What is one', value: 'BTC', after: ' worth?',
    inputs: (symbol) => ({ symbol }),
    verdict: ({ price_usd: p }) => (typeof p !== 'number' ? NONE : `$${p.toLocaleString('en-US', p < 1 ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`),
  },
  {
    label: 'Vulnerability', service: 'cve', before: 'How serious is', value: 'CVE-2021-44228', after: '?',
    inputs: (cve_id) => ({ cve_id }),
    verdict: (r) => (typeof r.cvss_score === 'number' ? `${r.cvss_score} out of 10, ${String(r.severity).toLowerCase()}.` : NONE),
  },
  {
    label: 'Trick question', service: 'temperature', before: 'How warm is it in', value: 'Narnia', after: '?',
    inputs: (location) => ({ location }),
    verdict: (r) => (typeof r.temperature_c === 'number' ? `${r.temperature_c} °C` : NONE),
  },
];

/** What to tell a visitor when a question fails. Status 0 means no reply at all. */
export function problem(status: number, body: Reply | undefined): string {
  if (status === 400) return body?.error ?? 'That can’t be read. Check the spelling and ask again.';
  if (status === 429) return 'That is a lot of questions at once. Wait a minute, then ask again.';
  if (status === 503) return 'The sources did not answer just now, so there is no answer to give. Try again in a moment.';
  return 'The service could not be reached. Try again in a moment.';
}

const when = (iso: string, now: Date) => (Number.isNaN(Date.parse(iso)) ? '' : iso.slice(0, 10) === now.toISOString().slice(0, 10) ? `${iso.slice(11, 16)} UTC` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));

export function sourceLinks(r: Reply, now: Date): { name: string; url?: string; read: string }[] {
  const seen = new Set<string>();
  return (r.sources ?? []).filter((s: Reply) => !seen.has(s.name) && seen.add(s.name)).map((s: Reply) => ({ name: s.name, url: /^https:\/\//.test(s.url) ? s.url : undefined, read: when(String(s.read_at), now) }));
}
