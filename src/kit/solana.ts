import type { Call } from './evm.ts';

export const isSolanaAddress = (s: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const LAMPORTS = 9;
export type Mint = { program: string; decimals: number; supply: bigint; mint_authority: string | null; freeze_authority: string | null; slot: number; extensions: string[] };
const programs: Record<string, string> = { TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'SPL Token', TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'Token-2022' };

/** Reads a token's mint account, or null when the address is not a token. */
export async function readMint(call: Call, address: string): Promise<Mint | null> {
  const r = await call('getAccountInfo', [address, { encoding: 'jsonParsed' }]);
  const p = r.value?.data?.parsed;
  if (p?.type !== 'mint' || !programs[r.value.owner]) return null;
  return { program: programs[r.value.owner], decimals: p.info.decimals, supply: BigInt(p.info.supply ?? 0), mint_authority: p.info.mintAuthority ?? null, freeze_authority: p.info.freezeAuthority ?? null, slot: r.context.slot, extensions: (p.info.extensions ?? []).map((e: any) => e.extension) };
}

export async function slotTime(call: Call, slot: number): Promise<string> {
  const t = await call<number | null>('getBlockTime', [slot]).catch(() => null);
  return new Date(t ? t * 1000 : Date.now()).toISOString().replace(/\.\d+Z/, 'Z');
}
