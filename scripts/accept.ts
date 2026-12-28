// Asks a running copy 20 questions and 3 impossible ones, and compares each answer with a source the service does not use.
// Usage: node scripts/accept.ts <service|all> <address> [--save]
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { services } from '../src/services/index.ts';
import { undeclared } from '../src/services/returns.ts';

type Case = { q: Record<string, string>; ref?: string; at?: [number, number]; expect?: unknown };
type Failure = { q: Record<string, string>; status: number[]; absent: string; says: string };
type Verdict = { expected: unknown; ok: boolean };
type Check = { field: string; against: string; rule: string; prepare?(cases: Case[]): Promise<any>; judge(got: any, c: Case, ready: any): Promise<Verdict> | Verdict };

const run = promisify(execFile);
/** Reads a comparison source. Asks a second time when the first try is slow or fails. */
async function json(url: string, tries = 2): Promise<any> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`answered ${r.status}`);
    return await r.json();
  } catch (e) {
    if (tries > 1) return json(url, tries - 1);
    throw new Error(`comparison source ${new URL(url).hostname}: ${(e as Error).message}`);
  }
}
const near = (got: unknown, want: number, share: number): Verdict => ({ expected: want, ok: typeof got === 'number' && Math.abs(got - want) <= Math.abs(want) * share });

const checks: Record<string, Check> = {
  'crypto-price': {
    field: 'price_usd', against: 'CoinGecko', rule: 'within 1%',
    prepare: (cases) => json(`https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&ids=${[...new Set(cases.map((c) => c.ref))].join(',')}`),
    judge: (d, c, prices) => near(d.price_usd, prices[c.ref!].usd, 0.01),
  },
  currency: {
    field: 'converted_amount', against: 'fawazahmed0 currency-api (daily rates)', rule: 'within 0.5%',
    prepare: () => json('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json').then((b) => b.usd),
    judge: (d, c, usd) => near(d.converted_amount, (Number(c.q.amount) * usd[c.q.to_currency.toLowerCase()]) / usd[c.q.from_currency.toLowerCase()], 0.005),
  },
  cve: {
    field: 'cvss_score', against: 'Shodan CVEDB', rule: 'same v3 score, or none in both',
    judge: async (d, c) => { const m = /(\d{4})\D+(\d{4,})/.exec(c.q.cve_id)!; const v = (await json(`https://cvedb.shodan.io/cve/CVE-${m[1]}-${m[2]}`)).cvss_v3 ?? null; return { expected: v, ok: (d.cvss_score ?? null) === v }; },
  },
  temperature: {
    field: 'temperature_c', against: 'Open-Meteo', rule: 'within 2 °C at coordinates written by hand',
    prepare: (cases) => json(`https://api.open-meteo.com/v1/forecast?current=temperature_2m&latitude=${cases.map((c) => c.at![0]).join(',')}&longitude=${cases.map((c) => c.at![1]).join(',')}`).then((b) => new Map(cases.map((c, i) => [c, b[i].current.temperature_2m]))),
    judge: (d, c, m) => { const want = m.get(c); return { expected: want, ok: typeof d.temperature_c === 'number' && Math.abs(d.temperature_c - want) <= 2 }; },
  },
  ssl: {
    field: 'certificate_valid', against: 'curl on this computer', rule: 'same verdict (revoked.badssl.com: known to be revoked)',
    judge: async (d, c) => {
      if (c.expect !== undefined) return { expected: c.expect, ok: d.certificate_valid === c.expect };
      const url = c.q.host.startsWith('http') ? c.q.host : `https://${c.q.host}`;
      const curl = () => run('curl', ['-s', '-o', '/dev/null', '-m', '20', '--', url]).then(() => 0, (e) => e.code as number);
      let code = await curl();
      if (![0, 51, 60].includes(code)) code = await curl(); // the comparison itself failed, so ask once more
      const want = code === 0 ? true : code === 60 || code === 51 ? false : `curl error ${code}`;
      return { expected: want, ok: d.certificate_valid === want };
    },
  },
  dns: {
    field: 'has_record', against: 'Quad9 through dig', rule: 'same verdict',
    judge: async (d, c) => {
      const name = c.q.name.replace(/^https?:\/\//, '').replace(/\/$/, '');
      const args = /^[\d.]+$/.test(name) ? ['-x', name] : [name, c.q.record_type];
      const { stdout } = await run('dig', ['@9.9.9.9', '+noall', '+answer', '+time=4', '+tries=2', ...args]);
      const want = stdout.split('\n').some((l) => l.split(/\s+/)[3] === c.q.record_type);
      return { expected: want, ok: d.has_record === want };
    },
  },
  wallet: {
    field: 'balance', against: 'other public nodes at the same block (Tenderly, BNB Chain, PublicNode), Jupiter for Solana, and blockchain.info', rule: 'exactly the same, to the last digit (Solana and Bitcoin: within 0.1%)',
    judge: async (d, c) => {
      if (d.chain === 'Bitcoin') return near(d.balance, (await json(`https://blockchain.info/q/addressbalance/${c.q.address}`)) / 1e8, 0.001);
      if (d.chain === 'Solana') { const all = await json(`https://lite-api.jup.ag/ultra/v1/balances/${d.address}`); return near(d.balance, (all[d.token_contract ?? 'SOL'] ?? { uiAmount: 0 }).uiAmount, 0.001); }
      if (!d.token_contract) return exactly(BigInt(await node(d.chain, 'eth_getBalance', [d.address, atBlock(d.block)])), 18n, d.balance_exact);
      return exactly(await callToken(d, `0x70a08231${d.address.slice(2).toLowerCase().padStart(64, '0')}`), await callToken(d, '0x313ce567'), d.balance_exact);
    },
  },
  transaction: {
    field: 'block_number', against: 'other public nodes (Tenderly, BNB Chain, PublicNode)', rule: 'same block, status, sender and amount',
    judge: async (d, c) => {
      if (/solana/i.test(c.q.chain)) { const t = await node(d.chain, 'getTransaction', [c.q.tx_hash, { maxSupportedTransactionVersion: 1 }]); return { expected: t.slot, ok: d.block_number === t.slot && d.status === (t.meta.err ? 'reverted' : 'confirmed') }; }
      const [t, r] = await Promise.all([node(d.chain, 'eth_getTransactionByHash', [c.q.tx_hash]), node(d.chain, 'eth_getTransactionReceipt', [c.q.tx_hash])]);
      return { expected: Number(t.blockNumber), ok: d.block_number === Number(t.blockNumber) && d.status === (r.status === '0x0' ? 'reverted' : 'confirmed') && d.from === t.from && exactly(BigInt(t.value), 18n, d.value_exact).ok };
    },
  },
  'token-supply': {
    field: 'total_supply', against: 'other public nodes at the same block (Tenderly, BNB Chain, PublicNode, Tatum); CoinPaprika for coins without a contract, or CoinGecko when the service used CoinPaprika', rule: 'exactly the same, to the last digit (Solana and CoinPaprika: within 1%)',
    judge: async (d, c) => {
      if (c.ref) return near(d.total_supply, /CoinPaprika/.test(d.answer) ? (await json(`https://api.coingecko.com/api/v3/coins/${c.ref.split('|')[1]}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`)).market_data.total_supply : (await json(`https://api.coinpaprika.com/v1/tickers/${c.ref.split('|')[0]}`)).total_supply, 0.01);
      if (d.chain === 'Solana') return near(d.total_supply, (await node('Solana', 'getTokenSupply', [d.contract])).value.uiAmount, 0.01);
      return exactly(await callToken(d, '0x18160ddd'), await callToken(d, '0x313ce567'), d.total_supply_exact);
    },
  },
  forecast: {
    field: 'temp_max_c', against: 'Open-Meteo hourly forecast', rule: 'within 3 °C over the same hours, at coordinates written by hand',
    judge: async (d, c) => {
      const h = (await json(`https://api.open-meteo.com/v1/forecast?hourly=temperature_2m&timeformat=unixtime&forecast_days=12&latitude=${c.at![0]}&longitude=${c.at![1]}`)).hourly;
      const [from, to] = d.when.split(' to ').map((x: string) => Date.parse(x) / 1000);
      const want = Math.max(...h.temperature_2m.filter((_: number, i: number) => h.time[i] >= from && h.time[i] <= to));
      return { expected: want, ok: typeof d.temp_max_c === 'number' && Math.abs(d.temp_max_c - want) <= 3 };
    },
  },
  sanctions: {
    field: 'matched', against: "answers fixed by hand, and OFAC's own live search page for each US match", rule: "same verdict, and OFAC's page for our reference number shows the name asked for",
    judge: async (d, c) => {
      const us = d.matches.find((m: any) => /SDN\)|non-SDN/.test(m.list));
      if (!c.expect || !us) return { expected: c.expect, ok: d.matched === c.expect };
      const page = (await (await fetch(`https://sanctionssearch.ofac.treas.gov/Details.aspx?id=${us.reference}`, { signal: AbortSignal.timeout(25_000) })).text()).toLowerCase();
      const word = us.name.toLowerCase().split(/[^a-z]+/).sort((a: string, b: string) => b.length - a.length)[0];
      return { expected: `${c.expect}, with "${word}" on OFAC's page ${us.reference}`, ok: d.matched === c.expect && page.includes(word) };
    },
  },
  vendor: {
    field: 'valid', against: "the Commission's separate SOAP service", rule: 'same verdict and same registered name; if the national register is down for both, no verdict',
    judge: async (d, c) => {
      const [, country, number] = /^(..)(.*)$/.exec(c.q.vat_number.replace(/\W/g, '').replace(/^GR/, 'EL'))!;
      const ask = async () => (await fetch('https://ec.europa.eu/taxation_customs/vies/services/checkVatService', { method: 'POST', headers: { 'content-type': 'text/xml' }, body: `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:u="urn:ec.europa.eu:taxud:vies:services:checkVat:types"><soapenv:Body><u:checkVat><u:countryCode>${country}</u:countryCode><u:vatNumber>${number}</u:vatNumber></u:checkVat></soapenv:Body></soapenv:Envelope>`, signal: AbortSignal.timeout(20_000) })).text();
      let xml = await ask();
      if (/faultstring/.test(xml)) xml = await ask();
      const valid = /<ns2:valid>(\w+)</.exec(xml)?.[1];
      const name = /<ns2:name>([^<]*)</.exec(xml)?.[1]?.replace(/&amp;/g, '&').replace(/\|\|/g, ' / ').replace(/\s+/g, ' ').trim();
      if (!valid) return { expected: `no verdict: ${/<faultstring>([^<]*)/.exec(xml)?.[1]}`, ok: d.valid === undefined };
      return { expected: `${valid}${name && name !== '---' ? `, ${name}` : ''}`, ok: String(d.valid) === valid && (d.registered_name ?? '---') === (name || '---') };
    },
  },
  'contract-audit': {
    field: 'found', against: 'SmartBugs Curated (faults labelled by researchers, contracts kept aside while the rules were written) and GoPlus token security', rule: 'code: a finding of the labelled kind within 3 lines of the label; tokens: same answer to "can new tokens be made"',
    judge: async (d, c) => {
      if (c.q.source) {
        const { category, lines } = c.expect as { category: string; lines: number[] };
        const found = d.findings.filter((f: any) => FAULTS[category].test(f.id) && lines.some((l) => Math.abs(l - f.line) <= 3));
        d.found = d.findings.map((f: any) => `${f.id} line ${f.line}`).join(', ');
        return { expected: `${category} at line ${lines.join(', ')} (${c.ref})`, ok: found.length > 0 };
      }
      const solana = c.q.chain === 'Solana';
      const [r] = Object.values((await json(`https://api.gopluslabs.io/api/v1/${solana ? 'solana/token_security' : `token_security/${c.q.chain === 'Ethereum' ? 1 : 56}`}?contract_addresses=${c.q.contract}`)).result) as any[];
      const theirs = solana ? r.mintable.status === '1' : r.is_mintable === '1';
      const ours = d.powers.some((p: any) => p.power === 'mint') && d.ownership !== 'given up';
      d.found = `can mint: ${ours}`;
      return { expected: `can mint: ${theirs}`, ok: ours === theirs };
    },
  },
  'email-security': {
    field: 'lookup_ok', against: 'Quad9 through dig', rule: 'same answer code, and the same DMARC policy where we found one',
    judge: async (d, c) => {
      const dig = async (name: string, type: string) => (await run('dig', ['@9.9.9.9', '+noall', '+comments', '+answer', '+time=4', '+tries=2', name, type])).stdout;
      const type = c.q.record_type === 'DMARC' || c.q.record_type === 'SPF' ? 'TXT' : c.q.record_type, domain = c.q.domain.replace(/^.*@/, '');
      const status = /status: (\w+)/.exec(await dig(c.q.record_type === 'DMARC' ? `_dmarc.${domain}` : domain, type))?.[1];
      const policy = d.dmarc ? /\bp\s*=\s*(\w+)/i.exec(await dig(d.dmarc.found_at, 'TXT'))?.[1]?.toLowerCase() : undefined;
      return { expected: `${status}${policy ? `, p=${policy}` : ''}`, ok: d.lookup_ok === (status === 'NOERROR') && (!d.dmarc || /\bsp\s*=/i.test(d.dmarc.record) || d.dmarc.policy === policy) };
    },
  },
  'vuln-triage': {
    field: 'cvss_base_score', against: 'Shodan CVEDB', rule: 'same v3 score and same answer on the CISA known-exploited list',
    judge: async (d, c) => { const m = /(\d{4})\D+(\d{4,})/.exec(c.q.cve_id)!; const v = await json(`https://cvedb.shodan.io/cve/CVE-${m[1]}-${m[2]}`); return { expected: `${v.cvss_v3}, known exploited: ${v.kev}`, ok: (d.cvss_base_score ?? null) === (v.cvss_v3 ?? null) && d.in_cisa_kev === v.kev }; },
  },
  validator: {
    field: 'effective_balance', against: "QuickNode's public beacon node", rule: 'same effective balance in gwei, same status and same slashing record',
    judge: async (d, c) => { const v = (await json(`https://docs-demo.quiknode.pro/eth/v1/beacon/states/head/validators/${c.q.validator_index}`, 3)).data; return { expected: `${v.validator.effective_balance}, ${v.status}`, ok: d.effective_balance === Number(v.validator.effective_balance) && d.status === v.status && d.slashed === v.validator.slashed }; },
  },
  company: {
    field: 'active', against: 'Companies House (UK), the Australian Business Register, the global LEI register for national answers, and answers fixed by hand', rule: 'same verdict, and the other register holds the same number under the same name',
    judge: async (d, c) => {
      const right = d.active === c.expect;
      if (!c.ref) return { expected: c.expect, ok: right };
      const word = d.legal_name.toLowerCase().split(/[^\p{L}]+/u).sort((a: string, b: string) => b.length - a.length)[0];
      const page = async (url: string) => (await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text()).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
      if (c.ref === 'uk') { const status = /Company status\s+([A-Z][a-z]+)/.exec(await page(`https://find-and-update.company-information.service.gov.uk/company/${d.registration_id}`))?.[1]; return { expected: `${c.expect}, Companies House says ${status}`, ok: right && (status === 'Active') === c.expect }; }
      if (c.ref.startsWith('abr:')) { const acn = c.ref.slice(4), t = await page(`https://abr.business.gov.au/ABN/View?id=${acn}`); return { expected: `${c.expect}, ACN ${acn}`, ok: right && d.registration_id.replace(/\D/g, '') === acn && /ABN status: Active/.test(t) === c.expect && t.toLowerCase().includes(word) }; }
      const same = await Promise.all([d.registration_id, d.registration_id.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3')].map((n: string) => json(`https://api.gleif.org/api/v1/lei-records?filter%5Bentity.registeredAs%5D=${encodeURIComponent(n)}`).then((b) => b.data)));
      const e = same.flat().map((x: any) => x.attributes.entity).find((x: any) => x.legalName.name.toLowerCase().includes(word));
      return { expected: `${c.expect}, LEI register: ${e?.legalName.name} ${e?.status}`, ok: right && (e?.status === 'ACTIVE') === c.expect };
    },
  },
  invoice: {
    field: 'reconciled', against: 'answers worked out by hand', rule: 'same verdict and the same difference to the cent',
    judge: (d, c) => { const [yes, by] = c.expect as [boolean, number | null]; return { expected: `${yes}, ${by}`, ok: d.reconciled === yes && (d.discrepancy ?? null) === by }; },
  },
  'purchase-order': {
    field: 'verified', against: "the US government's separate procurement feed (FPDS), and answers fixed by hand", rule: 'same verdict; for US orders, FPDS names the same vendor and the same total committed',
    judge: async (d, c) => {
      const right = d.verified === c.expect;
      if (c.ref !== 'fpds') return { expected: c.expect, ok: right };
      const feed = await (await fetch(`https://www.fpds.gov/ezsearch/FEEDS/ATOM?FEEDNAME=PUBLIC&q=${encodeURIComponent(`PIID:"${c.q.po_number}"`)}`, { signal: AbortSignal.timeout(25_000) })).text();
      const entries = feed.split('<entry>').slice(1).filter((e) => e.includes(`PIID>${c.q.po_number}<`));
      const total = entries.reduce((a, e) => a + Number(/<ns1:obligatedAmount>([^<]*)</.exec(e)?.[1] ?? 0), 0);
      const vendor = /<ns1:vendorName>([^<]*)</.exec(entries[0] ?? '')?.[1];
      return { expected: `${c.expect}, FPDS: ${vendor}, ${total.toFixed(2)} USD`, ok: right && Math.abs(d.amount - total) < 0.01 && d.vendor.split(/\W/)[0].toUpperCase() === vendor?.split(/\W/)[0].toUpperCase() };
    },
  },
  'task-boss': {
    field: 'status', against: 'answers fixed by hand', rule: 'the finished output holds every fixed value, and the status is honest about what was done',
    judge: (d, c) => { const [status, parts] = c.expect as [string, string[]]; const text = `${d.result ?? ''}`.trim(); return { expected: `${status}: ${parts.join(' and ')}`, ok: (status === 'completed' ? d.status === status : d.status !== 'completed') && parts.every((p) => new RegExp(p, 'i').test(status === 'completed' ? text : d.answer)) && d.brief.length <= 80 }; },
  },
  'task-check': {
    field: 'verdict', against: 'verdicts fixed by hand', rule: 'same verdict',
    judge: (d, c) => ({ expected: c.expect, ok: d.verdict === c.expect }),
  },
  unemployment: {
    field: 'rate_pct', against: "World Bank's live service", rule: 'same to 0.001',
    judge: async (d, c) => {
      const rows = (await json(`https://api.worldbank.org/v2/country/${c.ref}/indicator/SL.UEM.TOTL.ZS?format=json&${c.q.year ? `date=${c.q.year}` : 'mrnev=1'}`))[1];
      return { expected: rows[0].value, ok: Math.abs(d.rate_pct - rows[0].value) <= 0.001 };
    },
  },
};

/** Which of our findings count as each label. */
const FAULTS: Record<string, RegExp> = { reentrancy: /^reentrancy$/, access_control: /^(open-|tx-origin|array-length|no-visibility)/, unchecked_low_level_calls: /^unchecked-call$/, arithmetic: /^overflow$/, bad_randomness: /^weak-random$/, denial_of_service: /^(loop-|blocked-refund)/ };

/** Nodes the services never use, asked with calls written out by hand. */
const OTHER_NODES: Record<string, string> = { Ethereum: 'mainnet', Base: 'base', 'OP Mainnet': 'optimism', Polygon: 'polygon', 'Ethereum Sepolia': 'sepolia', 'Avalanche C-Chain': 'avalanche' };
async function node(chain: string, method: string, params: unknown[], tries = 4): Promise<any> {
  const url = OTHER_NODES[chain] ? `https://${OTHER_NODES[chain]}.gateway.tenderly.co` : chain === 'BNB Smart Chain' ? 'https://bsc-dataseed1.binance.org' : chain === 'Solana' ? 'https://solana-mainnet.gateway.tatum.io' : chain === 'Solana devnet' ? 'https://api.devnet.solana.com' : '';
  if (!url) throw new Error(`no comparison node for ${chain}`);
  try {
    const r: any = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) })).json();
    if (r.error) throw new Error(r.error.message);
    return r.result;
  } catch (e) { if (tries > 1) { await new Promise((ok) => setTimeout(ok, 2500)); return node(chain, method, params, tries - 1); } throw new Error(`comparison node for ${chain}: ${(e as Error).message}`); }
}
const atBlock = (n: number) => `0x${n.toString(16)}`;
const callToken = async (d: any, data: string): Promise<bigint> => BigInt(await node(d.chain, 'eth_call', [{ to: d.token_contract ?? d.contract, data }, atBlock(d.block)]));
/** Compares exact amounts: the raw number from the other node against the digits we printed. */
const exactly = (raw: bigint, decimals: bigint, said: string): Verdict => {
  const [whole, part = ''] = String(said).split('.');
  return { expected: `${raw} units with ${decimals} decimals`, ok: BigInt(whole + part.padEnd(Number(decimals), '0')) === raw };
};

async function ask(base: string, id: string, q: Record<string, string>) {
  const t = performance.now();
  const signal = AbortSignal.timeout(60_000);
  const r = q.source || services.find((s) => s.id === id)?.method === 'POST' && !q.contract ? await fetch(`${base}/v1/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q), signal }) : await fetch(`${base}/v1/${id}?${new URLSearchParams(q)}`, { signal });
  const body: any = await r.json();
  return { status: r.status, body, ms: Math.round(performance.now() - t) };
}

/** Runs a few at a time, so free sources are not flooded. */
async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

async function accept(id: string, base: string) {
  const { cases, failures }: { cases: Case[]; failures: Failure[] } = JSON.parse(readFileSync(`cases/${id}.json`, 'utf8'));
  const check = checks[id];
  const ready = await check.prepare?.(cases);
  const answers = await pool(cases, 5, async (c) => {
    try {
      const a = await ask(base, id, c.q);
      if (a.status !== 200) return { question: c.q, status: a.status, pass: false, ms: a.ms, answer: a.body.error ?? a.body.answer };
      const extra = undeclared(id, a.body);
      if (extra.length) return { question: c.q, pass: false, ms: a.ms, problem: `fields missing from the setup file: ${extra.join(', ')}` };
      const v = await check.judge(a.body, c, ready);
      return { question: c.q, status: a.status, got: a.body[check.field] ?? null, expected: v.expected, pass: a.status === 200 && v.ok && Boolean(a.body.answer), ms: a.ms, answer: a.body.answer ?? a.body.error };
    } catch (e) { return { question: c.q, pass: false, ms: 0, problem: (e as Error).message }; }
  });
  const refused = await pool(failures, 3, async (f) => {
    const a = await ask(base, id, f.q);
    const text = a.body.answer ?? a.body.error ?? '';
    return { question: f.q, status: a.status, said: text, pass: f.status.includes(a.status) && !(f.absent in a.body) && new RegExp(f.says, 'i').test(text) };
  });
  const right = answers.filter((a) => a.pass).length;
  const refusedRight = refused.filter((a) => a.pass).length;
  const times = answers.map((a) => a.ms).sort((x, y) => x - y);
  return { service: id, address: base, tested_at: new Date().toISOString(), compared_with: check.against, rule: check.rule, right, of: cases.length, impossible_questions_right: refusedRight, impossible_questions: failures.length, pass: right >= 17 && refusedRight === failures.length, median_ms: times[10], slowest_ms: times.at(-1), answers, refused };
}

const [which, address, save] = process.argv.slice(2);
if (!which || !address) { console.error('Usage: node scripts/accept.ts <service|all> <address> [--save]'); process.exit(2); }
const ids = which === 'all' ? services.map((s) => s.id) : [which];
const results = await Promise.all(ids.map((id) => accept(id, address.replace(/\/$/, ''))));
for (const r of results) {
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.service}: ${r.right}/${r.of}, impossible ${r.impossible_questions_right}/${r.impossible_questions}, median ${r.median_ms} ms, slowest ${r.slowest_ms} ms (against ${r.compared_with})`);
  for (const a of [...r.answers, ...r.refused].filter((x) => !x.pass)) console.log('   ', JSON.stringify(a).slice(0, 400));
  if (save === '--save') writeFileSync(`evidence/${r.tested_at.slice(0, 10)}-${r.service}.json`, JSON.stringify(r, null, 1) + '\n');
}
process.exit(results.every((r) => r.pass) ? 0 : 1);
