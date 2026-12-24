/**
 * The frame times of the map: the interval between two frames of one movement (M1 plan 5.5).
 *
 * @remarks
 * Owns: telling a frame interval from a pause between two movements, and the count of frames drawn.
 * Does not own: keeping the intervals (the frame ring, `shared/perf`) or when the map draws.
 * Runs in: Electron renderer. No DOM.
 *
 * PERF: two comparisons and two additions a frame, with no allocation.
 * Bench: map.pan-zoom.base-layers.p95
 */

/** A longer gap between two frames ends a movement: it is a pause, not a frame time (PERF-MSR-04). */
export const MOTION_GAP_MS = 100;

export interface FrameProbe {
  /** A frame was drawn at `nowMs`: its interval, or `null` for the first frame of a movement. */
  frame(nowMs: number): number | null;
  /** The map is at rest, so the next frame starts a movement. */
  rest(): void;
  /** The frames drawn since the probe was made. */
  drawn(): number;
}

export function createFrameProbe(): FrameProbe {
  let lastMs: number | null = null;
  let drawn = 0;
  return {
    frame(nowMs) {
      const intervalMs = lastMs === null ? null : nowMs - lastMs;
      lastMs = nowMs;
      drawn += 1;
      return intervalMs === null || intervalMs > MOTION_GAP_MS ? null : intervalMs;
    },
    rest() {
      lastMs = null;
    },
    drawn: () => drawn,
  };
}
