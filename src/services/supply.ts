import { cached, firstOf, getJson } from '../kit/fetch.ts';
import { chainByKey, chains, CHAIN_NAMES, decodeText, evmChains, findChain, isAddress, isSolana, isTestNetwork, pickBlock, pretty, tryRead, units, withNode, type Chain } from '../kit/evm.ts';
import { nowIso, plain } from '../kit/num.ts';
import { isSolanaAddress, readMint, slotTime } from '../kit/solana.ts';
import { coinAt, findCoin, isNative, type Coin } from '../kit/tokens.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';

/** Splits text such as "USDC on Ethereum" or "0x… base" into a token and a chain. */
export function splitToken(text: string): { token: string; chain: string | null } {
  let s = text.trim().replace(/^.*\btotal supply of\b\s*/i, '').replace(/^the\s+/i, '').replace(/[?.]+$/, '').trim();
  const tidy = (t: string) => t.trim().replace(/^\$/, '').replace(/\s+(token|coin|stablecoin)$/i, '').trim();
  const address = /0x[0-9a-fA-F]{40}\b/.exec(s) ?? /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/.exec(s);
  if (address) {
    const rest = s.replace(address[0], ' ').replace(/\b(on|at|chain|network|contract|address|token|mint|the)\b/gi, ' ').replace(/[(),:;|@]/g, ' ').trim();
    return { token: address[0], chain: rest.split(/\s+/).map((_, i, w) => findChain(w.slice(i).join(' '))).find(Boolean)?.key ?? null };
  }
  if (findCoin(tidy(s))) return { token: tidy(s), chain: null };
  const m = /^(.+?)\s*(?:\s(?:on|in)\s|[,(|@:])\s*(?:the\s+)?(.+?)\)?$/i.exec(s);
  if (m) {
    const right = findChain(m[2]);
    if (right) return { token: tidy(m[1]), chain: right.key };
    const left = findChain(m[1]);
    if (left) return { token: tidy(m[2]), chain: left.key };
  }
  const words = s.split(/\s+/);
  for (const n of [3, 2, 1]) {
    const c = words.length > n ? findChain(words.slice(-n).join(' ')) : null;
    if (c) return { token: tidy(words.slice(0, -n).join(' ')), chain: c.key };
  }
  return { token: tidy(s), chain: null };
}

type Market = { total_supply: number | null; circulating_supply?: number | null; last_updated: string };
const marketUrl = (id: string) => `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${id}`;
const market = (id: string, timeoutMs = 8000) => cached(`supply ${id}`, 60 * 60_000, async () => { const [m] = await getJson<Market[]>(marketUrl(id), { timeoutMs }); if (!m) throw new Error('no such coin'); return m; });

const PAPRIKA = 'https://api.coinpaprika.com/v1';
/** The second market source. Its best-ranked coin with this symbol. */
const paprika = (coin: Coin) => cached(`paprika ${coin.symbol}`, 60 * 60_000, async () => {
  const { currencies } = await getJson<{ currencies: { id: string; symbol: string; rank: number }[] }>(`${PAPRIKA}/search/?q=${encodeURIComponent(coin.symbol)}&c=currencies&limit=20`);
  const best = currencies.filter((c) => c.symbol === coin.symbol && c.rank > 0).sort((a, b) => a.rank - b.rank)[0];
  if (!best) throw new Error('no such coin');
  const url = `${PAPRIKA}/tickers/${best.id}`;
  return { ...(await getJson<Market>(url)), url };
});

async function readOnChain(chain: Chain, address: string, asked?: string) {
  const { value, node } = await withNode(chain.key, async (call) => {
    if (isSolana(chain)) {
      const m = await readMint(call, address);
      return m && { amount: m.supply, decimals: m.decimals, symbol: '', at: m.slot, unit: 'slot', time: await slotTime(call, m.slot) };
    }
    const block = await pickBlock(call, asked);
    const [total, decimals, symbol] = await Promise.all(['totalSupply()', 'decimals()', 'symbol()'].map((f) => tryRead(call, address, f, [], block.hex)));
    return total === null || decimals === null ? null : { amount: BigInt(total), decimals: Number(decimals), symbol: symbol ? decodeText(symbol) : '', at: block.number, unit: 'block', time: block.time };
  });
  return { value, node };
}

async function fromChain(chain: Chain, address: string, coin: Coin | null, asked?: string): Promise<Reply | null> {
  const test = isTestNetwork(chain); // the real coin's figures say nothing about its test copy
  const elsewhere = coin?.id && !test ? market(coin.id, 3000).catch(() => null) : Promise.resolve(null);
  const { value: r, node } = await readOnChain(chain, address, asked);
  if (!r) return null;
  const exact = units(r.amount, r.decimals);
  const symbol = coin?.symbol || r.symbol || address;
  const all = (await elsewhere)?.total_supply ?? null;
  const share = all === null ? 1 : Number(exact) / all;
  return {
    fields: { total_supply: Number(exact), token_symbol: symbol, chain: chain.name, contract: address, decimals: r.decimals, total_supply_exact: exact, [r.unit]: r.at },
    answer: `The total supply of ${symbol} on ${chain.name} is ${pretty(exact)} ${symbol} on ${chain.name}, read from its contract at ${r.unit} ${r.at} (${r.time}).`.replace(`of ${symbol} on ${chain.name} is`, `of ${coin?.name ?? symbol} is`) + (share < 0.98 ? ` Counting every chain it is issued on, CoinGecko reports ${plain(Math.round(all!))}.` : share > 1.02 ? ` CoinGecko reports ${plain(Math.round(all!))}, which may leave out burned tokens that the contract still counts.` : '') + (test ? ` ${chain.name} is a test network: these tokens have no value, and this is not the supply of the real ${symbol}.` : ''),
    as_of: r.time,
    sources: [{ name: `${chain.name} node (${new URL(node).hostname})`, url: `${chain.explorer}/token/${address}${chain.key === 'solana-devnet' ? '?cluster=devnet' : ''}`, read_at: nowIso(), note: `${r.unit} ${r.at}` }, ...(all !== null ? [{ name: 'CoinGecko', url: marketUrl(coin!.id), read_at: nowIso() }] : [])],
    checks: all !== null ? { coingecko_total_supply_all_chains: all } : undefined,
    limits: ['Total supply counts every token the contract has issued on this chain, including locked and bridged ones.'],
  };
}

async function fromMarket(coin: Coin): Promise<Reply> {
  const { value: m, name } = await firstOf<Market & { url: string }>([
    { name: 'CoinGecko', run: async () => ({ ...(await market(coin.id)), url: marketUrl(coin.id) }) },
    { name: 'CoinPaprika', run: () => paprika(coin) },
  ]);
  const sources = [{ name, url: m.url, read_at: nowIso() }];
  if (m.total_supply === null) return { fields: { token_symbol: coin.symbol }, answer: `${name} publishes no total supply for ${coin.name} (${coin.symbol}), so none is given.`, as_of: m.last_updated, sources };
  return {
    fields: { total_supply: m.total_supply, token_symbol: coin.symbol, ...(m.circulating_supply ? { circulating_supply: m.circulating_supply } : {}) },
    answer: `The total supply of ${coin.name} is ${plain(m.total_supply)} ${coin.symbol}, as reported by ${name} at ${m.last_updated}.`,
    as_of: m.last_updated, sources, limits: [`Most of ${coin.name} is not in a token contract this service can read, so the figure is ${name}'s, not our own reading.`],
  };
}

export const supply: Service = {
  id: 'token-supply',
  intent: 'TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL',
  title: 'Last Mile Token Supply',
  description: 'Current total supply of a token in whole units, read from its contract at a stated block. Accepts a symbol or contract address, with its chain. Coins without a contract come from CoinGecko.',
  params: [
    { name: 'token', type: 'string', required: true, description: 'Token symbol or contract address, with its chain if known: "USDC on Ethereum", or "0x… on Base".', aliases: ['symbol', 'contract', 'token_address', 'address', 'asset', 'key', 'q'] },
    { name: 'chain', type: 'string', required: false, description: 'Chain name, if it is not already part of token.', aliases: ['network', 'blockchain'] },
    { name: 'block', type: 'string', required: false, description: 'A recent block number to read at. Leave out for the latest.', aliases: ['block_number'] },
  ],
  example: { token: 'USDC on Ethereum' },
  mapping: { input: { token: { from: 'token', how: 'The symbol or contract address, followed by "on" and the chain when the question names one.' } }, output: { total_supply: { path: 'total_supply' } } },
  async run(q) {
    const { token, chain: named } = splitToken(q.token);
    if (!token) throw new BadInput('Give a token symbol or contract address.');
    const chain = q.chain ? findChain(q.chain) : named ? chainByKey(named) : null;
    if (q.chain && !chain) return { fields: { token, requested_chain: q.chain }, answer: `The chain "${q.chain}" is not supported, so no supply is given. Supported: ${CHAIN_NAMES}.`, sources: [] };
    const list = [{ name: 'CoinGecko token list', url: 'https://www.coingecko.com', read_at: nowIso() }];

    if (isAddress(token) || isSolanaAddress(token)) {
      const coin = coinAt(token);
      const where = chain ? [chain] : isAddress(token) ? (coin ? [chainByKey(Object.keys(coin.at).find((k) => coin.at[k].toLowerCase() === token.toLowerCase())!)] : evmChains) : [chainByKey('solana')];
      const tried = await Promise.all(where.map((c) => fromChain(c, token, coin, q.block).catch((e: Error) => e)));
      const hit = tried.find((r) => r && !(r instanceof Error));
      if (hit) return hit as Reply;
      const failed = tried.find((r) => r instanceof Error);
      if (failed) throw failed;
      return { fields: { token }, answer: `${token} is not a token contract on ${where.map((c) => c.name).join(', ')}, so no supply is given.`, as_of: nowIso(), sources: list };
    }
    // A chain's own coin has no contract there. Its copies on other chains are only a small part of it.
    const native = (chain ? [chain] : chains).find((c) => !isTestNetwork(c) && isNative(token, c));
    const main = native && findCoin(native.coin);
    if (main) return fromMarket(main);
    const coin = findCoin(token, chain?.key) ?? (chain ? null : findCoin(token));
    const home = chain?.key ?? (coin ? Object.keys(coin.at)[0] : undefined);
    if (coin && home && coin.at[home]) {
      const r = await fromChain(chainByKey(home), coin.at[home], coin, q.block);
      const all = r?.checks?.coingecko_total_supply_all_chains as number | undefined;
      const copy = !chain && all && Number(r!.fields.total_supply) < all / 10; // Toncoin on Ethereum is a sliver of all Toncoin
      return r && !copy ? r : fromMarket(coin);
    }
    const own = coin ?? findCoin(token);
    if (own && !Object.keys(own.at).length) return fromMarket(own);
    return { fields: { token }, answer: `No token called "${token}" is known${chain ? ` on ${chain.name}` : ''}, so no supply is given. Send its contract address and chain.`, as_of: nowIso(), sources: list };
  },
};
