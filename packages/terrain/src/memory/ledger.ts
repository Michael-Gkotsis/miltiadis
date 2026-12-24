/**
 * The memory ledger: who holds how many bytes, for the diagnostics overlay (M2 plan 5.2; PERF-BLD-05).
 *
 * @remarks
 * Owns: the list of consumers and reading their figures.
 * Does not own: any memory; the figures of the process.
 * Runs in: any one thread; it is not shared.
 */
import { InvariantError } from '@miltiadis/domain';

/** What one consumer holds. */
export interface LedgerEntry {
  readonly id: string;
  readonly usedBytes: number;
  /** The most it may hold. */
  readonly limitBytes: number;
}

/** The consumers of memory that report what they hold. */
export interface MemoryLedger {
  /**
   * Adds a consumer, whose `read` is called for each report; the returned function takes it out.
   *
   * @throws InvariantError `ledger.id` when the id is in use.
   */
  register(id: string, read: () => Omit<LedgerEntry, 'id'>): () => void;
  /** The consumers in the order they were added. */
  report(): readonly LedgerEntry[];
}

/** An empty ledger. */
export function createMemoryLedger(): MemoryLedger {
  const consumers = new Map<string, () => Omit<LedgerEntry, 'id'>>();
  return {
    register(id, read) {
      if (consumers.has(id)) throw new InvariantError('ledger.id');
      consumers.set(id, read);
      return () => {
        consumers.delete(id);
      };
    },
    report: () => Array.from(consumers, ([id, read]) => ({ id, ...read() })),
  };
}
