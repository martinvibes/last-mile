import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, vetted, solanaMarket } from '../src/kit/boss-tools.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', SOL = 'So11111111111111111111111111111111111111112', BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
/** A pool where bigger trades get a worse rate: `rate` out per unit in, less `loss` for the big one. */
const jup = (rate: number, loss = 0) => (_: unknown, url: string) => {
  const amount = Number(new URL(url).searchParams.get('amount'));
  return { inAmount: String(amount), outAmount: String(Math.round(amount * rate * (amount >= 5e9 ? 1 - loss : 1))), priceImpactPct: '0', routePlan: [{ swapInfo: { label: 'Orca' } }, { swapInfo: { label: 'Raydium' } }, { swapInfo: { label: 'Orca' } }] };
};
const asset = (over = {}) => (_: unknown, url: string) => { const id = new URL(url).searchParams.get('query'); return [{ id: 'other', symbol: 'FAKE' }, { id, symbol: id === USDC ? 'USDC' : 'BONK', name: 'x', decimals: id === USDC ? 6 : 5, holderCount: 5248202, audit: { topHoldersPercentage: 26.18 }, totalSupply: 7877154939.87, usdPrice: 1, ...over }]; };
const ray = (out: number) => ({ success: true, data: { outputAmount: String(out), priceImpactPct: 0.07 } });

test('a quote gives what comes out, where, and how much the size moves the price', async (t) => {
  const calls = stubFetch(t, { 'jup.ag/swap': jup(16.56, 0.012), 'datapi.jup.ag': asset(), 'raydium.io': ray(165.5e9) });
  const r = await solanaMarket({ mint: USDC, amount_usd: '10,000' });
  assert.equal(r.fields.sells, '10,000 USDC');
  assert.equal(r.fields.receives, `${(10000 * 16.56 * 0.988 / 1000).toFixed(6).replace(/0+$/, '')} SOL`);
  assert.equal(r.fields.price_impact_percent, 1.2);
  assert.deepEqual(r.fields.venues, ['Orca', 'Raydium']);
  assert.equal(r.fields.raydium_receives, '165.5 SOL');
  assert.equal(r.fields.holders, 5248202);
  assert.match(r.answer, /1\.2%/);
  assert.match(r.answer, /a quote, not a trade/i);
  assert.match(r.answer, /26\.18%.*Jupiter's own figure/);
  assert.ok(r.as_of && r.sources.length === 3 && r.sources.every((s) => s.url.startsWith('https://')));
  assert.ok(calls.some((u) => u.includes(`outputMint=${SOL}`)), 'USDC is sold for SOL');
});

test('any other token is bought with USDC', async (t) => {
  const calls = stubFetch(t, { 'jup.ag/swap': jup(100), 'datapi.jup.ag': asset(), 'raydium.io': 500 });
  const r = await solanaMarket({ mint: BONK });
  assert.ok(calls.some((u) => u.includes(`inputMint=${USDC}`) && u.includes(`outputMint=${BONK}`) && u.includes('amount=10000000000')));
  assert.equal(r.fields.receives, '10,000,000 BONK');
  assert.equal(r.fields.price_impact_percent, 0);
  assert.equal(r.fields.raydium_receives, undefined);
});

test('when Jupiter is down Raydium answers, and its own impact figure is named as such', async (t) => {
  stubFetch(t, { 'jup.ag/swap': 'down', 'datapi.jup.ag': 'down', 'raydium.io': (_: unknown, u: string) => ray(Number(new URL(u).searchParams.get('amount')) * 16.55) });
  const r = await solanaMarket({ mint: USDC });
  assert.equal(r.fields.receives, '165.5 SOL');
  assert.match(r.answer, /Raydium/);
  assert.equal(r.fields.holders, undefined);
  assert.match(r.answer, /holders could not be read/i);
});

test('no quote at all is an error, and so is something that is not a Solana token', async (t) => {
  stubFetch(t, { 'jup.ag/swap': 'down', 'datapi.jup.ag': asset(), 'raydium.io': 'down' });
  await assert.rejects(solanaMarket({ mint: USDC }), /quote/i);
  await assert.rejects(solanaMarket({ mint: '0xdAC17F958D2ee523a2206206994597C13D831ec7' }), /Solana/);
  await assert.rejects(solanaMarket({ mint: USDC, amount_usd: '-5' }), /amount/i);
});

const html = (body: string, title = 'T') => ({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: `<html><head><title>${title}</title><style>.x{color:red}</style></head><body><script>var hidden = 1</script>${body}</body></html>` });

test('a page comes back as plain text with its title', async () => {
  const r = await openPage({ url: 'https://example.com/a' }, async () => html('<h1>Fees &amp; limits</h1><p>The fee is&nbsp;5&#37;.</p><p>Second</p>', 'Our &quot;fees&quot;'));
  assert.equal(r.fields.title, 'Our "fees"');
  assert.match(r.answer, /Fees & limits\s+The fee is 5%\.\s+Second/);
  assert.doesNotMatch(r.answer, /hidden|color/);
  assert.equal(r.sources[0].url, 'https://example.com/a');
});

test('with words to find, only the places that hold them come back', async () => {
  const long = `<p>${'filler words here. '.repeat(400)}</p><p>The mint address is ${USDC}.</p><p>${'more filler text. '.repeat(400)}</p>`;
  const r = await openPage({ url: 'https://example.com/', find: 'mint address' }, async () => html(long));
  assert.match(r.answer, new RegExp(USDC));
  assert.ok(r.answer.length < 2500, String(r.answer.length));
  const none = await openPage({ url: 'https://example.com/', find: 'zebra' }, async () => html(long));
  assert.match(none.answer, /"zebra" does not appear/);
});

test('redirects are followed a few times, and every new address is checked again', async () => {
  const seen: string[] = [];
  const get = async (u: URL) => { seen.push(u.href); return u.pathname === '/a' ? { status: 301, headers: { location: '/b' }, body: '' } : html('<p>here</p>'); };
  const r = await openPage({ url: 'http://example.com/a' }, get);
  assert.deepEqual(seen, ['https://example.com/a', 'https://example.com/b']);
  assert.equal(r.sources[0].url, 'https://example.com/b');
  await assert.rejects(openPage({ url: 'https://example.com/a' }, async () => ({ status: 302, headers: { location: 'https://example.com/a' }, body: '' })), /redirect/i);
  await assert.rejects(openPage({ url: 'https://example.com/a' }, async () => ({ status: 302, headers: { location: 'https://127.0.0.1/' }, body: '' })), /public/i);
});

test('private addresses, odd ports, logins in the address and files are refused before anything is sent', async () => {
  let asked = 0;
  const get = async () => { asked++; return html('x'); };
  for (const url of ['https://127.0.0.1/', 'https://localhost/', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/', 'https://0x7f.1/', 'https://example.com:8080/', 'https://user:pass@example.com/', 'file:///etc/passwd', 'ftp://example.com/', 'nonsense']) await assert.rejects(openPage({ url }, get), Error, url);
  assert.equal(asked, 0);
  await assert.rejects(openPage({ url: 'https://example.com/x.pdf' }, async () => ({ status: 200, headers: { 'content-type': 'application/pdf' }, body: '%PDF' })), /not a page of text/i);
  await assert.rejects(openPage({ url: 'https://example.com/x' }, async () => ({ status: 404, headers: {}, body: '' })), /404/);
});

test('a name that points at a private address is never connected to', async () => {
  const look = (list: { address: string; family: number }[]) => async () => list;
  await assert.rejects(vetted('rebind.example', look([{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 }])), /not on the public internet/);
  await assert.rejects(vetted('none.example', look([])), /not on the public internet/);
  assert.deepEqual(await vetted('ok.example', look([{ address: '93.184.216.34', family: 4 }])), { address: '93.184.216.34', family: 4 });
});

test('a page built to be slow is read in one pass, and a title is kept short', async () => {
  const page = (body: string) => async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body });
  for (const piece of ['<', '<!--', '<script ', '<script>', '<title>', '<head ', '<svg><', '</', '&#']) {
    const t = performance.now();
    await openPage({ url: 'https://example.com/' }, page(piece.repeat(1_000_000 / piece.length))).catch(() => {});
    assert.ok(performance.now() - t < 1000, `${piece}: ${Math.round(performance.now() - t)} ms`);
  }
  const r = await openPage({ url: 'https://example.com/' }, page(`<title>${'word '.repeat(50_000)}</title><p>hi</p>`));
  assert.ok(String(r.fields.title).length <= 200);
  assert.ok(r.sources[0].name.length <= 200);
});

test('what a page hides is left out, and a plain "less than" is not a tag', async () => {
  const body = '<head><title>T</title><style>p{color:red}</style></head><header>Top</header><!-- secret --><SCRIPT type="x">if (a < b) hide()</SCRIPT ><svg/><p>5 < 6 and 7 > 2</p><noscript>no</noscript><template>t</template><p>İstanbul &amp; more</p>';
  const r = await openPage({ url: 'https://example.com/' }, async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body }));
  assert.equal(r.answer, 'Top 5 < 6 and 7 > 2\nİstanbul & more');
  assert.equal(r.fields.title, 'T');
});
