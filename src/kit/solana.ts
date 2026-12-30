import type { Call } from './evm.ts';

export const isSolanaAddress = (s: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const LAMPORTS = 9;
export type Mint = { program: string; program_id: string; decimals: number; supply: bigint; mint_authority: string | null; freeze_authority: string | null; slot: number; extensions: string[] };
const programs: Record<string, string> = { TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'SPL Token', TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'Token-2022' };

/** Reads a token's mint account, or null when the address is not a token. */
export async function readMint(call: Call, address: string): Promise<Mint | null> {
  const r = await call('getAccountInfo', [address, { encoding: 'jsonParsed' }]);
  const p = r.value?.data?.parsed;
  if (p?.type !== 'mint' || !programs[r.value.owner]) return null;
  return { program: programs[r.value.owner], program_id: r.value.owner, decimals: p.info.decimals, supply: BigInt(p.info.supply ?? 0), mint_authority: p.info.mintAuthority ?? null, freeze_authority: p.info.freezeAuthority ?? null, slot: r.context.slot, extensions: (p.info.extensions ?? []).map((e: any) => e.extension) };
}

export async function slotTime(call: Call, slot: number): Promise<string> {
  const t = await call<number | null>('getBlockTime', [slot]).catch(() => null);
  return new Date(t ? t * 1000 : Date.now()).toISOString().replace(/\.\d+Z/, 'Z');
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes: Buffer): string {
  let n = BigInt(`0x${bytes.toString('hex') || '0'}`), s = '';
  for (; n; n /= 58n) s = B58[Number(n % 58n)] + s;
  return '1'.repeat([...bytes].findIndex((b) => b) === -1 ? bytes.length : [...bytes].findIndex((b) => b)) + s;
}

/** What kind of account an authority is: a multisig, an ordinary wallet, or one that a program controls. */
export async function accountKind(call: Call, address: string): Promise<string> {
  const a = (await call('getAccountInfo', [address, { encoding: 'jsonParsed' }])).value;
  if (a?.data?.parsed?.type === 'multisig') return `multisig, ${a.data.parsed.info.numRequiredSigners} of ${a.data.parsed.info.numValidSigners} signers`;
  return !a ? 'address with no account of its own' : a.owner === '11111111111111111111111111111111' ? 'ordinary wallet' : `account of the program ${a.owner}`;
}

/** Who can replace a program's code: an address, null for nobody, undefined when it could not be read. */
export async function upgradeAuthority(call: Call, program: string): Promise<string | null | undefined> {
  const data = (await call('getAccountInfo', [program, { encoding: 'jsonParsed' }])).value?.data?.parsed?.info?.programData;
  if (!data) return undefined;
  const raw = (await call('getAccountInfo', [data, { encoding: 'base64', dataSlice: { offset: 0, length: 45 } }])).value?.data?.[0];
  const b = Buffer.from(raw ?? '', 'base64'); // kind (4 bytes), slot (8), whether an authority is set (1), the authority (32)
  return b.length < 13 ? undefined : b[12] ? base58(b.subarray(13, 45)) : null;
}
