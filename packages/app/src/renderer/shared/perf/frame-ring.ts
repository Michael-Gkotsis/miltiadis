/**
 * The ring of the newest frame intervals of the map (M0 plan 5.3, 5.4; PERF-MSR-04).
 *
 * @remarks
 * Owns: 1,024 intervals in a preallocated `Float32Array` (4 KiB) and their percentiles by the
 * nearest-rank rule, sorted in a second array made with it.
 * Does not own: where the intervals come from (`app/map-host`, from the map adapter) or who shows
 * them (`widgets/perf-overlay`).
 * Runs in: Electron renderer. No DOM.
 *
 * INVARIANT: `push` allocates nothing, because it runs at every frame of the map.
 */
import { percentile } from '../../../ipc-contract/probe-pattern.ts';

/** The intervals the ring keeps. */
export const FRAME_RING_SLOTS = 1024;

/** A frame that takes longer misses a 60 Hz display. */
export const FRAME_BUDGET_MS = 16.7;

/** What the ring holds, in figures; all zero while it is empty. */
export interface FrameSummary {
  readonly count: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  /** The intervals longer than `FRAME_BUDGET_MS`. */
  readonly overBudget: number;
}

export interface FrameRing {
  readonly push: (intervalMs: number) => void;
  readonly summary: () => FrameSummary;
  /** Copies the newest intervals into `into`, oldest first, from its start; returns how many. */
  readonly latest: (into: Float32Array) => number;
}

/** Makes an empty ring. */
export function createFrameRing(): FrameRing {
  const values = new Float32Array(FRAME_RING_SLOTS);
  const scratch = new Float32Array(FRAME_RING_SLOTS);
  let next = 0;
  let count = 0;
  return {
    push(intervalMs) {
      values[next] = intervalMs;
      next = (next + 1) % FRAME_RING_SLOTS;
      if (count < FRAME_RING_SLOTS) count += 1;
    },
    summary() {
      // Until the ring is full, its first `count` slots are the ones written.
      scratch.set(values);
      const sorted = scratch.subarray(0, count).sort();
      let overBudget = 0;
      for (const intervalMs of sorted) if (intervalMs > FRAME_BUDGET_MS) overBudget += 1;
      return {
        count,
        p50Ms: percentile(sorted, 0.5),
        p95Ms: percentile(sorted, 0.95),
        p99Ms: percentile(sorted, 0.99),
        overBudget,
      };
    },
    latest(into) {
      const length = Math.min(into.length, count);
      const first = next - length + FRAME_RING_SLOTS;
      for (let i = 0; i < length; i += 1) into[i] = values[(first + i) % FRAME_RING_SLOTS] ?? 0;
      return length;
    },
  };
}
