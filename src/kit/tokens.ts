import data from '../../data/tokens.json' with { type: 'json' };
import type { Chain } from './evm.ts';
import { norm } from './text.ts';

/** Addresses by chain. The first chain is the one CoinGecko lists as the coin's home. */
export type Coin = { id: string; symbol: string; name: string; at: Record<string, string> };
const coins: Coin[] = data.coins.map(([id, symbol, name, at]: any[]) => ({ id, symbol, name, at })); // largest first
/** Well-known versions of a token that CoinGecko lists under another name or not at all. Each symbol was read from its contract on 27 Dec 2026. */
export const EXTRA: Record<string, Record<string, string>> = {
  bsc: { USDT: '0x55d398326f99059ff775485246999027b3197955', USDC: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', ETH: '0x2170ed0880ac9a755fd29b2688956bd959f933f8', DAI: '0x1af3f329e8be154074d8769d1ffa4ee058b1dbc3', WBNB: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c' },
  polygon: { WPOL: '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270', WMATIC: '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270', USDT: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', WETH: '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619', DAI: '0x8f3cf7ad23cd3cadbd9735aff958023239c6a063' },
  arbitrum: { USDT: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', WETH: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', DAI: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1', WBTC: '0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f' },
  optimism: { USDT: '0x94b008aa00579c1307b0ef2c499ad98a8ce58e58', WETH: '0x4200000000000000000000000000000000000006', DAI: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1' },
  base: { USDT: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2', WETH: '0x4200000000000000000000000000000000000006', DAI: '0x50c5725949a6f0c72e6c4a641f24049a917db0cb', CBBTC: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf' },
  avalanche: { WAVAX: '0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7' },
  ethereum: {
    MATIC: '0x7d1afa7b718fb893db30a3abc0cfc608aacfebb0', // the old token, still on Ethereum beside POL
    WETH: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', WBTC: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', STETH: '0xae7ab96520de3a18e5e111b5eaab095312d7fe84', WSTETH: '0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0', MKR: '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2', CBBTC: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf',
    CBETH: '0xbe9895146f7af43049ca1c1ae358b0541ea49704', RETH: '0xae78736cd615f374d3085123a210448e74fc6393', WEETH: '0xcd5fe23c85820f7b72d0926fc9b05b43e359b7ee', BAL: '0xba100000625a3754423978a60c9317c58a424e3d', BLUR: '0x5283d291dbcf85356a21ba090e6db59121208b44', SUSDE: '0x9d39a5de30e57443bff2a8307a4256c8797a3497',
  },
  sepolia: { USDC: '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', WETH: '0xfff9976782d46cc05630d1f6ebab18b2324d6b14', LINK: '0x779877a7b0d9e8603169ddbd7836e478b4624789' },
  'solana-devnet': { USDC: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' },
};
// Ethereum first, so a token this list adds has its home there.
for (const [chain, list] of Object.entries(EXTRA).sort(([a], [b]) => Number(b === 'ethereum') - Number(a === 'ethereum'))) for (const [symbol, address] of Object.entries(list)) {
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
  cardano: 'ADA', dogecoin: 'DOGE', tron: 'TRX', toncoin: 'GRAM', 'the open network': 'GRAM', avalanche: 'AVAX', chainlink: 'LINK', polkadot: 'DOT', polygon: 'POL',
  litecoin: 'LTC', 'bitcoin cash': 'BCH', 'shiba inu': 'SHIB', stellar: 'XLM', uniswap: 'UNI', monero: 'XMR', tether: 'USDT',
  'usd coin': 'USDC', aptos: 'APT', cosmos: 'ATOM', arbitrum: 'ARB', optimism: 'OP', hedera: 'HBAR', 'internet computer': 'ICP',
  filecoin: 'FIL', 'ethereum classic': 'ETC', near: 'NEAR', 'near protocol': 'NEAR', maker: 'MKR', zcash: 'ZEC', tezos: 'XTZ',
};

/** Coins that changed their symbol one for one, new symbol first. Some exchanges still list the old one. */
const RENAMED: Record<string, string> = { GRAM: 'TON', POL: 'MATIC', RENDER: 'RNDR', A: 'EOS', XNO: 'NANO', KAIA: 'KLAY' };
export const oldSymbol = (symbol: string): string | undefined => RENAMED[symbol];
const newSymbol = (symbol: string) => Object.keys(RENAMED).find((k) => RENAMED[k] === symbol);

/** The largest coin with this symbol, name or CoinGecko id; on one chain if given. */
export function findCoin(q: string, chain?: string): Coin | null {
  const text = q.trim().replace(/^\$/, '');
  const checked = chain && EXTRA[chain]?.[text.toUpperCase()];
  if (checked) return coinAt(checked);
  const known = NAMES[text.toLowerCase()] ?? newSymbol(text.toUpperCase());
  const all = [...(known ? bySymbol.get(known) ?? [] : []), ...(bySymbol.get(text.toUpperCase()) ?? []), ...(byName.get(norm(text)) ?? []), byId.get(text.toLowerCase())].filter((c) => c !== undefined);
  return (chain ? all.find((c) => c.at[chain]) : all[0]) ?? null;
}
export const coinAt = (address: string): Coin | null => byAddress.get(address.toLowerCase()) ?? null;

const names: Record<string, string[]> = { ETH: ['ether', 'ethereum', 'eth'], POL: ['pol', 'matic', 'polygon'], BNB: ['bnb', 'binance coin'], AVAX: ['avax', 'avalanche'], SOL: ['sol', 'solana'] };
/** True when the text means the chain's own coin, not a token. */
export const isNative = (q: string, chain: Chain): boolean => /^(native|native coin|native token|gas token|coin)$/.test(norm(q)) || (names[chain.coin] ?? []).includes(norm(q)) || q.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
