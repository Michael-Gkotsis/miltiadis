/**
 * The frame intervals of the empty map during a scripted pan (M0 plan 4.9; PERF-MSR-04).
 *
 * @remarks
 * Owns: 600 animation-frame intervals, kept in a preallocated array, with the map moved at every frame
 * so that each one is drawn: half the way right, half back, so the view ends where it began.
 * Does not own: the percentiles (`figures.ts`) or the map (`shared/map-adapter`).
 * Runs in: Electron renderer. A window that is not shown gets no frames, so the measurement waits.
 */
import { AbortError } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

const FRAMES = 600;
const PAN_PX = 2;

/** Pans `map` and returns the milliseconds between the frames; rejects when `signal` aborts. */
export function measureFrames(
  map: Pick<MapAdapter, 'panBy'>,
  signal: AbortSignal,
): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const intervals = new Float32Array(FRAMES);
    let count = 0;
    let lastMs: number | null = null;
    let request = 0;
    const abort = (): void => {
      cancelAnimationFrame(request);
      reject(new AbortError());
    };
    const frame = (nowMs: number): void => {
      if (lastMs !== null) {
        intervals[count] = nowMs - lastMs;
        count += 1;
      }
      lastMs = nowMs;
      if (count === FRAMES) {
        signal.removeEventListener('abort', abort);
        resolve(intervals);
        return;
      }
      map.panBy(count < FRAMES / 2 ? PAN_PX : -PAN_PX, 0, 0);
      request = requestAnimationFrame(frame);
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    request = requestAnimationFrame(frame);
  });
}
