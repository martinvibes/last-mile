// Builds data/tokens.json: contract addresses of the 1,000 largest coins, from CoinGecko. Usage: node scripts/build-tokens.ts
import { writeFileSync } from 'node:fs';
const api = 'https://api.coingecko.com/api/v3';
const get = async (path: string): Promise<any> => {
  for (let i = 0; ; i++) {
    try { const r = await fetch(api + path, { signal: AbortSignal.timeout(90_000) }); if (r.ok) return await r.json(); throw new Error(String(r.status)); }
    catch (e) { if (i === 5) throw e; console.log(path.slice(0, 40), (e as Error).message, 'waiting'); await new Promise((ok) => setTimeout(ok, 20_000)); }
  }
};
const chains: Record<string, string> = { ethereum: 'ethereum', base: 'base', 'arbitrum-one': 'arbitrum', 'optimistic-ethereum': 'optimism', 'polygon-pos': 'polygon', 'binance-smart-chain': 'bsc', avalanche: 'avalanche', solana: 'solana' };
const list = new Map<string, any>((await get('/coins/list?include_platform=true')).map((c: any) => [c.id, c]));
const coins: unknown[] = [];
for (const page of [1, 2, 3, 4]) {
  for (const m of await get(`/coins/markets?vs_currency=usd&per_page=250&page=${page}`)) {
    const at = Object.entries(list.get(m.id)?.platforms ?? {}).filter(([k, v]) => chains[k] && v).map(([k, v]) => [chains[k], v]);
    coins.push([m.id, m.symbol.toUpperCase(), m.name, Object.fromEntries(at)]);
  }
}
writeFileSync('data/tokens.json', JSON.stringify({ source: 'CoinGecko', built: new Date().toISOString().slice(0, 10), coins }));
console.log(coins.length, 'coins');
