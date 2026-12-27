/** Lower case, no accents, no punctuation, single spaces. For comparing names. */
export const norm = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
