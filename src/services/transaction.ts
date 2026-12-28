import { asAddress, CHAIN_NAMES, decodeText, evmChains, findChain, isSolana, pretty, tryRead, units, withNode, type Call, type Chain } from '../kit/evm.ts';
import { nowIso } from '../kit/num.ts';
import { isSolanaAddress, LAMPORTS } from '../kit/solana.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const iso = (seconds: number) => new Date(seconds * 1000).toISOString().replace('.000', '');
const getTx = (hash: string) => (call: Call) => call('eth_getTransactionByHash', [hash]);

/** ERC-20 transfers written in the receipt, with names and decimals from each contract. */
async function tokenTransfers(call: Call, logs: any[]) {
  const moves = logs.filter((l) => l.topics[0] === TRANSFER && l.topics.length === 3);
  const contracts = [...new Set(moves.map((l) => l.address as string))].slice(0, 5);
  const about = new Map(await Promise.all(contracts.map(async (c) => {
    const [d, s] = await Promise.all([tryRead(call, c, 'decimals()', [], 'latest'), tryRead(call, c, 'symbol()', [], 'latest')].map((p) => p.catch(() => null)));
    return [c, d === null ? null : { decimals: Number(d), symbol: s ? decodeText(s) : c }] as const;
  })));
  return moves.flatMap((l) => { const t = about.get(l.address); return t ? [{ token: t.symbol, amount: units(BigInt(l.data), t.decimals), from: asAddress(l.topics[1]), to: asAddress(l.topics[2]), contract: l.address }] : []; }).slice(0, 10);
}

async function onEvm(chain: Chain, hash: string): Promise<Reply> {
  const source = (node: string, note?: string) => [{ name: `${chain.name} node (${new URL(node).hostname})`, url: `${chain.explorer}/tx/${hash}`, read_at: nowIso(), ...(note ? { note } : {}) }];
  const lookUp = async (key: string) => {
    const first = await withNode(key, getTx(hash));
    return first.value ? first : withNode(key, getTx(hash), 1).catch(() => first); // a second node, before saying it does not exist
  };
  const found = await lookUp(chain.key);
  const tx = found.value;
  if (!tx) {
    const others = await Promise.all(evmChains.filter((c) => c.key !== chain.key).map((c) => lookUp(c.key).then((r) => ({ name: c.name, state: r.value ? 'there' : 'absent' }), () => ({ name: c.name, state: 'unread' }))));
    const [elsewhere, unread] = ['there', 'unread'].map((s) => others.filter((o) => o.state === s).map((o) => o.name));
    return { fields: { tx_hash: hash, status: 'not_found', chain: chain.name }, answer: `No transaction ${hash} was found on ${chain.name}.${elsewhere.length ? ` It does exist on ${elsewhere.join(' and ')}.` : unread.length ? ` It could not be checked on ${unread.join(', ')}, and was not found on the other supported chains.` : ' It was not found on the other supported chains either.'}`, as_of: nowIso(), sources: source(found.node) };
  }
  const value = units(BigInt(tx.value), 18);
  const base = { tx_hash: hash, from: tx.from, ...(tx.to ? { to: tx.to } : {}), value_eth: Number(value), value_exact: value, native_symbol: chain.coin, chain: chain.name };
  if (!tx.blockNumber) return { fields: { ...base, status: 'pending' }, answer: `Transaction ${hash} is pending on ${chain.name}: it has been sent but is not in a block yet. It would move ${pretty(value)} ${chain.coin} from ${tx.from} to ${tx.to ?? 'a new contract'}.`, as_of: nowIso(), sources: source(found.node) };

  const { value: r, node } = await withNode(chain.key, async (call) => {
    const [receipt, block, latest] = await Promise.all([call('eth_getTransactionReceipt', [hash]), call('eth_getBlockByNumber', [tx.blockNumber, false]), call<string>('eth_blockNumber', [])]);
    if (!receipt || !block) throw new Error('receipt not available yet');
    return { receipt, time: iso(Number(block.timestamp)), confirmations: Math.max(0, Number(latest) - Number(tx.blockNumber)), moves: await tokenTransfers(call, receipt.logs ?? []) };
  });
  const status = r.receipt.status === '0x0' ? 'reverted' : 'confirmed';
  const number = Number(tx.blockNumber);
  const fee = r.receipt.gasUsed && r.receipt.effectiveGasPrice ? units(BigInt(r.receipt.gasUsed) * BigInt(r.receipt.effectiveGasPrice), 18) : null;
  const moved = r.moves.slice(0, 2).map((m) => `${pretty(m.amount)} ${m.token} from ${m.from} to ${m.to}`).join(', and ');
  return {
    fields: { ...base, status, block_number: number, ...(r.receipt.contractAddress ? { contract_created: r.receipt.contractAddress } : {}), block_time: r.time, ...(fee ? { fee_exact: fee } : {}), ...(r.moves.length ? { token_transfers: r.moves } : {}) },
    answer: `Transaction ${hash} ${status === 'confirmed' ? 'was confirmed' : 'failed and was reverted'} on ${chain.name} in block ${number} at ${r.time}. It ${status === 'confirmed' ? 'sent' : 'tried to send'} ${pretty(value)} ${chain.coin} from ${tx.from} to ${tx.to ?? `a new contract, ${r.receipt.contractAddress}`}.${moved ? ` Token transfers inside it: ${moved}${r.moves.length > 2 ? `, and ${r.moves.length - 2} more` : ''}.` : ''}`,
    as_of: nowIso(), sources: source(node, `block ${number}`), checks: { confirmations: r.confirmations },
  };
}

async function onSolana(chain: Chain, text: string): Promise<Reply> {
  const cluster = chain.key === 'solana-devnet' ? '?cluster=devnet' : '';
  const byAddress = isSolanaAddress(text);
  const { value: r, node } = await withNode(chain.key, async (call) => {
    const list: any[] = byAddress ? await call('getSignaturesForAddress', [text, { limit: 10 }]) : [{ signature: text }];
    const signature = list[0]?.signature;
    const tx = signature ? await call('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]) : null;
    return { list, signature, tx };
  });
  const source = (s: string) => [{ name: `${chain.name} node (${new URL(node).hostname})`, url: `${chain.explorer}/tx/${s}${cluster}`, read_at: nowIso(), ...(r.tx ? { note: `slot ${r.tx.slot}` } : {}) }];
  if (!r.tx) return { fields: { tx_hash: text, status: 'not_found', chain: chain.name }, answer: `No transaction ${byAddress ? 'mentioning' : ''} ${text} was found on ${chain.name}.`.replace('  ', ' '), as_of: nowIso(), sources: source(r.signature ?? text) };

  const { meta, transaction: t, slot, blockTime } = r.tx;
  const steps = [...t.message.instructions, ...(meta.innerInstructions ?? []).flatMap((i: any) => i.instructions)];
  const sends = steps.filter((i: any) => i.program === 'system' && /^transfer/.test(i.parsed?.type ?? '')).map((i: any) => i.parsed.info);
  const total = sends.reduce((s: bigint, i: any) => s + BigInt(i.lamports), 0n);
  const sol = units(total, LAMPORTS);
  const change = (list: any[] = []) => new Map(list.map((b) => [`${b.owner} ${b.mint}`, BigInt(b.uiTokenAmount.amount)]));
  const [before, after] = [change(meta.preTokenBalances), change(meta.postTokenBalances)];
  const decimals = new Map([...(meta.preTokenBalances ?? []), ...(meta.postTokenBalances ?? [])].map((b: any) => [b.mint, b.uiTokenAmount.decimals]));
  const moves = [...new Set([...before.keys(), ...after.keys()])].map((k) => { const [owner, mint] = k.split(' '); const d = (after.get(k) ?? 0n) - (before.get(k) ?? 0n); return { owner, mint, change: (d < 0n ? '-' : '') + units(d < 0n ? -d : d, decimals.get(mint)) }; }).filter((m) => m.change !== '0');
  const signer = t.message.accountKeys.find((k: any) => k.signer)?.pubkey;
  const to = sends.length === 1 ? sends[0].destination : undefined;
  const status = meta.err ? 'reverted' : 'confirmed';
  return {
    fields: { tx_hash: r.signature, status, from: signer, ...(to ? { to } : {}), block_number: slot, chain: chain.name, amount_native: Number(sol), native_symbol: 'SOL', block_time: blockTime ? iso(blockTime) : undefined, ...(moves.length ? { token_balance_changes: moves.slice(0, 10) } : {}), ...(byAddress ? { looked_up_by_address: text, transactions_found: r.list.map((x) => x.signature) } : {}) },
    answer: `${byAddress ? `The latest transaction mentioning ${text} is ${r.signature}. It` : `Transaction ${r.signature}`} ${status === 'confirmed' ? 'was confirmed' : 'failed'} on ${chain.name} in slot ${slot}${blockTime ? ` at ${iso(blockTime)}` : ''}. ${total ? `It moved ${pretty(sol)} SOL${to ? ` from ${sends[0].source} to ${to}` : ` in ${sends.length} transfers`}.` : 'It moved no SOL apart from fees.'} ${moves.length ? `Token balances changed: ${moves.slice(0, 3).map((m) => `${m.change} of ${m.mint} for ${m.owner}`).join('; ')}.` : 'No token balances changed.'}`,
    as_of: nowIso(), sources: source(r.signature), limits: ['block_number is the Solana slot.'],
  };
}

export const transaction: Service = {
  id: 'transaction',
  intent: 'ONCHAIN_TX_LOOKUP_GENERAL',
  title: 'Last Mile Transaction Lookup',
  description: 'Status, block, sender, recipient, amount and token transfers of a blockchain transaction. Covers Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Sepolia, Solana and Solana devnet.',
  params: [
    { name: 'tx_hash', type: 'string', required: true, description: 'Transaction hash (0x and 64 characters) or Solana signature. On Solana, an address also works and gives its latest transaction.', aliases: ['hash', 'transaction_hash', 'txid', 'tx', 'signature', 'transaction', 'q'] },
    { name: 'chain', type: 'string', required: true, description: 'Chain name, such as ethereum, base, arbitrum, polygon, bsc or solana.', aliases: ['network', 'blockchain', 'chain_id'] },
  ],
  example: { tx_hash: '0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060', chain: 'ethereum' },
  mapping: {
    input: { tx_hash: { from: 'tx_hash' }, chain: { from: 'chain' } },
    output: Object.fromEntries(['tx_hash', 'status', 'from', 'to', 'block_number', 'value_eth'].map((f) => [f, { path: f }])),
  },
  async run(q) {
    const chain = findChain(q.chain);
    if (!chain) return { fields: { tx_hash: q.tx_hash, requested_chain: q.chain }, answer: `The chain "${q.chain}" is not supported, so this transaction was not looked up. Supported: ${CHAIN_NAMES}.`, sources: [] };
    const text = q.tx_hash.replace(/^https?:\/\/.*\//, '').replace(/\?.*$/, '').trim();
    if (isSolana(chain)) {
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,90}$/.test(text)) throw new BadInput(`"${q.tx_hash}" is not a Solana transaction signature.`);
      return onSolana(chain, text);
    }
    if (!/^(0x)?[0-9a-fA-F]{64}$/.test(text)) throw new BadInput(`"${q.tx_hash}" is not a transaction hash. It should be 0x and 64 characters.`);
    return onEvm(chain, `0x${text.replace(/^0x/i, '').toLowerCase()}`);
  },
};
