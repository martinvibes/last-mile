/** Dollars for a million tokens of claude-opus-5-6. */
const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
export const costOf = (u: Usage): number =>
  (u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead) / 1e6;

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
