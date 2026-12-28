// Asks Telegraph's node what it decided about every service in registry.json, and notes it there.
// Usage: node scripts/status.ts
import { readFileSync, writeFileSync } from 'node:fs';

const NODE = 'https://devnode.telegraphprotocol.com';
const registry: Record<string, Record<string, string>> = JSON.parse(readFileSync('registry.json', 'utf8'));
await Promise.all(Object.entries(registry).map(async ([id, entry]) => {
  try {
    const { miner } = await (await fetch(`${NODE}/api/miners/${entry.registration_id}`, { signal: AbortSignal.timeout(20_000) })).json() as any;
    if (!miner) return console.log(`${id}: not loaded yet`);
    // After an update the node shows the old verdict until it has read the new file.
    if (`0x${miner.yaml_hash}` !== entry.hash) return console.log(`${id}: still on the earlier file`);
    if (miner.slug !== entry.slug) throw new Error(`registration ${entry.registration_id} belongs to ${miner.slug}`);
    entry.state = miner.activation_status;
    if (miner.rejection_reason) entry.reason = miner.rejection_reason; else delete entry.reason;
    console.log(`${id} (${entry.registration_id}): ${miner.activation_status}${miner.rejection_reason ? ` - ${miner.rejection_reason}` : ''} ${(miner.validation ?? []).map((v: any) => [v.state, v.routable ? 'routable' : '', v.reason ?? ''].filter(Boolean).join(' ')).join('; ')}`);
  } catch (e) { console.log(`${id}: ${(e as Error).message}`); }
}));
writeFileSync('registry.json', JSON.stringify(registry, null, 1) + '\n');
