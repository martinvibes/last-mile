import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { findCoin } from '../src/kit/tokens.ts';
import { wallet } from '../src/services/wallet.ts';
import { namehash, selector } from '../src/kit/evm.ts';
import { BadInput, SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());
const V = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const hex = (n: bigint | number) => `0x${n.toString(16)}`;
const text = (s: string) => '0x' + '20'.padStart(64, '0') + s.length.toString(16).padStart(64, '0') + Buffer.from(s).toString('hex').padEnd(64, '0');
const chain = (answers: Record<string, string>, native = 0n) => rpcStub({
  eth_blockNumber: () => hex(1000), eth_getBlockByNumber: (p) => ({ number: p[0], timestamp: hex(1798329600) }), eth_getBalance: () => hex(native), eth_getCode: () => '0x60', eth_getLogs: () => [],
  eth_call: (p) => { const k = Object.keys(answers).find((s) => p[0].data.startsWith(selector(s))); if (!k) throw new Error('execution reverted'); return answers[k]; },
});

test('a native balance is exact and names the block', async (t) => {
  stubFetch(t, { publicnode: chain({}, 1234567890123456789n) });
  const r = await wallet.run({ address: V, chain: 'Ethereum' });
  assert.equal(r.fields.balance, 1.2345678901234568);
  assert.equal(r.fields.balance_exact, '1.234567890123456789');
  assert.equal(r.fields.token_symbol, 'ETH');
  assert.equal(r.fields.chain, 'Ethereum');
  assert.equal(r.fields.block, 998);
  assert.match(r.answer, /1\.234567.* ETH.*Ethereum.*998/);
});

test('a token balance uses the decimals of the contract, by symbol or address', async (t) => {
  stubFetch(t, { publicnode: chain({ 'balanceOf(address)': hex(2500000n).replace('0x', '0x' + '0'.repeat(58)), 'decimals()': '0x' + '6'.padStart(64, '0'), 'symbol()': text('USDC') }) });
  for (const token of ['USDC', 'usdc', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'USD Coin']) {
    const r = await wallet.run({ address: V, chain: 'ethereum', token });
    assert.equal(r.fields.balance, 2.5, token);
    assert.equal(r.fields.token_symbol, 'USDC');
  }
});

test("asking for the chain's own coin by name is the native balance", async (t) => {
  stubFetch(t, { publicnode: chain({}, 5n * 10n ** 18n) });
  for (const token of ['ETH', 'native', 'ether']) assert.equal((await wallet.run({ address: V, chain: 'base', token })).fields.balance, 5, token);
});

test('zero is reported as zero, and an unknown token as unknown', async (t) => {
  stubFetch(t, { publicnode: chain({}, 0n) });
  assert.equal((await wallet.run({ address: V, chain: 'ethereum' })).fields.balance, 0);
  const r = await wallet.run({ address: V, chain: 'ethereum', token: 'NOTATOKEN99' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /NOTATOKEN99/);
});

test('an address that is not a token contract gives no balance', async (t) => {
  stubFetch(t, { publicnode: chain({}) });
  const r = await wallet.run({ address: V, chain: 'ethereum', token: '0x1111111111111111111111111111111111111111' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /not a token contract/);
});

test('other chains, broken addresses and mismatched addresses are explained', async (t) => {
  stubFetch(t, { publicnode: chain({}) });
  const r = await wallet.run({ address: V, chain: 'Dogecoin' });
  assert.equal('balance' in r.fields, false);
  assert.match(r.answer, /not supported/);
  await assert.rejects(wallet.run({ address: '0x123', chain: 'ethereum' }), BadInput);
  await assert.rejects(wallet.run({ address: V, chain: 'solana' }), BadInput);
});

test('a Solana wallet without the token holds zero of it', async (t) => {
  stubFetch(t, { solana: rpcStub({ getTokenAccountsByOwner: () => ({ context: { slot: 77 }, value: [] }), getBlockTime: () => 1798329600, getAccountInfo: () => ({ context: { slot: 77 }, value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { decimals: 6 } } } } }) }) });
  const r = await wallet.run({ address: '3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL', chain: 'solana devnet', token: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' });
  assert.equal(r.fields.balance, 0);
  assert.match(r.answer, /no token account/);
});

test('every node down is an outage', async (t) => {
  stubFetch(t, { http: 'down' });
  await assert.rejects(wallet.run({ address: V, chain: 'ethereum' }), SourcesDown);
});

test('common tokens are known on every chain people use them on', () => {
  for (const [symbol, chains] of Object.entries({ USDT: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'avalanche', 'solana'], USDC: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'base', 'avalanche', 'solana', 'sepolia', 'solana-devnet'], WETH: ['ethereum', 'base', 'arbitrum', 'sepolia'] })) for (const c of chains) assert.ok(findCoin(symbol, c)?.at[c], `${symbol} on ${c}`);
});

test('a bitcoin address is read from a second explorer when the first is down', async (t) => {
  stubFetch(t, { 'mempool.space': 'down', 'blockstream.info': { chain_stats: { funded_txo_sum: 250000000, spent_txo_sum: 100000000 } } });
  const r = await wallet.run({ address: '34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo', chain: 'bitcoin' });
  assert.equal(r.fields.balance, 1.5);
  assert.match(r.sources[0].url, /blockstream/);
});

test('old names of renamed coins find the coin people mean', () => {
  assert.equal(findCoin('MATIC')?.symbol, 'POL');
  assert.equal(findCoin('MATIC', 'ethereum')?.at.ethereum, '0x7d1afa7b718fb893db30a3abc0cfc608aacfebb0', 'the old token still exists there');
  for (const s of ['TON', 'Toncoin', 'the open network']) assert.equal(findCoin(s)?.id, 'the-open-network', s);
  assert.equal(findCoin('Tokamak Network')?.id, 'tokamak-network');
  for (const [s, id] of [['RNDR', 'render-token'], ['EOS', 'vaulta'], ['NANO', 'nano'], ['KLAY', 'kaia']]) assert.equal(findCoin(s)?.id, id, s);
});

test('a link to an address, an ENS name on Base, and a bitcoin address in capitals are understood', async (t) => {
  const J = '0x2211d1d0020daea8039e46cf1367962070d77da9', pad = (a: string) => `0x${a.slice(2).padStart(64, '0')}`;
  const base = chain({ 'resolver(bytes32)': pad(`0x${'c6'.repeat(20)}`), 'addr(bytes32)': pad(J) }, 10n ** 18n);
  stubFetch(t, { 'ethereum-rpc': chain({}, 7n), base, 'mempool.space': { chain_stats: { funded_txo_sum: 150000000, spent_txo_sum: 0 } }, http: 500 });
  assert.equal((await wallet.run({ address: `https://etherscan.io/address/${V}#tokentxns`, chain: 'ethereum' })).fields.balance_exact, '0.000000000000000007');
  const r = await wallet.run({ address: 'jesse.base.eth', chain: 'base' });
  assert.deepEqual([r.fields.address, r.fields.balance], [J, 1]);
  const b = await wallet.run({ address: 'BC1QAR0SRRR7XFKVY5L643LYDNW9RE59GTZZWF5MDQ', chain: 'bitcoin' });
  assert.deepEqual([b.fields.address, b.fields.balance], ['bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 1.5]);
});

test('a name whose address is kept off the chain is not called empty', async (t) => {
  const word = (h: string) => `0x${h.padStart(64, '0')}`;
  const registry = (holder: string, wildcard: boolean) => rpcStub({ eth_call: ([{ data }]) => {
    if (data.startsWith(selector('resolver(bytes32)'))) return word(data.endsWith(namehash(holder).slice(2)) ? 'c6'.repeat(20) : '');
    if (data.startsWith(selector('supportsInterface(bytes4)'))) return word(wildcard ? '1' : '0');
    throw new Error('execution reverted');
  } });
  const ask = async (holder: string, wildcard: boolean) => { t.mock.restoreAll(); forgetAll(); stubFetch(t, { 'ethereum-rpc': registry(holder, wildcard), http: 500 }); return (await wallet.run({ address: 'someone.cb.id', chain: 'ethereum' })).answer; };
  for (const a of [await ask('someone.cb.id', false), await ask('cb.id', true)]) { assert.match(a, /could not be read/); assert.doesNotMatch(a, /does not point to an address/); }
  for (const a of [await ask('cb.id', false), await ask('else.eth', true)]) assert.match(a, /does not point to an address/);
});

test('block "latest" is the newest block', async (t) => {
  stubFetch(t, { publicnode: chain({}, 5n) });
  for (const block of ['latest', 'Latest block', 'now']) assert.equal((await wallet.run({ address: V, chain: 'ethereum', block })).fields.block, 998, block);
  assert.equal((await wallet.run({ address: V, chain: 'ethereum', block: 'block 900' })).fields.block, 900);
});

const held = { 'balanceOf(address)': `0x${'1'.padStart(64, '0')}`, 'decimals()': `0x${'6'.padStart(64, '0')}`, 'symbol()': text('USDC') };
const pad = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, '0')}`;

test('recent transfers cover about a day, with the time the window starts', async (t) => {
  const asked: number[] = [];
  const base = chain(held);
  stubFetch(t, { publicnode: (b: any) => {
    if (b.method === 'eth_blockNumber') return { result: hex(20000) };
    if (b.method === 'eth_getBlockByNumber') return { result: { number: b.params[0], timestamp: hex(1798329600 - (19998 - Number(b.params[0])) * 12) } };
    if (b.method !== 'eth_getLogs') return base(b);
    asked.push(Number(b.params[0].toBlock) - Number(b.params[0].fromBlock));
    return { result: b.params[0].topics[2] ? [{ blockNumber: hex(19000), topics: ['0x', pad(`0x${'11'.repeat(20)}`), pad(V)], data: hex(2500000), transactionHash: '0xaa' }] : [] };
  } });
  const r = await wallet.run({ address: V, chain: 'ethereum', token: 'USDC', transfers: 'yes' });
  const w = r.checks!.recent_transfers as any;
  assert.deepEqual([...new Set(asked)], [7200]);
  assert.deepEqual([w.from_block, w.from_time, w.to_block, w.received, w.sent], [12798, '2026-12-26T00:00:00Z', 19998, 1, 0]);
  assert.match(r.answer, /From block 12798 \(2026-12-26T00:00:00Z\) to that block it received 1 and sent 0 USDC transfers\./);
});

test('a node that refuses a day of transfers is asked for a shorter window', async (t) => {
  const base = chain(held);
  stubFetch(t, { http: (b: any) => b.method === 'eth_blockNumber' ? { result: hex(20000) }
    : b.method === 'eth_getLogs' && Number(b.params[0].toBlock) - Number(b.params[0].fromBlock) > 1000 ? { error: { code: -32005, message: 'block range too large' } } : base(b) });
  const w = (await wallet.run({ address: V, chain: 'ethereum', token: 'USDC', transfers: 'yes' })).checks!.recent_transfers as any;
  assert.deepEqual([w.from_block, w.to_block], [18998, 19998]);
});

test('a token its issuer has paused is reported, and one without a pause switch is not', async (t) => {
  stubFetch(t, { publicnode: chain({ ...held, 'paused()': `0x${'1'.padStart(64, '0')}` }) });
  const r = await wallet.run({ address: V, chain: 'ethereum', token: 'USDC' });
  assert.equal(r.checks!.token_paused, true);
  assert.match(r.answer, /Transfers of USDC are paused by its contract/);
  t.mock.restoreAll(); forgetAll();
  stubFetch(t, { publicnode: chain(held) });
  assert.equal('token_paused' in (await wallet.run({ address: V, chain: 'ethereum', token: 'USDC' })).checks!, false);
});

test('a missing Solana token account comes with what opening it costs', async (t) => {
  stubFetch(t, { solana: rpcStub({ getTokenAccountsByOwner: () => ({ context: { slot: 77 }, value: [] }), getBlockTime: () => 1798329600, getMinimumBalanceForRentExemption: ([size]) => size === 165 ? 2039280 : 0, getAccountInfo: () => ({ context: { slot: 77 }, value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { decimals: 6 } } } } }) }) });
  const r = await wallet.run({ address: '3r428Z8YSgQFJpsyPcQyxmt1faQQBuNRpqz92m9ucbuL', chain: 'solana', token: 'USDC' });
  assert.equal(r.checks!.new_token_account_sol, '0.00203928');
  assert.match(r.answer, /Opening one costs 0\.00203928 SOL, paid by whoever opens it\./);
});
