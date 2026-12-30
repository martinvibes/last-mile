import { readFileSync } from 'node:fs';
/** Facts read by us at the time of a run, from the first source, for the grader to check both setups against. The agent never sees them. */
const json = async (url: string, body?: object) => (await fetch(url, { ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15_000) })).json() as Promise<any>;
const rpc = (url: string) => async (method: string, params: unknown[]) => { const r = await json(url, { jsonrpc: '2.0', id: 1, method, params }); if (r.error) throw new Error(`${method}: ${r.error.message}`); return r.result; };
const eth = rpc('https://ethereum-rpc.publicnode.com'), solana = rpc('https://solana-rpc.publicnode.com'), TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const devnet = async (method: string, params: unknown[]) => (await json('https://api.devnet.solana.com', { jsonrpc: '2.0', id: 1, method, params })).result;

export async function factsFor(job: string, request: string): Promise<{ id: string; read_at: string; source: string; content: unknown }[]> {
  const read_at = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  if (job === 'WX03') {
    const codes = 'OPKC,OPLA', at = 'https://aviationweather.gov/api/data';
    const [metar, taf] = await Promise.all([json(`${at}/metar?ids=${codes}&format=json&hours=3`), json(`${at}/taf?ids=${codes}&format=json`)]);
    return [
      { id: 'REF-METAR', read_at, source: `${at}/metar`, content: metar.map((m: any) => m.rawOb) },
      { id: 'REF-TAF', read_at, source: `${at}/taf`, content: taf.map((t: any) => t.rawTAF) },
    ];
  }
  if (job === 'CH04') {
    const signature = /\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/.exec(request)![0], mint = /mint ([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(request)![1];
    const tx = await devnet('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
    const payer = tx.transaction.message.accountKeys.find((k: any) => k.signer).pubkey;
    const moves = [...tx.transaction.message.instructions, ...(tx.meta.innerInstructions ?? []).flatMap((i: any) => i.instructions)].filter((i: any) => i.program === 'system' && i.parsed?.type === 'transfer').map((i: any) => i.parsed.info);
    const recipient = moves[0]?.destination;
    const [mintInfo, sol, usdc, theirs] = await Promise.all([devnet('getAccountInfo', [mint, { encoding: 'jsonParsed' }]), devnet('getBalance', [payer]), devnet('getTokenAccountsByOwner', [payer, { mint }, { encoding: 'jsonParsed' }]), recipient ? devnet('getTokenAccountsByOwner', [recipient, { mint }, { encoding: 'jsonParsed' }]) : null]);
    const amounts = (r: any) => (r?.value ?? []).map((v: any) => ({ account: v.pubkey, amount: v.account.data.parsed.info.tokenAmount.uiAmountString, state: v.account.data.parsed.info.state }));
    return [{ id: 'REF-DEVNET', read_at, source: 'https://api.devnet.solana.com', content: { transaction: { slot: tx.slot, block_time: tx.blockTime, error: tx.meta.err, fee_payer: payer, native_transfers: moves }, mint: { address: mint, owner_program: mintInfo.value?.owner, ...mintInfo.value?.data?.parsed?.info }, payer_lamports: sol.value, payer_token_accounts: amounts(usdc), recipient_token_accounts: amounts(theirs), slot: sol.context.slot } }];
  }
  if (job === 'CH05') {
    const [a, b, usdc] = [...request.matchAll(/0x[0-9a-fA-F]{40}/g)].map((m) => m[0]), pad = (x: string) => `0x${x.slice(2).toLowerCase().padStart(64, '0')}`;
    const head = await eth('eth_getBlockByNumber', ['latest', false]), at = head.number, read = (data: string) => eth('eth_call', [{ to: usdc, data }, at]);
    const supply = BigInt(await read('0x18160ddd')), decimals = Number(await read('0x313ce567'));
    const accounts = await Promise.all([a, b].map(async (x) => {
      const balance = BigInt(await read(`0x70a08231${pad(x).slice(2)}`)), from = `0x${(Number(at) - 7000).toString(16)}`;
      const logs = (await Promise.all([[TRANSFER, pad(x)], [TRANSFER, null, pad(x)]].map((topics) => eth('eth_getLogs', [{ address: usdc, fromBlock: from, toBlock: at, topics }])))).flat();
      logs.sort((p: any, q: any) => Number(q.blockNumber) - Number(p.blockNumber));
      return { account: x, balance_base_units: String(balance), balance: Number(balance) / 10 ** decimals, share_of_ethereum_total_supply_pct: Number(balance * 10n ** 12n / supply) / 1e10, blacklisted: BigInt(await read(`0xfe575a87${pad(x).slice(2)}`)) === 1n, transfers_in_the_last_7000_blocks: logs.length, latest: logs.slice(0, 8).map((l: any) => ({ block: Number(l.blockNumber), hash: l.transactionHash, from: `0x${l.topics[1].slice(26)}`, to: `0x${l.topics[2].slice(26)}`, amount: Number(BigInt(l.data)) / 10 ** decimals })) };
    }));
    const price = await json('https://api.coinbase.com/v2/prices/USDC-USD/spot').catch(() => null), gecko = await json('https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_last_updated_at=true').catch(() => null);
    return [{ id: 'REF-ETHEREUM', read_at, source: 'https://ethereum-rpc.publicnode.com', content: { block: Number(at), block_time: new Date(Number(head.timestamp) * 1000).toISOString(), decimals, total_supply_on_ethereum: Number(supply) / 10 ** decimals, accounts } }, { id: 'REF-PRICE', read_at, source: 'https://api.coingecko.com and https://api.coinbase.com', content: { coingecko: gecko?.['usd-coin'], coinbase: price?.data } }];
  }
  if (job === 'CH06') {
    const mint = /mint ([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(request)![1], info = await solana('getAccountInfo', [mint, { encoding: 'jsonParsed' }]), i = info.value.data.parsed.info;
    const keys = await Promise.all([i.mintAuthority, i.freezeAuthority].map(async (k: string) => { const v = (await solana('getAccountInfo', [k, { encoding: 'jsonParsed' }])).value; return { address: k, owner_program: v?.owner, multisig: v?.data?.parsed?.type === 'multisig' ? v.data.parsed.info : undefined }; }));
    const quote = await Promise.all([['USDT', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'], ['SOL', 'So11111111111111111111111111111111111111112']].map(async ([to, out]) => { const q = await json(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${mint}&outputMint=${out}&amount=10000000000&slippageBps=100`).catch(() => null); return { sell: '10,000 USDC', to, out_base_units: q?.outAmount, price_impact: q?.priceImpactPct }; }));
    return [{ id: 'REF-SOLANA', read_at, source: 'https://solana-rpc.publicnode.com', content: { slot: info.context.slot, mint, owner_program: info.value.owner, decimals: i.decimals, supply: Number(i.supply) / 10 ** i.decimals, authorities: { mint: keys[0], freeze: keys[1] } } }, { id: 'REF-LIQUIDITY', read_at, source: 'https://lite-api.jup.ag/swap/v1/quote', content: quote }, listed('REF-LISTS', ['circle internet', 'usd coin', i.mintAuthority, i.freezeAuthority])];
  }
  if (job === 'KY05') return [listed('REF-LISTS', ['garantex', 'target logistics', 'example holdings'])];
  return [];
}

/** Every entry of the official lists whose names hold one of these words. The files are the ones the lists' owners publish; `scripts/build-sanctions.ts` reads them. */
function listed(id: string, words: string[]) {
  const d = JSON.parse(readFileSync('data/sanctions.json', 'utf8')), text = JSON.stringify(d.wallets).toLowerCase();
  const rows = (w: string) => d.entries.filter((e: any[]) => e.slice(4).some((n) => String(n).toLowerCase().includes(w))).map((e: any[]) => ({ list: e[0], number: e[1], kind: e[2] === 'p' ? 'person' : e[2] === 'o' ? 'organisation' : e[2], listed_for: d.whats[e[3]], names: e.slice(4) }));
  return { id, read_at: `${d.read}T00:00:00Z`, source: 'Files published by OFAC (US), FCDO (UK), the European Union and the United Nations', content: { list_dates: d.dates, entries_with_these_words: Object.fromEntries(words.map((w) => [w, rows(w)])), listed_as_wallet: Object.fromEntries(words.filter((w) => /\d/.test(w)).map((w) => [w, text.includes(w.toLowerCase())])) } };
}
