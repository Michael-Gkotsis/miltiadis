/**
 * Measuring in the renderer: the frame ring, long frames, the counter block, spans, the time to open a
 * terrain pack and the rhythm of a readout (M0 plan 5.3, 5.4; PERF-MSR-04, -05).
 *
 * @remarks
 * Owns: the public API of the `perf` segment of `shared`, and `PerfStats`, the one ring and block of
 * the application.
 * Does not own: feeding them (`app/map-host`) or showing them (`widgets/perf-overlay`).
 * Runs in: Electron renderer.
 */
import { createCounterBlock, type CounterBlock } from './counter-block.ts';
import { createFrameRing, type FrameRing } from './frame-ring.ts';

export { COUNTER_BLOCK_BYTES, createCounterBlock } from './counter-block.ts';
export type { CounterBlock, CounterName } from './counter-block.ts';
export { everyFrameAt } from './every-frame-at.ts';
export { createFrameRing, FRAME_BUDGET_MS, FRAME_RING_SLOTS } from './frame-ring.ts';
export type { FrameRing, FrameSummary } from './frame-ring.ts';
export { watchLongFrames } from './long-frames.ts';
export type { LongFrame } from './long-frames.ts';
export { markPackDrawn, markPackRequest, onPackOpened } from './pack-open.ts';
export { span } from './span.ts';

/** The numbers the application keeps about itself. */
export interface PerfStats {
  readonly frames: FrameRing;
  readonly counters: CounterBlock;
}

/** Makes them, empty; the composition root makes one. */
export function createPerfStats(): PerfStats {
  return { frames: createFrameRing(), counters: createCounterBlock() };
}
