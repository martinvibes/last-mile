/** Dollars for a million tokens of gpt-6.2-sol. */
const PRICE = { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 };
export type Usage = { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } };
export function costOf(u: Usage): number {
  const read = u.input_tokens_details?.cached_tokens ?? 0, write = u.input_tokens_details?.cache_write_tokens ?? 0;
  return ((u.input_tokens - read - write) * PRICE.input + read * PRICE.cacheRead + write * PRICE.cacheWrite + u.output_tokens * PRICE.output) / 1e6;
}

const ROUND = 3 * 3600_000;
/**
 * Splits a day's money over the day's eight scoring rounds, so it cannot run out by the afternoon.
 * It counts what this running copy spends. The hard limit for all copies together is the credit on the account.
 */
export function createBudget({ perDay, now = Date.now }: { perDay: number; now?: () => number }) {
  const share = perDay / 8;
  let round = 0, spent = 0;
  const turn = () => { const r = Math.floor(now() / ROUND); if (r !== round) { round = r; spent = 0; } };
  return {
    left: () => { turn(); return Math.max(0, share - spent); },
    spend: (dollars: number) => { turn(); spent += dollars; },
  };
}
export type Budget = ReturnType<typeof createBudget>;
