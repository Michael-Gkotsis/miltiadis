/**
 * Playing `M1-pan-zoom` on the map and taking its frame times (M1 plan 5.5).
 *
 * @remarks
 * Owns: one step of the path for each animation frame, and the record of the frame intervals.
 * Does not own: the path (`pan-zoom-path.ts`) or the statistics (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Electron renderer.
 *
 * Within a second of the path the steps are those of one movement, like a drag; the first step of
 * each second ends it, as a release does, so that the grid is built and labelled on the way.
 */
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { PathFigures } from './api.ts';
import { PAN_ZOOM_MS, panZoomPose } from './pan-zoom-path.ts';

/** The gap that the map's frame probe takes for a pause. */
const STALL_MS = 100;

export function playPanZoom(
  map: MapAdapter,
  anchor: { readonly latDeg: number; readonly lonDeg: number },
): Promise<PathFigures> {
  return new Promise((resolve) => {
    const intervalsMs: number[] = [];
    const stop = map.onFrame((intervalMs) => intervalsMs.push(intervalMs));
    let startMs: number | null = null;
    let lastMs: number | null = null;
    let second = 0;
    let stallCount = 0;
    const step = (nowMs: number): void => {
      startMs ??= nowMs;
      if (lastMs !== null && nowMs - lastMs > STALL_MS) stallCount += 1;
      lastMs = nowMs;
      const elapsedMs = nowMs - startMs;
      const current = Math.floor(elapsedMs / 1000);
      const isDone = elapsedMs >= PAN_ZOOM_MS;
      map.camera.jumpTo(panZoomPose(elapsedMs, anchor), !isDone && current === second);
      second = current;
      if (!isDone) {
        requestAnimationFrame(step);
        return;
      }
      stop();
      resolve({ intervalsMs, stallCount });
    };
    requestAnimationFrame(step);
  });
}
