import { postJson } from './fetch.ts';
import { keccak256 } from './keccak.ts';
import { norm } from './text.ts';
import { BadInput, SourcesDown } from './types.ts';

export type Chain = { key: string; name: string; coin: string; id: number; nodes: string[]; explorer: string };
const evm = (key: string, name: string, coin: string, id: number, explorer: string, ...nodes: string[]): Chain => ({ key, name, coin, id, explorer, nodes });
export const chains: Chain[] = [
  evm('ethereum', 'Ethereum', 'ETH', 1, 'https://etherscan.io', 'https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'),
  evm('base', 'Base', 'ETH', 8453, 'https://basescan.org', 'https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.drpc.org'),
  evm('arbitrum', 'Arbitrum One', 'ETH', 42161, 'https://arbiscan.io', 'https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc'),
  evm('optimism', 'OP Mainnet', 'ETH', 10, 'https://optimistic.etherscan.io', 'https://optimism-rpc.publicnode.com', 'https://mainnet.optimism.io'),
  evm('polygon', 'Polygon', 'POL', 137, 'https://polygonscan.com', 'https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org'),
  evm('bsc', 'BNB Smart Chain', 'BNB', 56, 'https://bscscan.com', 'https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'),
  evm('avalanche', 'Avalanche C-Chain', 'AVAX', 43114, 'https://snowtrace.io', 'https://avalanche-c-chain-rpc.publicnode.com', 'https://api.avax.network/ext/bc/C/rpc'),
  evm('sepolia', 'Ethereum Sepolia', 'ETH', 11155111, 'https://sepolia.etherscan.io', 'https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'),
  evm('solana', 'Solana', 'SOL', 0, 'https://solscan.io', 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'),
  evm('solana-devnet', 'Solana devnet', 'SOL', 0, 'https://solscan.io', 'https://api.devnet.solana.com'),
];
const byKey = new Map(chains.map((c) => [c.key, c]));
export const chainByKey = (key: string): Chain => byKey.get(key)!;
export const evmChains = chains.filter((c) => c.id);
export const isSolana = (c: Chain): boolean => c.id === 0;
export const isTestNetwork = (c: Chain): boolean => c.key === 'sepolia' || c.key === 'solana-devnet';
export const CHAIN_NAMES = chains.map((c) => c.name).join(', ');

const others: Record<string, string> = {
  eth: 'ethereum', mainnet: 'ethereum', erc20: 'ethereum', arb: 'arbitrum', op: 'optimism', matic: 'polygon', pol: 'polygon', 'polygon pos': 'polygon',
  bnb: 'bsc', binance: 'bsc', 'bnb smart': 'bsc', 'binance smart': 'bsc', bep20: 'bsc', avax: 'avalanche', 'avalanche c': 'avalanche', 'avax c': 'avalanche',
  'ethereum sepolia': 'sepolia', 'eth sepolia': 'sepolia', 'sepolia testnet': 'sepolia', sol: 'solana', spl: 'solana', 'solana mainnet beta': 'solana', 'solana devnet': 'solana-devnet', devnet: 'solana-devnet',
};

/** Finds a chain by name, short name or chain number. */
export function findChain(text: string): Chain | null {
  let k = norm(text).replace(/^(eip155|the) /, '');
  for (let before = ''; k && k !== before;) {
    const hit = byKey.get(k) ?? byKey.get(others[k] ?? '') ?? chains.find((c) => (c.id && String(c.id) === k) || norm(c.name) === k);
    if (hit) return hit;
    before = k;
    k = k.replace(/ (mainnet|chain|network|blockchain|l1|l2|layer 1|layer 2)$/, '');
  }
  const [, name, aside] = /^([^()]+)\(([^()]+)\)\s*$/.exec(text) ?? []; // "Polygon (MATIC)"
  if (!name || /test|dev|sepolia|goerli|holesky|hoodi|amoy|fuji|nova/i.test(aside)) return null;
  const [main, other] = [findChain(name), findChain(aside)];
  return other && other !== main ? null : main;
}

/** The contract refused the call. Another node would say the same. */
export class Reverted extends Error {}
export type Call = <T = any>(method: string, params: unknown[]) => Promise<T>;

/** Runs a group of reads on one node, so they agree with each other. Moves to the next node when one fails. */
export async function withNode<T>(key: string, work: (call: Call, node: string) => Promise<T>, skip = 0): Promise<{ value: T; node: string }> {
  const { nodes, name } = chainByKey(key);
  for (const node of nodes.slice(skip)) {
    const call: Call = async (method, params) => {
      const r = await postJson<any>(node, { jsonrpc: '2.0', id: 1, method, params }, { timeoutMs: 6000 });
      if (r.error) {
        if (/revert|invalid opcode|out of gas/i.test(r.error.message ?? '')) throw new Reverted(r.error.message);
        throw new Error(`${method}: ${r.error.message ?? 'refused'}`);
      }
      return r.result;
    };
    try {
      return { value: await work(call, node), node };
    } catch (e) {
      if (e instanceof Reverted || e instanceof BadInput) throw e;
      console.warn(`source failed: ${new URL(node).hostname}: ${(e as Error).message}`);
    }
  }
  throw new SourcesDown(`No public ${name} node answered just now. Try again shortly.`);
}

export const selector = (signature: string): string => keccak256(signature).slice(0, 10);
export const word = (address: string): string => address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
export const asAddress = (w: string): string => `0x${w.replace(/^0x/, '').slice(-40)}`;
export const isAddress = (s: string): boolean => /^0x[0-9a-fA-F]{40}$/.test(s);
export const ZERO = `0x${'0'.repeat(40)}`;

/** Calls a contract function that takes nothing, or addresses only. */
export const read = (call: Call, to: string, signature: string, args: string[], block: string): Promise<string> =>
  call('eth_call', [{ to, data: selector(signature) + args.map(word).join('') }, block]);

/** The same, with null when the contract has no such function. */
export const tryRead = (call: Call, to: string, signature: string, args: string[], block: string): Promise<string | null> =>
  read(call, to, signature, args, block).then((r) => (r === '0x' ? null : r), (e) => { if (e instanceof Reverted) return null; throw e; });

export function decodeText(hex: string): string {
  const b = Buffer.from(hex.replace(/^0x/, ''), 'hex');
  if (b.length === 0) return '';
  const raw = b.length <= 32 ? b : b.subarray(64, 64 + Number(BigInt(`0x${b.subarray(32, 64).toString('hex') || '0'}`)));
  return raw.toString('utf8').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
}

/** Whole units with every digit kept. */
export function units(amount: bigint, decimals: number): string {
  const s = amount.toString().padStart(decimals + 1, '0');
  const tail = decimals ? s.slice(-decimals).replace(/0+$/, '') : '';
  return (decimals ? s.slice(0, -decimals) : s) + (tail ? `.${tail}` : '');
}
/** The same with thousands separators, for sentences. */
export const pretty = (s: string): string => { const [a, b] = s.split('.'); return a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? `.${b}` : ''); };

export function namehash(name: string): string {
  let node = Buffer.alloc(32);
  for (const label of name.split('.').reverse()) node = Buffer.from(keccak256(Buffer.concat([node, Buffer.from(keccak256(label).slice(2), 'hex')])).slice(2), 'hex');
  return `0x${node.toString('hex')}`;
}

const REGISTRY = { ethereum: '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e', base: '0xB94704422c2a1E396835A571837Aa5AE53285a95' };
/** The address behind an ENS name. Null when the name has none, 'offchain' when its owner keeps it on a server of their own. */
export async function resolveEns(name: string): Promise<string | null | 'offchain'> {
  const text = name.toLowerCase(), node = namehash(text);
  const where = text.endsWith('.base.eth') ? 'base' : 'ethereum'; // Base keeps its names on Base
  const { value } = await withNode(where, async (call) => {
    const resolverOf = async (n: string) => asAddress(await read(call, REGISTRY[where], 'resolver(bytes32)', [namehash(n)], 'latest'));
    const resolver = await resolverOf(text);
    if (resolver !== ZERO) {
      const a = await tryRead(call, resolver, 'addr(bytes32)', [node], 'latest');
      return a === null ? 'offchain' : asAddress(a) === ZERO ? null : asAddress(a);
    }
    const parent = text.split('.').slice(1).join('.');
    const above = where === 'ethereum' && parent.includes('.') ? await resolverOf(parent) : ZERO;
    if (above === ZERO) return null;
    // A parent may answer for all names below it (ENSIP-10).
    const all = await call<string>('eth_call', [{ to: above, data: `${selector('supportsInterface(bytes4)')}9061b923${'0'.repeat(56)}` }, 'latest']).catch(() => '0x');
    return all !== '0x' && BigInt(all) === 1n ? 'offchain' : null;
  });
  return value;
}

export type Block = { hex: string; number: number; time: string };
/** A block to read at: the one asked for, or a very recent one that every node already has. */
export async function pickBlock(call: Call, asked?: string): Promise<Block> {
  let n: number;
  const text = (asked ?? '').replace(/\b(the|at|block|number|height)\b/gi, '').replace(/[,_\s#:]/g, '');
  if (text && !/^(latest|newest|current|now|head|last|mostrecent|pending|safe|finali[sz]ed)$/i.test(text)) {
    n = Number(text);
    if (!Number.isInteger(n) || n < 0) throw new BadInput(`"${asked}" is not a block number.`);
  } else {
    n = Number(await call<string>('eth_blockNumber', [])) - 2;
  }
  const b = await call('eth_getBlockByNumber', [`0x${n.toString(16)}`, false]);
  if (!b) throw text ? new BadInput(`Block ${n} does not exist yet.`) : new Error('block not found');
  return { hex: `0x${n.toString(16)}`, number: n, time: new Date(Number(b.timestamp) * 1000).toISOString().replace('.000', '') };
}
