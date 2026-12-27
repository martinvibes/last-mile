import data from '../../data/tokens.json' with { type: 'json' };
import type { Chain } from './evm.ts';
import { norm } from './text.ts';

/** Addresses by chain. The first chain is the one CoinGecko lists as the coin's home. */
export type Coin = { id: string; symbol: string; name: string; at: Record<string, string> };
const coins: Coin[] = data.coins.map(([id, symbol, name, at]: any[]) => ({ id, symbol, name, at })); // largest first
/** Well-known versions of a token that CoinGecko lists under another name or not at all. Each symbol was read from its contract on 27 Dec 2026. */
export const EXTRA: Record<string, Record<string, string>> = {
  bsc: { USDT: '0x55d398326f99059ff775485246999027b3197955', USDC: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', ETH: '0x2170ed0880ac9a755fd29b2688956bd959f933f8', DAI: '0x1af3f329e8be154074d8769d1ffa4ee058b1dbc3', WBNB: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c' },
  polygon: { USDT: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', WETH: '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619', DAI: '0x8f3cf7ad23cd3cadbd9735aff958023239c6a063' },
  arbitrum: { USDT: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', WETH: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', DAI: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1', WBTC: '0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f' },
  optimism: { USDT: '0x94b008aa00579c1307b0ef2c499ad98a8ce58e58', WETH: '0x4200000000000000000000000000000000000006', DAI: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1' },
  base: { USDT: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2', WETH: '0x4200000000000000000000000000000000000006', DAI: '0x50c5725949a6f0c72e6c4a641f24049a917db0cb' },
  avalanche: { WAVAX: '0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7' },
  ethereum: { WETH: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' },
  sepolia: { USDC: '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', WETH: '0xfff9976782d46cc05630d1f6ebab18b2324d6b14', LINK: '0x779877a7b0d9e8603169ddbd7836e478b4624789' },
  'solana-devnet': { USDC: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' },
};
for (const [chain, list] of Object.entries(EXTRA)) for (const [symbol, address] of Object.entries(list)) {
  const coin = coins.find((c) => c.symbol === symbol);
  if (coin) coin.at[chain] ??= address; else coins.push({ id: '', symbol, name: symbol, at: { [chain]: address } });
}
const bySymbol = Map.groupBy(coins, (c) => c.symbol);
const byName = Map.groupBy(coins, (c) => norm(c.name));
const byId = new Map(coins.map((c) => [c.id, c]));
const byAddress = new Map(coins.flatMap((c) => Object.values(c.at).map((a) => [a.toLowerCase(), c] as const)));

/** Everyday names that differ from the ones CoinGecko uses. */
const NAMES: Record<string, string> = {
  bitcoin: 'BTC', xbt: 'BTC', ethereum: 'ETH', ether: 'ETH', solana: 'SOL', 'binance coin': 'BNB', binancecoin: 'BNB', ripple: 'XRP',
  cardano: 'ADA', dogecoin: 'DOGE', tron: 'TRX', toncoin: 'TON', avalanche: 'AVAX', chainlink: 'LINK', polkadot: 'DOT', polygon: 'POL',
  matic: 'POL', litecoin: 'LTC', 'bitcoin cash': 'BCH', 'shiba inu': 'SHIB', stellar: 'XLM', uniswap: 'UNI', monero: 'XMR', tether: 'USDT',
  'usd coin': 'USDC', aptos: 'APT', cosmos: 'ATOM', arbitrum: 'ARB', optimism: 'OP', hedera: 'HBAR', 'internet computer': 'ICP',
  filecoin: 'FIL', 'ethereum classic': 'ETC', near: 'NEAR', 'near protocol': 'NEAR', maker: 'MKR', zcash: 'ZEC', tezos: 'XTZ',
};

/** The largest coin with this symbol, name or CoinGecko id; on one chain if given. */
export function findCoin(q: string, chain?: string): Coin | null {
  const text = q.trim().replace(/^\$/, '');
  const known = NAMES[text.toLowerCase()];
  const all = [...(known ? bySymbol.get(known) ?? [] : []), ...(bySymbol.get(text.toUpperCase()) ?? []), ...(byName.get(norm(text)) ?? []), byId.get(text.toLowerCase())].filter((c) => c !== undefined);
  return (chain ? all.find((c) => c.at[chain]) : all[0]) ?? null;
}
export const coinAt = (address: string): Coin | null => byAddress.get(address.toLowerCase()) ?? null;

const names: Record<string, string[]> = { ETH: ['ether', 'ethereum', 'eth'], POL: ['pol', 'matic', 'polygon'], BNB: ['bnb', 'binance coin'], AVAX: ['avax', 'avalanche'], SOL: ['sol', 'solana'] };
/** True when the text means the chain's own coin, not a token. */
export const isNative = (q: string, chain: Chain): boolean => /^(native|native coin|native token|gas token|coin)$/.test(norm(q)) || (names[chain.coin] ?? []).includes(norm(q)) || q.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
