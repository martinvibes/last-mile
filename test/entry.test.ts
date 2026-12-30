import { test } from 'node:test';
import assert from 'node:assert/strict';
import { services } from '../src/services/index.ts';
import { existsSync, readFileSync } from 'node:fs';
import { inventory, page, readmeTable, servicesPage, underLoad, uptime } from '../entry/inventory.ts';
import { closed, entries, message, problems } from '../entry/entry.ts';
import { signer, submit } from '../entry/send.ts';
import { paid, uses } from '../entry/uses.ts';

const contact = { contactName: 'A Person', contactEmail: 'a@example.com', discordUsername: 'aperson' };

test('every service is listed with its registration, task type, test result, sources and cost', () => {
  const rows = inventory();
  assert.deepEqual(rows.map((r) => r.id).sort(), services.map((s) => s.id).sort());
  for (const r of rows) {
    assert.match(r.registration_id, /^\d{4}$/, r.id);
    assert.ok(r.right >= 17 && r.of === 20, `${r.id} ${r.right} of ${r.of}`);
    assert.ok(r.median_ms > 0 && r.sources.length > 10, r.id);
    assert.ok(servicesPage().includes(r.intent) && servicesPage().includes(`(services/${r.id})`), r.id);
    assert.ok(r.missions.length >= 1 && r.use.length > 30 && r.limits.length >= 1, r.id);
  }
});

test('each service has a page with a request to copy, a real answer, what it refuses, its limits and its sources, and the page on disk is current', () => {
  for (const r of inventory()) {
    const p = page(r);
    for (const part of [r.intent, r.registration_id, r.slug, `/v1/${r.id}`, '"endpoint"', r.sources.slice(1), r.limits[0], `../../evidence/${r.evidence}`, `../../src/services/`]) assert.ok(p.includes(part), `${r.id}: ${part}`);
    assert.doesNotMatch(p, /undefined|\[object|NaN/, r.id);
    assert.equal(readFileSync(new URL(`../services/${r.id}/README.md`, import.meta.url), 'utf8'), p, `${r.id}: run "node entry/inventory.ts"`);
  }
});

test('the lists in README.md and SERVICES.md are current', () => {
  assert.ok(readFileSync(new URL('../README.md', import.meta.url), 'utf8').includes(readmeTable()), 'run "node entry/inventory.ts"');
  assert.equal(readFileSync(new URL('../SERVICES.md', import.meta.url), 'utf8'), servicesPage());
});

test('a reader of the README can tell what each service was compared with', () => {
  assert.match(readmeTable(), /curl, reading the same certificate/);
  assert.doesNotMatch(readmeTable(), /this computer|Fawazahmed0/);
});

test('each registration number leads to its transaction on the explorer', () => {
  for (const r of inventory()) {
    const link = `[${r.registration_id}](https://eth-sepolia.blockscout.com/tx/${r.tx})`;
    assert.match(r.tx, /^0x[0-9a-f]{64}$/, r.id);
    assert.ok(servicesPage().includes(link), `SERVICES.md: ${r.id}`);
    assert.ok(page(r).includes(link), r.id);
  }
});

test('the README gives the totals that are on record, and what it links to exists', () => {
  const t = readFileSync(new URL('../README.md', import.meta.url), 'utf8'), rows = inventory(), sum = (k: 'right' | 'of' | 'refused' | 'refusals') => rows.reduce((n, r) => n + r[k], 0), active = rows.filter((r) => r.state === 'active').length;
  assert.ok(t.includes(`${sum('right')} of ${sum('of')}`), 'questions right');
  assert.ok(t.includes(`${sum('refused')} of ${sum('refusals')}`), 'questions refused');
  assert.ok(t.includes(active === rows.length ? `All ${active} are active` : `${active} of the ${rows.length} are active`), 'services active');
  const links = [...t.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? m[2]), own = links.filter((l) => !/^https?:/.test(l));
  assert.ok(own.length > 30, `${own.length} links`);
  for (const l of own) {
    if (l.startsWith('#')) assert.ok([...t.matchAll(/^#+ (.+)$/gm)].some((h) => `#${h[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').replaceAll(' ', '-')}` === l), `no heading for ${l}`);
    else assert.ok(existsSync(new URL(`../${l.split('#')[0]}`, import.meta.url)), `no file for ${l}`);
  }
});

test('a link in the entries that does not open is found before sending', async () => {
  const all = entries(contact, 'https://example.com/demo.mp4').slice(0, 2), asked: string[] = [];
  const answer = (bad: RegExp) => (async (u: string) => { asked.push(u); if (/offline/.test(bad.source)) throw new Error('offline'); return new Response(null, { status: bad.test(u) ? 404 : 200 }); }) as unknown as typeof fetch;
  assert.deepEqual(await closed(all, answer(/nothing/)), []);
  assert.equal(new Set(asked).size, asked.length, 'each address is asked once');
  assert.deepEqual(await closed(all, answer(/demo\.mp4/)), ['https://example.com/demo.mp4 answers 404']);
  assert.match((await closed(all, answer(/offline/))).join(), /demo\.mp4 does not answer/);
});

test('there is one entry for each registered service, each with its own folder and its own words', () => {
  const all = entries(contact, 'https://example.com/demo');
  assert.deepEqual(all.map((x) => x.item).sort(), inventory().map((r) => r.registration_id).sort());
  for (const x of all) {
    assert.deepEqual(problems(x.entry), [], x.id);
    assert.ok(x.entry.githubUrl.endsWith(`/tree/main/services/${x.id}`));
    assert.match(x.entry.details.pairs, new RegExp(`^last-mile-${x.id} \\(${x.item}\\)`));
    assert.equal(x.entry.demoUrl, 'https://example.com/demo');
  }
  for (const k of ['projectName', 'howToRun', 'evidence', 'publicSummary'] as const) assert.equal(new Set(all.map((x) => x.entry[k])).size, all.length, k);
});

test('what the submission service would refuse is found before sending', () => {
  const e = entries(contact)[0].entry;
  assert.match(problems({ ...e, howToRun: 'x'.repeat(4001) }).join(), /howToRun is 4001 characters/);
  assert.match(problems({ ...e, contactEmail: '' }).join(), /contactEmail is missing/);
  assert.match(problems({ ...e, githubUrl: 'http://example.com' }).join(), /githubUrl is not an https link/);
  assert.match(problems({ ...e, missions: ['nonsense'] }).join(), /nonsense/);
});

test('the signed message names the action, the item and the account, in the order the rules give', () => {
  assert.equal(message({ action: 'submit', item: '7444', account: '0xAb', at: new Date('2027-01-01T10:00:00Z') }), 'Telegraph Hackathon S2P2\nAction: submit\nTrack: MINER\nItem: 7444\nAccount: 0xAb\nIssued: 2027-01-01T10:00:00Z');
});

test('nothing private is in the entry text', () => {
  for (const { entry: { contactName, contactEmail, discordUsername, ...rest } } of entries(contact)) assert.doesNotMatch(JSON.stringify(rest), /@|\bsk-\w/);
});

const live = entries(contact).map((x) => ({ ...x, state: 'active' }));
const ACCOUNT = '0x1111111111111111111111111111111111111111';
const backend = (reply: (n: number) => [number, unknown]) => {
  const calls: { url: string; method: string; body: any }[] = [];
  return { calls, fetch: (async (url: string, o: RequestInit) => { calls.push({ url, method: o.method!, body: JSON.parse(o.body as string) }); const [status, body] = reply(calls.length); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch };
};

test('each entry goes out with its own signed message, and is written down as soon as it is accepted', async () => {
  const all = live.slice(0, 3), b = backend((n) => (n === 2 ? [409, { message: 'already submitted' }] : [201, { id: `s${n}` }])), sent: Record<string, string> = {};
  const lines = await submit(all, { account: ACCOUNT, sign: async (m) => `signed:${m.length}`, fetch: b.fetch, sent, save: () => {}, wait: 0, now: () => new Date('2027-01-01T10:00:00Z') });
  assert.deepEqual(b.calls.map((c) => [c.method, new URL(c.url).pathname]), Array(3).fill(['POST', '/hackathon/signed/submissions']));
  assert.deepEqual(b.calls.map((c) => c.body.message.split('\n')[3]), all.map((x) => `Item: ${x.item}`));
  assert.equal(b.calls[0].body.message, `Telegraph Hackathon S2P2\nAction: submit\nTrack: MINER\nItem: ${all[0].item}\nAccount: ${ACCOUNT}\nIssued: 2027-01-01T10:00:00Z`);
  assert.equal(b.calls[0].body.signature, `signed:${b.calls[0].body.message.length}`);
  assert.equal(b.calls[0].body.projectName, all[0].entry.projectName);
  assert.deepEqual(sent, { [all[0].id]: 's1', [all[2].id]: 's3' });
  assert.match(lines[1], /already submitted/);
});

test('an entry already sent is changed, not sent twice', async () => {
  const all = live.slice(0, 2), b = backend(() => [200, { id: 'new' }]), sent: Record<string, string> = { [all[0].id]: 'old' };
  await submit(all, { account: ACCOUNT, sign: async () => 'x', fetch: b.fetch, sent, save: () => {}, wait: 0 });
  assert.deepEqual(b.calls.map((c) => [c.method, new URL(c.url).pathname, c.body.message.split('\n')[1]]), [['PATCH', '/hackathon/signed/submissions/old', 'Action: edit'], ['POST', '/hackathon/signed/submissions', 'Action: submit']]);
});

test('sending stops at the first refusal, and nothing goes out when an entry breaks a limit or the account is missing', async () => {
  const all = live.slice(0, 3), b = backend(() => [404, { message: 'No Anjoman account signs in with this wallet' }]), o = { account: ACCOUNT, sign: async () => 'x', fetch: b.fetch, sent: {}, save: () => {}, wait: 0 };
  await assert.rejects(submit(all, o), /last-mile|404.*No Anjoman account/);
  assert.equal(b.calls.length, 1);
  await assert.rejects(submit([{ ...all[0], entry: { ...all[0].entry, evidence: '' } }], o), /evidence is missing/);
  await assert.rejects(submit(all, { ...o, account: '' }), /account/);
  assert.equal(b.calls.length, 1);
});

test('the load test and the uptime record are summed up from their files, on the services page and in every entry', () => {
  const rounds = [
    { at: '2026-12-30T12:00:00.000Z', counted: true, asked: 22, ok: 22, median_ms: 900, slowest_ms: 2000 },
    { at: '2026-12-30T12:10:00.000Z', counted: false, asked: 20, ok: 0, median_ms: 9, slowest_ms: 9 },
    { at: '2026-12-31T12:00:00.000Z', counted: true, asked: 20, ok: 19, median_ms: 1100, slowest_ms: 30_000 },
  ];
  assert.equal(uptime(rounds.map((r) => JSON.stringify(r)).join('\n')), '41 of 42 questions answered in 2 rounds from 2026-12-30 12:00 to 2026-12-31 12:00 UTC. 1 more round is not counted, because the computer that asks was offline.');
  assert.match(underLoad(), /^\d+ of \d+ questions to \d+ services answered, 20 at the same time, on 2026-\d\d-\d\d\. Half came within [\d.]+ s and 95% within [\d.]+ s\.$/);
  assert.ok(servicesPage().includes(underLoad()));
  for (const { entry } of entries(contact)) { assert.ok(entry.evidence.includes(underLoad())); assert.match(entry.evidence, /questions answered in \d+ rounds?/); assert.ok(entry.evidence.length <= 4000); }
});

const call = (o: object, payments: [string, string][], extra: object = {}) => JSON.stringify({ at: '2026-12-30T11:49:29.749Z', tool: 'telegraph_ask_miner', args: { miner: 'last-mile-wallet', payload: { address: '0xab' } }, cost_usd: 0.01, reply: JSON.stringify({ answer: 'x', payments: payments.map(([miner, receipt_hash]) => ({ miner, amount_uusdc: 10_000, receipt_hash, signal_hash: '0xs', raw_result: { answer: `said by ${miner}` } })) }), ...extra, ...o });

test('paid answers are read from the logs with their receipts; an ask the ranking sent to us counts as ranked, and an answer kept from the agent does not count', () => {
  const log = [
    call({}, [['last-mile-wallet', '0x1']]),
    call({ tool: 'telegraph_ask', args: { intent: 'WALLET_BALANCE_CHECK_GENERAL', params: { address: '0xcd' } } }, [['someone-else', '0x2'], ['last-mile-wallet', '0x3']]),
    call({}, [['last-mile-wallet', '0x4']], { withheld: true }),
    call({ tool: 'telegraph_find_miners', reply: '[1,2]' }, []),
    call({ reply: 'plain text, not JSON' }, []),
  ].join('\n');
  assert.deepEqual(paid(log, 'proof/runs/CH05/with-1').map((u) => [u.slug, u.receipt, u.ranked, u.usd, u.answer]), [
    ['last-mile-wallet', '0x1', false, 0.01, 'said by last-mile-wallet'], ['someone-else', '0x2', true, 0.01, 'said by someone-else'], ['last-mile-wallet', '0x3', true, 0.01, 'said by last-mile-wallet']]);
});

test('an entry shows a paid request to its own service, with the receipt, and says whose use it was', () => {
  const seen = new Set<string>();
  for (const x of entries(contact)) {
    const own = uses(`last-mile-${x.id}`), { mcp, consumption: claim } = x.entry.details;
    if (!own.length) { assert.equal(claim, undefined, x.id); assert.match(mcp, /Not this service/, x.id); continue; }
    assert.ok(own.some((u) => mcp.includes(u.receipt)), x.id);
    assert.match(mcp, /Telegraph MCP \d+\.\d+\.\d+.*test network.*receipt 0x[0-9a-f]{64}/s, x.id);
    assert.match(claim, new RegExp(`^All of it is our own use.*${own.length} paid answer`, 's'), x.id);
    assert.ok(mcp.length <= 4000 && claim.length <= 4000, x.id);
    seen.add(mcp);
  }
  assert.ok(seen.size >= 5);
  assert.ok(uses('last-mile-wallet').length >= 8);
});

test('an entry says what it was compared with, and says it answers on Telegraph only when it does', () => {
  for (const { id, state, entry } of entries(contact)) {
    const r = inventory().find((x) => x.id === id)!;
    assert.doesNotMatch(entry.publicSummary, /source it does not use/, id);
    assert.ok(entry.publicSummary.includes(r.compared_with), id);
    if (state === 'active') assert.match(entry.publicSummary, /It answers [A-Z_]+ on Telegraph's test network as last-mile-/, id);
    else { assert.doesNotMatch(entry.publicSummary, /It answers/, id); assert.match(entry.publicSummary, /registered for [A-Z_]+ on Telegraph's test network as last-mile-\S+, and is not active there yet/, id); }
  }
});

test('nothing goes out for a service that Telegraph has not made active', async () => {
  const all = entries(contact).slice(0, 2).map((x, i) => ({ ...x, state: i ? 'pending' : 'active' })), b = backend(() => [201, { id: 's' }]);
  await assert.rejects(submit(all, { account: ACCOUNT, sign: async () => 'x', fetch: b.fetch, sent: {}, save: () => {}, wait: 0 }), (e: Error) => e.message.includes(all[1].id) && /pending, not active/.test(e.message));
  assert.equal(b.calls.length, 0);
});

test('a signature that fails never shows the key', async () => {
  const key = `0x${'5e'.repeat(32)}`;
  const sign = signer(key, async (cmd, args) => { throw new Error(`Command failed: ${cmd} ${args.join(' ')}`); });
  await assert.rejects(sign('hello'), (e: Error) => !JSON.stringify([e.message, e.stack, String(e.cause ?? '')]).includes('5e5e') && /could not sign/.test(e.message));
  assert.equal(await signer(key, async () => ({ stdout: '0xabc\n' }))('hello'), '0xabc');
});

test('the working link of every entry carries a question, so it opens an answer and not an error', () => {
  for (const x of entries({ contactName: 'a', contactEmail: 'a@b.cc', discordUsername: 'a' })) {
    const url = new URL(x.entry.accessUrl), service = services.find((s) => s.id === x.id)!;
    assert.equal(url.pathname, `/v1/${x.id}`);
    assert.deepEqual(Object.fromEntries(url.searchParams), service.example, x.id);
  }
});
