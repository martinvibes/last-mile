import { asAddress, CHAIN_NAMES, decodeText, evmChains, findChain, isSolana, pretty, tryRead, units, withNode, type Call, type Chain } from '../kit/evm.ts';
import { nowIso } from '../kit/num.ts';
import { isSolanaAddress, LAMPORTS } from '../kit/solana.ts';
import { coinAt, findCoin } from '../kit/tokens.ts';
import { BadInput, type Reply, type Service } from '../kit/types.ts';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ERC1155_ONE = '0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62';
const ERC1155_MANY = '0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb';
const iso = (seconds: number) => new Date(seconds * 1000).toISOString().replace('.000', '');
const getTx = (hash: string) => (call: Call) => call('eth_getTransactionByHash', [hash]);

type Move = { contract: string; from: string; to: string; amount: bigint; id?: bigint };
/** The token transfers one log entry records: ERC-20, ERC-721, and single or batch ERC-1155. */
function movesIn({ address: contract, topics: [kind, a, b, c], data }: any): Move[] {
  const w = ((data ?? '').slice(2).match(/.{64}/g) ?? []).map((x: string) => BigInt(`0x${x}`)) as bigint[];
  if (kind === TRANSFER && c) return [{ contract, from: asAddress(a), to: asAddress(b), id: BigInt(c), amount: 1n }];
  if (kind === TRANSFER && b && w.length) return [{ contract, from: asAddress(a), to: asAddress(b), amount: w[0] }];
  if (!c) return [];
  if (kind === ERC1155_ONE && w.length > 1) return [{ contract, from: asAddress(b), to: asAddress(c), id: w[0], amount: w[1] }];
  if (kind !== ERC1155_MANY || w.length < 2) return [];
  const list = (offset: bigint) => { const i = Number(offset) / 32; return w.slice(i + 1, i + 1 + Number(w[i] ?? 0n)); };
  const amounts = list(w[1]);
  return list(w[0]).map((id, i) => ({ contract, from: asAddress(b), to: asAddress(c), id, amount: amounts[i] ?? 0n }));
}

/** All transfers in the receipt: how many, and ten of them with names and decimals from each contract. The sender's own come first. */
async function tokenTransfers(call: Call, logs: any[], sender: string, chain: Chain) {
  const all = logs.flatMap(movesIn);
  const own = (m: Move) => m.from === sender.toLowerCase() || m.to === sender.toLowerCase();
  const shown = [...all.filter(own), ...all.filter((m) => !own(m))].slice(0, 10);
  const about = new Map(await Promise.all([...new Set(shown.map((m) => m.contract))].map(async (c) => {
    const [d, s] = await Promise.all([shown.some((m) => m.contract === c && m.id === undefined) ? tryRead(call, c, 'decimals()', [], 'latest') : null, tryRead(call, c, 'symbol()', [], 'latest')].map((p) => Promise.resolve(p).catch(() => null)));
    const symbol = (s && decodeText(s)) || c, known = !!coinAt(c)?.at[chain.key];
    // Any contract can call itself USDC. The token list says which one is.
    const coin = known || symbol === c ? null : findCoin(symbol, chain.key), listed = coin?.symbol === symbol.trim().toUpperCase() ? coin.at[chain.key] : undefined;
    return [c, { decimals: d === null ? null : Number(d), symbol, known: known || symbol === c, listed }] as const;
  })));
  return { count: all.length, list: shown.map(({ contract, from, to, amount, id }) => {
    const { decimals, symbol: token, listed } = about.get(contract)!;
    return id !== undefined ? { token, token_id: String(id), amount: String(amount), from, to, contract } : { token, ...(decimals === null ? { amount_raw: String(amount) } : { amount: units(amount, decimals) }), from, to, contract, ...(listed ? { listed_contract: listed } : {}) };
  }), unknown: new Set([...about].filter(([, a]) => !a.known).map(([c]) => c)) };
}
type Shown = Awaited<ReturnType<typeof tokenTransfers>>['list'][number];
/** One transfer in words. A token that is not on the token list is told with its contract, and never by a name that belongs to another. */
function named(m: Shown, unknown: Set<string>, chain: Chain): string {
  if ('token_id' in m) return `${m.amount === '1' ? '' : `${m.amount} of `}${m.token} #${m.token_id}`;
  const [much, smallest] = 'amount' in m ? [pretty(m.amount!), ''] : [m.amount_raw, ' in its smallest unit'];
  if (m.listed_contract) return `${much} units${smallest} of the token at ${m.contract}, which calls itself ${m.token} but is not the ${m.token} listed for ${chain.name} (${m.listed_contract}),`;
  return `${smallest ? `${m.token} (amount ${much}${smallest})` : `${much} ${m.token}`}${unknown.has(m.contract) ? ` (contract ${m.contract})` : ''}`;
}

/** Receipts from before October 2017 may carry no status. Another node may know it; otherwise the gas shows it, or it stays open. */
async function outcome(chain: Chain, tx: any, receipt: any): Promise<'confirmed' | 'reverted' | undefined> {
  const status = receipt.status ?? (await withNode(chain.key, (call) => call('eth_getTransactionReceipt', [tx.hash]), 1).then((r) => r.value?.status, () => undefined));
  if (status !== undefined && status !== null) return BigInt(status) ? 'confirmed' : 'reverted';
  const used = Number(receipt.gasUsed);
  return receipt.logs?.length || used < Number(tx.gas) || used === 21000 ? 'confirmed' : undefined; // a failure then burned all gas and left no logs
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
    return { receipt, time: iso(Number(block.timestamp)), confirmations: Math.max(0, Number(latest) - Number(tx.blockNumber)), moves: await tokenTransfers(call, receipt.logs ?? [], tx.from, chain) };
  });
  const status = await outcome(chain, { ...tx, hash }, r.receipt);
  const number = Number(tx.blockNumber);
  const fee = r.receipt.gasUsed && r.receipt.effectiveGasPrice ? units(BigInt(r.receipt.gasUsed) * BigInt(r.receipt.effectiveGasPrice) + BigInt(r.receipt.l1Fee ?? 0), 18) : null; // l1Fee: what Base and Optimism charge for writing to Ethereum
  const [worth, ends] = [`${pretty(value)} ${chain.coin}`, `from ${tx.from} to ${tx.to ?? `a new contract, ${r.receipt.contractAddress}`}`];
  const moved = r.moves.list.slice(0, 2).map((m) => `${named(m, r.moves.unknown, chain)} from ${m.from} to ${m.to}`).join(', and ');
  return {
    fields: { ...base, ...(status ? { status } : {}), block_number: number, ...(r.receipt.contractAddress ? { contract_created: r.receipt.contractAddress } : {}), block_time: r.time, ...(fee ? { fee_exact: fee } : {}), ...(r.moves.count ? { token_transfer_count: r.moves.count, token_transfers: r.moves.list } : {}) },
    answer: `Transaction ${hash} on ${chain.name} ${status === 'confirmed' ? 'is confirmed' : status ? 'failed and was reverted' : 'was mined'} in block ${number}, ${ends}, ${status === 'reverted' ? `so its value of ${worth} did not move` : `with a value of ${worth}`}. It was mined at ${r.time}${fee ? ` and cost ${pretty(fee)} ${chain.coin} in fees` : ''}.${status ? '' : ' Its receipt is from before October 2017 and does not say whether it succeeded. It used up all its gas, as failed ones did.'}${moved ? ` Token transfers inside it: ${moved}${r.moves.count > 2 ? `, and ${r.moves.count - 2} more` : ''}.` : ''}`,
    as_of: nowIso(), sources: source(node, `block ${number}`), checks: { confirmations: r.confirmations },
  };
}

async function onSolana(chain: Chain, text: string): Promise<Reply> {
  const cluster = chain.key === 'solana-devnet' ? '?cluster=devnet' : '';
  const byAddress = isSolanaAddress(text);
  const { value: r, node } = await withNode(chain.key, async (call) => {
    const list: any[] = byAddress ? await call('getSignaturesForAddress', [text, { limit: 10 }]) : [{ signature: text }];
    const signature = list[0]?.signature;
    const tx = signature ? await call('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]) : null;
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
  const changes = (meta.postBalances ?? []).map((b: number, i: number) => BigInt(b) - BigInt(meta.preBalances[i]) + (i ? 0n : BigInt(meta.fee))) as bigint[]; // the first account pays the fee
  const net = changes[0] ?? 0n;
  const change_sol = units(net < 0n ? -net : net, LAMPORTS);
  const [fee, payer] = [units(BigInt(meta.fee), LAMPORTS), t.message.accountKeys[0]?.pubkey]; // the first account pays the fee
  const to = sends.length === 1 ? sends[0].destination : undefined;
  const status = meta.err ? 'reverted' : 'confirmed';
  return {
    fields: { tx_hash: r.signature, status, from: signer, ...(to ? { to } : {}), block_number: slot, chain: chain.name, ...(total || !net ? { amount_native: Number(sol) } : {}), native_symbol: 'SOL', ...(net ? { signer_sol_change: (net < 0n ? '-' : '') + change_sol } : {}), block_time: blockTime ? iso(blockTime) : undefined, fee_exact: fee, ...(moves.length ? { token_balance_changes: moves.slice(0, 10) } : {}), ...(byAddress ? { looked_up_by_address: text, transactions_found: r.list.map((x) => x.signature) } : {}) },
    answer: `${byAddress ? `The latest transaction mentioning ${text} is ${r.signature}, which` : `Transaction ${r.signature}`} on ${chain.name} ${status === 'confirmed' ? 'is confirmed' : 'failed'} in slot ${slot}${blockTime ? ` at ${iso(blockTime)}` : ''}. ${total ? `It ${meta.err ? 'tried to move' : 'moved'} ${pretty(sol)} SOL${to ? ` from ${sends[0].source} to ${to}` : ` in ${sends.length} transfers`}.` : changes.some(Boolean) ? '' : 'It moved no SOL apart from fees.'}${net && !(to && sends[0].source === signer && -net === total) ? ` Its signer ${signer} ended with ${pretty(change_sol)} SOL ${net < 0n ? 'less' : 'more'}, not counting the fee.` : ''} The fee of ${fee} SOL was paid by ${payer}. ${moves.length ? `Token balances changed: ${moves.slice(0, 3).map((m) => `${m.change.startsWith('-') ? '' : '+'}${pretty(m.change)} ${coinAt(m.mint)?.symbol ?? `of ${m.mint}`} for ${m.owner}`).join('; ')}.` : 'No token balances changed.'}`.replace(/ {2,}/g, ' '),
    as_of: nowIso(), sources: source(r.signature), checks: { fee_payer: payer, fee_sol: fee }, limits: ['block_number is the Solana slot.'],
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
    if (isSolana(chain)) {
      const text = /(?<![A-Za-z0-9])[1-9A-HJ-NP-Za-km-z]{32,90}(?![A-Za-z0-9])/.exec(q.tx_hash)?.[0]; // it may come inside a link or a sentence
      if (!text) throw new BadInput(`"${q.tx_hash}" is not a Solana transaction signature.`);
      return onSolana(chain, text);
    }
    const text = /(?<![A-Za-z0-9])(?:0x)?([0-9a-fA-F]{64})(?![A-Za-z0-9])/i.exec(q.tx_hash)?.[1];
    if (!text) throw new BadInput(`"${q.tx_hash}" is not a transaction hash. It should be 0x and 64 characters.`);
    return onEvm(chain, `0x${text.toLowerCase()}`);
  },
};
