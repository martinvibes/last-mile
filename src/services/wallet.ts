import { firstOf, getJson } from '../kit/fetch.ts';
import { asAddress, CHAIN_NAMES, decodeText, findChain, isAddress, isSolana, pickBlock, pretty, resolveEns, tryRead, units, withNode, word, type Call, type Chain } from '../kit/evm.ts';
import { nowIso } from '../kit/num.ts';
import { isSolanaAddress, LAMPORTS, readMint, slotTime } from '../kit/solana.ts';
import { coinAt, findCoin, isNative } from '../kit/tokens.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7';
const yes = (r: string | null): boolean | null => (r === null ? null : BigInt(r) !== 0n);

/** Whether the issuers of the two largest stablecoins have frozen this address. */
async function blocklists(call: Call, address: string, block: string) {
  const [usdc, usdt] = await Promise.all([tryRead(call, USDC, 'isBlacklisted(address)', [address], block), tryRead(call, USDT, 'isBlackListed(address)', [address], block)].map((p) => p.catch(() => null)));
  return Object.fromEntries(Object.entries({ usdc_blocklisted: yes(usdc), usdt_blocklisted: yes(usdt) }).filter(([, v]) => v !== null));
}

/** Token transfers in and out during the last few hours: public nodes only keep a short searchable window. */
async function recentTransfers(call: Call, token: string, address: string, to: number, decimals: number) {
  const from = to - 1000;
  const range = { address: token, fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}` };
  const me = `0x${word(address)}`;
  const [out, into] = await Promise.all([call('eth_getLogs', [{ ...range, topics: [TRANSFER, me] }]), call('eth_getLogs', [{ ...range, topics: [TRANSFER, null, me] }])]);
  const row = (l: any) => ({ block: Number(l.blockNumber), from: asAddress(l.topics[1]), to: asAddress(l.topics[2]), amount: units(BigInt(l.data), decimals), tx_hash: l.transactionHash });
  return { from_block: from, to_block: to, sent: out.length, received: into.length, latest: [...out, ...into].map(row).sort((a, b) => b.block - a.block).slice(0, 5) };
}

async function onEvm(chain: Chain, address: string, token: string, asked: string | undefined, transfers: boolean, note: string[]): Promise<Reply> {
  const native = !token || isNative(token, chain);
  const contract = native ? '' : isAddress(token) ? token : findCoin(token, chain.key)?.at[chain.key];
  if (contract === undefined) return { fields: { address, chain: chain.name, token }, answer: `No token called "${token}" is known on ${chain.name}, so no balance is given. Send the token's contract address instead.`, sources: [{ name: 'CoinGecko token list', url: 'https://www.coingecko.com', read_at: nowIso() }] };

  const { value: r, node } = await withNode(chain.key, async (call) => {
    const block = await pickBlock(call, asked);
    const frozen = chain.key === 'ethereum' ? blocklists(call, address, block.hex) : Promise.resolve({});
    if (native) return { block, amount: BigInt(await call<string>('eth_getBalance', [address, block.hex])), decimals: 18, symbol: chain.coin, share: null, frozen: await frozen, moves: null };
    const [balance, decimals, symbol, total] = await Promise.all([['balanceOf(address)', address], ['decimals()'], ['symbol()'], ['totalSupply()']].map(([f, ...a]) => tryRead(call, contract, f, a, block.hex)));
    if (balance === null || decimals === null) return { block, amount: null, decimals: 0, symbol: '', share: null, frozen: {}, moves: null };
    const amount = BigInt(balance);
    const moves = transfers ? await recentTransfers(call, contract, address, block.number, Number(decimals)).catch(() => null) : null;
    return { block, amount, decimals: Number(decimals), symbol: coinAt(contract)?.symbol ?? (symbol ? decodeText(symbol) : contract), share: total && BigInt(total) > 0n ? Number((amount * 10n ** 12n) / BigInt(total)) / 1e10 : null, frozen: await frozen, moves };
  });
  const sources = [{ name: `${chain.name} node (${new URL(node).hostname})`, url: `${chain.explorer}/address/${address}`, read_at: nowIso(), note: `block ${r.block.number}` }];
  if (r.amount === null) return { fields: { address, chain: chain.name, token }, answer: `${contract} is not a token contract on ${chain.name}, so no balance is given.`, as_of: r.block.time, sources };

  const exact = units(r.amount, r.decimals);
  const listed = Object.entries(r.frozen).filter(([, v]) => v).map(([k]) => k.slice(0, 4).toUpperCase());
  return {
    fields: { address, chain: chain.name, balance: Number(exact), token_symbol: r.symbol, balance_exact: exact, ...(native ? {} : { token_contract: contract }), block: r.block.number },
    answer: `${address} holds ${pretty(exact)} ${r.symbol} on ${chain.name} at block ${r.block.number} (${r.block.time}).${listed.length ? ` The issuer of ${listed.join(' and ')} has blocklisted this address.` : ''}`,
    as_of: r.block.time, sources,
    checks: { ...(r.share === null ? {} : { share_of_total_supply_pct: r.share }), ...r.frozen, ...(r.moves ? { recent_transfers: r.moves } : {}) },
    limits: [...note, ...(native ? [`This is the ${chain.coin} balance only. Tokens are not included.`] : [])],
  };
}

async function onSolana(chain: Chain, address: string, token: string): Promise<Reply> {
  const native = !token || isNative(token, chain);
  const mint = native ? '' : isSolanaAddress(token) ? token : findCoin(token, chain.key)?.at[chain.key];
  if (mint === undefined) return { fields: { address, chain: chain.name, token }, answer: `No token called "${token}" is known on ${chain.name}, so no balance is given. Send the token's mint address instead.`, sources: [{ name: 'CoinGecko token list', url: 'https://www.coingecko.com', read_at: nowIso() }] };
  const { value: r, node } = await withNode(chain.key, async (call) => {
    if (native) { const b = await call('getBalance', [address]); return { slot: b.context.slot, amount: BigInt(b.value), decimals: LAMPORTS, accounts: 1, found: true, time: await slotTime(call, b.context.slot) }; }
    const info = await readMint(call, mint);
    if (!info) return { slot: 0, amount: 0n, decimals: 0, accounts: 0, found: false, time: nowIso() };
    const held = await call('getTokenAccountsByOwner', [address, { mint }, { encoding: 'jsonParsed' }]);
    const amount = held.value.reduce((s: bigint, a: any) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n);
    return { slot: held.context.slot, amount, decimals: info.decimals, accounts: held.value.length, found: true, time: await slotTime(call, held.context.slot) };
  });
  const cluster = chain.key === 'solana-devnet' ? '?cluster=devnet' : '';
  const sources = [{ name: `${chain.name} node (${new URL(node).hostname})`, url: `${chain.explorer}/account/${address}${cluster}`, read_at: nowIso(), note: `slot ${r.slot}` }];
  if (!r.found) return { fields: { address, chain: chain.name, token }, answer: `${mint} is not a token on ${chain.name}, so no balance is given.`, as_of: r.time, sources };
  const exact = units(r.amount, r.decimals);
  const symbol = native ? 'SOL' : isSolanaAddress(token) ? findCoinSymbol(mint) : token.replace(/^\$/, '').toUpperCase();
  return {
    fields: { address, chain: chain.name, balance: Number(exact), token_symbol: symbol, balance_exact: exact, ...(native ? {} : { token_contract: mint, token_accounts: r.accounts }), slot: r.slot },
    answer: `${address} holds ${pretty(exact)} ${symbol} on ${chain.name} at slot ${r.slot} (${r.time}).${!native && !r.accounts ? ' It has no token account for this token, so it has never held it or has closed the account.' : ''}`,
    as_of: r.time, sources, limits: native ? ['This is the SOL balance only. Tokens and staked SOL are not included.'] : undefined,
  };
}
const findCoinSymbol = (mint: string): string => coinAt(mint)?.symbol ?? mint;

async function onBitcoin(address: string): Promise<Reply> {
  // Two public block explorers with the same answer format.
  const { value: a, name } = await firstOf(['mempool.space', 'blockstream.info'].map((host) => ({ name: host, run: () => getJson<any>(`https://${host}/api/address/${address}`) })));
  const url = `https://${name}/api/address/${address}`;
  const exact = units(BigInt(a.chain_stats.funded_txo_sum) - BigInt(a.chain_stats.spent_txo_sum), 8);
  const as_of = nowIso();
  return { fields: { address, chain: 'Bitcoin', balance: Number(exact), token_symbol: 'BTC', balance_exact: exact }, answer: `${address} holds ${pretty(exact)} BTC on Bitcoin, counting confirmed transactions (${as_of}).`, as_of, sources: [{ name, url, read_at: as_of }] };
}

export const wallet: Service = {
  id: 'wallet',
  intent: 'WALLET_BALANCE_CHECK_GENERAL',
  title: 'Last Mile Wallet Balance',
  description: 'Balance of a wallet in the native coin or one token, read from the blockchain at a stated block. Covers Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Sepolia, Solana, Solana devnet and Bitcoin.',
  params: [
    { name: 'address', type: 'string', required: true, description: 'Wallet address, or an ENS name such as vitalik.eth.', aliases: ['wallet', 'account', 'owner', 'wallet_address', 'q'] },
    { name: 'chain', type: 'string', required: true, description: 'Chain name, such as ethereum, base, arbitrum, polygon, bsc, solana or bitcoin.', aliases: ['network', 'blockchain', 'chain_id'] },
    { name: 'token', type: 'string', required: false, description: "Token symbol or contract address. Leave out for the chain's own coin.", aliases: ['token_symbol', 'symbol', 'asset', 'contract', 'token_address', 'mint'] },
    { name: 'block', type: 'string', required: false, description: 'A recent block number to read at. Leave out for the latest.', aliases: ['block_number'] },
    { name: 'transfers', type: 'string', required: false, description: 'Send yes to also list recent transfers of the token.' },
  ],
  example: { address: 'vitalik.eth', chain: 'ethereum', token: 'USDC' },
  mapping: {
    input: { address: { from: 'address' }, chain: { from: 'chain' }, token: { from: 'token' } },
    output: { address: { path: 'address' }, chain: { path: 'chain' }, balance: { path: 'balance' }, token_symbol: { path: 'token_symbol' }, as_of: { path: 'as_of' } },
  },
  async run(q) {
    const token = (q.token ?? '').trim();
    if (/^(bitcoin|btc)( (mainnet|network|blockchain))?$/i.test(q.chain)) {
      const a = /(?<![A-Za-z0-9])(bc1[a-z0-9]{20,87}|BC1[A-Z0-9]{20,87}|[13][1-9A-HJ-NP-Za-km-z]{24,34})(?![A-Za-z0-9])/.exec(q.address)?.[0];
      if (!a) throw new BadInput(`"${q.address}" is not a Bitcoin address.`);
      return onBitcoin(a.startsWith('BC1') ? a.toLowerCase() : a);
    }
    const chain = findChain(q.chain);
    if (!chain) return { fields: { address: q.address, requested_chain: q.chain }, answer: `The chain "${q.chain}" is not supported, so no balance is given. Supported: ${CHAIN_NAMES}, Bitcoin.`, sources: [] };
    if (isSolana(chain)) {
      const a = /(?<![A-Za-z0-9])[1-9A-HJ-NP-Za-km-z]{32,44}(?![A-Za-z0-9])/.exec(q.address)?.[0] ?? '';
      if (!isSolanaAddress(a)) throw new BadInput(`"${q.address}" is not a Solana address.`);
      return onSolana(chain, a, token);
    }
    const note: string[] = [];
    // The address may come inside a link or a sentence.
    let address = /(?<![A-Za-z0-9])0x[0-9a-fA-F]{40}(?![A-Za-z0-9])/.exec(q.address)?.[0] ?? /(?<![\w.-])[\w-]+(\.[\w-]+)*\.eth(?![\w.-])/i.exec(q.address)?.[0] ?? q.address;
    if (/^[^\s.]+(\.[^\s.]+)+$/.test(address)) {
      const found = await resolveEns(address);
      if (found === 'offchain') return { fields: { address, chain: chain.name }, answer: `The name ${address} keeps its address on a server outside the blockchain, which could not be read, so no balance is given. Send the 0x address instead.`, sources: [{ name: 'ENS registry on Ethereum', url: `https://app.ens.domains/${address}`, read_at: nowIso() }] };
      if (!found) return { fields: { address, chain: chain.name }, answer: `The ENS name ${address} does not point to an address, so no balance is given.`, sources: [{ name: 'ENS registry on Ethereum', url: `https://app.ens.domains/${address}`, read_at: nowIso() }] };
      note.push(`${address} pointed to ${found} when read.`);
      address = found;
    }
    if (!isAddress(address)) throw new BadInput(`"${q.address}" is not a valid ${chain.name} address. It should be 0x and 40 characters.`);
    return onEvm(chain, address, token, q.block, /^(yes|true|1)$/i.test(q.transfers ?? ''), note);
  },
};
