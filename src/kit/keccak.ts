// Keccak-256 as Ethereum uses it. Node only ships the later SHA-3 version, which pads differently.
const MASK = (1n << 64n) - 1n;
const ROUND: bigint[] = [];
const SHIFT: number[] = Array(25).fill(0);
{
  let r = 1;
  for (let i = 0; i < 24; i++) {
    let c = 0n;
    for (let j = 0; j < 7; j++) { if (r & 1) c |= 1n << BigInt((1 << j) - 1); r = r & 0x80 ? ((r << 1) ^ 0x171) & 0xff : r << 1; }
    ROUND.push(c);
  }
  let [x, y] = [1, 0];
  for (let t = 0; t < 24; t++) { SHIFT[x + 5 * y] = (((t + 1) * (t + 2)) / 2) % 64; [x, y] = [y, (2 * x + 3 * y) % 5]; }
}
const rotl = (v: bigint, n: number) => (n ? ((v << BigInt(n)) | (v >> BigInt(64 - n))) & MASK : v);

function permute(a: bigint[]): void {
  for (const rc of ROUND) {
    const c = [0, 1, 2, 3, 4].map((x) => a[x] ^ a[x + 5] ^ a[x + 10] ^ a[x + 15] ^ a[x + 20]);
    for (let x = 0; x < 5; x++) { const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) a[x + y] ^= d; }
    const b: bigint[] = Array(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(a[x + 5 * y], SHIFT[x + 5 * y]);
    for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) a[x + y] = b[x + y] ^ (~b[((x + 1) % 5) + y] & MASK & b[((x + 2) % 5) + y]);
    a[0] ^= rc;
  }
}

export function keccak256(input: string | Buffer): string {
  const data = typeof input === 'string' ? Buffer.from(input) : input;
  const rate = 136;
  const padded = Buffer.alloc((Math.floor(data.length / rate) + 1) * rate);
  data.copy(padded);
  padded[data.length] = 1;
  padded[padded.length - 1] |= 0x80;
  const a: bigint[] = Array(25).fill(0n);
  for (let at = 0; at < padded.length; at += rate) {
    for (let i = 0; i < rate / 8; i++) a[i] ^= padded.readBigUInt64LE(at + i * 8);
    permute(a);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(a[i], i * 8);
  return `0x${out.toString('hex')}`;
}
