import { norm } from './text.ts';

const US = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming';
const CA = 'AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|NT Northwest Territories|NU Nunavut|YT Yukon';
const names = new Map<string, string>([['US', US], ['CA', CA]].flatMap(([c, all]) => all.split('|').map((x): [string, string] => [`${c}-${x.slice(0, 2)}`, x.slice(3)])));
const codes = new Map([...names].map(([code, name]) => [norm(name), code]));

/** The US state or Canadian province with this name or full code, such as "Delaware" or "US-DE". Two letters alone are left to countries. */
export const findRegion = (s: string): string | undefined => { const c = s.trim().toUpperCase(); return names.has(c) ? c : codes.get(norm(s).replace(/^state of /, '')); };
export const regionName = (code: string): string | undefined => names.get(code);
