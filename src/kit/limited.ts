import { createContext, runInContext } from 'node:vm';
import { BadInput } from './types.ts';

const room = createContext({ work: undefined as unknown });
/**
 * Runs work that never waits, and stops it when it takes longer than it should. Some patterns need minutes for a text
 * that was built to slow them down, and until then the whole service would answer nobody.
 */
export function limited<T>(work: () => T, ms = 3000): T {
  const before = room.work;
  room.work = work;
  try { return runInContext('work()', room, { timeout: ms }) as T; } catch (e) {
    if ((e as { code?: string }).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw new BadInput('This text takes too long to read. Send only the part that matters.');
    throw e;
  } finally { room.work = before; }
}
