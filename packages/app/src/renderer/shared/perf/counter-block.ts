/**
 * The counter block: always-on numbers that any thread adds to without a message (M0 plan 5.3, 5.4;
 * PERF-MSR-05).
 *
 * @remarks
 * Owns: 256 `u32` slots in 1 KiB of shared memory and the names of the slots in use.
 * Does not own: what is counted (whoever adds), the counters of the kernels (in the kernel memory,
 * M0 plan 5.6) or showing them (`widgets/perf-overlay`).
 * Runs in: Electron renderer. No DOM.
 *
 * THREAD: every write and read is atomic, so a worker that is given `buffer` can count too.
 */

/** The size of the block. */
export const COUNTER_BLOCK_BYTES = 1024;

/** The slot of each counter; a new counter takes the next index. */
const SLOTS = {
  /** The frame intervals of the map since the start. */
  mapFrames: 0,
} as const;

export type CounterName = keyof typeof SLOTS;

export interface CounterBlock {
  readonly buffer: SharedArrayBuffer;
  /** Adds one; wraps at 2^32. */
  readonly add: (name: CounterName) => void;
  readonly read: (name: CounterName) => number;
}

/** Makes a block of zeros. */
export function createCounterBlock(): CounterBlock {
  const buffer = new SharedArrayBuffer(COUNTER_BLOCK_BYTES);
  const slots = new Uint32Array(buffer);
  return {
    buffer,
    add(name) {
      Atomics.add(slots, SLOTS[name], 1);
    },
    read: (name) => Atomics.load(slots, SLOTS[name]),
  };
}
