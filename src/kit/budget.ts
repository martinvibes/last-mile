/** Dollars for a million tokens of gpt-6.2-sol. */
const PRICE = { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 };
export type Price = typeof PRICE;
export type Usage = { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } };
export function costOf(u: Usage, price: Price = PRICE): number {
  const read = u.input_tokens_details?.cached_tokens ?? 0, write = u.input_tokens_details?.cache_write_tokens ?? 0;
  return ((u.input_tokens - read - write) * price.input + read * price.cacheRead + write * price.cacheWrite + u.output_tokens * price.output) / 1e6;
}

const ROUND = 3 * 3600_000;
/**
 * Splits a day's money over the day's eight scoring rounds, so it cannot run out by the afternoon.
 * It counts what this running copy spends. The hard limit for all copies together is the credit on the account.
 */
export function createBudget({ perDay, now = Date.now }: { perDay: number; now?: () => number }) {
  const share = perDay / 8;
  let round = 0, spent = 0, held = 0;
  const turn = () => { const r = Math.floor(now() / ROUND); if (r !== round) { round = r; spent = 0; } };
  const left = () => { turn(); const room = share - spent - held; return room < 1e-9 ? 0 : room; };
  const spend = (dollars: number) => { turn(); spent += dollars; };
  return {
    left, spend,
    /**
     * Sets money aside for one request, so that many at the same moment cannot all be paid from the same money. Null when there is
     * no room. A request with nobody beside it may use the last of the money. Call the result once, with the real cost.
     */
    hold(expected: number): ((cost: number) => void) | null {
      if (left() <= 0 || (held > 0 && left() < expected)) return null;
      held += expected;
      return (cost) => { held = Math.max(0, held - expected); spend(cost); };
    },
  };
}
export type Budget = ReturnType<typeof createBudget>;
