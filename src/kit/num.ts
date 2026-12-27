/** Rounds to a number of significant digits, so small and large values both stay readable. */
export const sig = (x: number, digits = 6): number => Number(x.toPrecision(digits));

/** Writes a number in full, without scientific notation. */
export function plain(x: number): string {
  const digits = x !== 0 && Math.abs(x) < 1 ? Math.min(20, 5 - Math.floor(Math.log10(Math.abs(x)))) : 6;
  return x.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export const nowIso = (): string => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
