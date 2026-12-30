import { getJson, HttpError, postJson, stamped, within } from '../kit/fetch.ts';
import { BadInput, SourcesDown, type Service } from '../kit/types.ts';

const NODES = [
  { name: 'PublicNode beacon node', base: 'https://ethereum-beacon-api.publicnode.com' },
  { name: 'ChainSafe Lodestar beacon node', base: 'https://lodestar-mainnet.chainsafe.io' },
];
const FAR = 2n ** 64n - 1n;
const GENESIS = 1606824023, EPOCH_SECONDS = 384;
const dayOf = (epoch: bigint) => new Date((GENESIS + Number(epoch) * EPOCH_SECONDS) * 1000).toISOString().slice(0, 10);
const gwei = (x: number) => x.toLocaleString('en-US');
const eth = (x: number) => Number((x / 1e9).toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 });

/** The index, or the public key, which beacon nodes take in the same place. */
function readIndex(s: string): number | string {
  const key = /^(?:(?:ethereum\s+)?validator(?:\s+(?:public\s*key|pubkey))?\s*:?\s*)?(?:0x)?([0-9a-f]{96})$/i.exec(s.trim());
  if (key) return `0x${key[1].toLowerCase()}`;
  const m = /^(?:(?:ethereum\s+)?validator(?:\s+index)?\s*)?[#:]?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.0+)?$/i.exec(s.trim()) ?? (s.match(/\d+/g)?.length === 1 ? /\bvalidator\s*(?:index|number|no\.?)?\s*#?\s*(\d+)\b/i.exec(s) : null);
  const n = m ? Number(m[1].replace(/,/g, '')) : NaN;
  if (!Number.isInteger(n) || n > 1_000_000_000) throw new BadInput(`"${s}" is not a validator index or public key. Send a whole number, such as 206, or the key's 0x and 96 characters.`);
  return n;
}

type State = { data: { index?: string; balance: string; status: string; validator: { pubkey: string; effective_balance: string; slashed: boolean; activation_epoch: string; exit_epoch: string } } };
type Rewards = { data: { ideal_rewards: { effective_balance: string; head: string; target: string; source: string }[]; total_rewards: { head: string; target: string; source: string }[] } };
const STATUS: Record<string, string> = {
  pending_initialized: 'waiting to be activated', pending_queued: 'waiting in the activation queue', active_ongoing: 'active', active_exiting: 'active and leaving', active_slashed: 'slashed and being removed',
  exited_unslashed: 'exited, waiting for its withdrawal', exited_slashed: 'exited after being slashed', withdrawal_possible: 'exited and can be withdrawn', withdrawal_done: 'exited and fully withdrawn',
};

/** How much of the possible attestation reward was earned in the last three finished epochs the node still holds. */
async function recent(base: string, index: number, epoch: number) {
  const epochs = [epoch - 4, epoch - 3, epoch - 2];
  // The performance is extra, so it may take five seconds and no more.
  const got = await Promise.all(epochs.map((e) => within(5000, postJson<Rewards>(`${base}/eth/v1/beacon/rewards/attestations/${e}`, [String(index)], { timeoutMs: 5000 }).then((r) => {
    const mine = r.data.total_rewards[0], ideal = r.data.ideal_rewards;
    if (!mine) return null;
    return { mine: Number(mine.head) + Number(mine.target) + Number(mine.source), missed: Number(mine.target) <= 0 && Number(mine.source) <= 0, ideal };
  })).catch(() => null)));
  return (effective: string) => {
    let earned = 0, possible = 0, missed = 0, n = 0;
    for (const g of got) {
      const best = g?.ideal.find((x) => x.effective_balance === effective);
      if (!g || !best) continue;
      n++; earned += Math.max(0, g.mine); possible += Number(best.head) + Number(best.target) + Number(best.source);
      if (g.missed) missed++;
    }
    return n && possible ? { epochs_measured: n, from_epoch: epochs[0], to_epoch: epochs[2], epochs_missed: missed, attestation_reward_pct: Number(((earned / possible) * 100).toFixed(1)) } : null;
  };
}

export const validator: Service = {
  id: 'validator',
  intent: 'VALIDATOR_PERFORMANCE_VERIFY_GENERAL',
  title: 'Last Mile Ethereum Validator Check',
  description: "Reads an Ethereum validator's effective balance in gwei, balance, status and slashing record from the beacon chain at a stated slot, and measures how much of the possible attestation reward it earned in the last few epochs.",
  params: [{ name: 'validator_index', type: 'integer', required: true, description: 'Ethereum mainnet validator index, such as 206.', aliases: ['index', 'validator', 'validator_id', 'id', 'key', 'query', 'q'] }],
  example: { validator_index: '206' },
  mapping: { input: { validator_index: { from: 'validator_index' } }, output: { effective_balance: { path: 'effective_balance', unit: 'gwei' } } },
  async run(q) {
    const asked = readIndex(q.validator_index);
    for (const n of NODES) {
      const url = `${n.base}/eth/v1/beacon/states/head/validators/${asked}`;
      try {
        const { value, read_at } = await stamped(url, 60_000, async () => {
          const slot = Number((await getJson<any>(`${n.base}/eth/v1/beacon/headers/head`, { timeoutMs: 5000 })).data.header.message.slot);
          const state = await getJson<State>(url, { timeoutMs: 6000 }).then((r) => r.data).catch((e) => { if (e instanceof HttpError && e.status === 404) return null; throw e; });
          const active = state?.status.startsWith('active'), index = Number(state?.index ?? asked);
          return { slot, state, index, performance: active ? (await recent(n.base, index, Math.floor(slot / 32)))(state!.validator.effective_balance) : null, active };
        });
        const { slot, state, performance, active, index } = value, name = typeof asked === 'number' ? `index ${asked}` : `public key ${asked}`;
        const source = { name: n.name, url, read_at, note: `slot ${slot}` };
        if (!state) return { fields: { ...(typeof asked === 'number' ? { validator_index: asked } : { public_key: asked }), found: false, slot }, answer: `There is no validator with ${name} on Ethereum mainnet at slot ${slot}, so it has no effective balance.`, as_of: read_at, sources: [source] };
        const v = state.validator, effective = Number(v.effective_balance), balance = Number(state.balance);
        const [from, to] = [BigInt(v.activation_epoch), BigInt(v.exit_epoch)];
        return {
          fields: {
            effective_balance: effective, unit: 'gwei', validator_index: index, effective_balance_eth: effective / 1e9, balance_gwei: balance, status: state.status, slashed: v.slashed, slot, epoch: Math.floor(slot / 32),
            ...(from < FAR ? { active_since: dayOf(from) } : {}), ...(to < FAR ? { exit_date: dayOf(to) } : {}), ...(performance ? { recent_performance: performance } : {}), public_key: v.pubkey,
          },
          answer: [
            `The effective balance of Ethereum validator ${index} is ${gwei(effective)} gwei (${eth(effective)} ETH) at slot ${slot}.`,
            state.status === 'active_ongoing' ? `It has been active since ${dayOf(from)} (status active_ongoing).` : `Its status is ${state.status}: ${STATUS[state.status] ?? state.status.replace(/_/g, ' ')}${from < FAR ? `, active since ${dayOf(from)}` : ''}${to < FAR ? `, ${to * BigInt(EPOCH_SECONDS) + BigInt(GENESIS) > BigInt(Math.floor(Date.now() / 1000)) ? 'due to leave' : 'left'} on ${dayOf(to)}` : ''}.`,
            v.slashed ? 'It has been slashed.' : 'It has never been slashed.',
            performance ? `In the last ${performance.epochs_measured} finished epochs it earned ${performance.attestation_reward_pct}% of the possible attestation reward${performance.epochs_missed ? ` and missed ${performance.epochs_missed}` : ''}.` : '',
          ].filter(Boolean).join(' '),
          as_of: read_at, sources: [source],
          limits: active ? [performance ? 'Performance covers the last few epochs only, about 20 minutes. Uptime over days or weeks needs an indexer, which this service does not use.' : 'Recent attestation performance could not be read just now, so it is left out.'] : undefined,
        };
      } catch (e) {
        console.warn(`source failed: ${n.name}: ${(e as Error).message}`);
      }
    }
    throw new SourcesDown('No Ethereum beacon node could be reached just now. Try again shortly.');
  },
};
