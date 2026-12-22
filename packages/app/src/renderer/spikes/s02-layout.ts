/**
 * The words of spike S-02's shared memory and the work each worker does on them.
 *
 * @remarks
 * Owns: the word indexes and the add count, for the page and the workers.
 * Does not own: anything else of the spike.
 * UNITS: indexes of 32-bit words from the start of the memory.
 */
export const COUNTER = 0;
export const READY = 1;
export const GATE = 2;
/** Enough adds that the two workers overlap. */
export const ADDS_PER_WORKER = 1_000_000;
