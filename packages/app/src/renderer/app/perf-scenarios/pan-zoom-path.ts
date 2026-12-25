/**
 * The scripted camera path `M1-pan-zoom` (M1 plan 5.5): the view as a pure function of elapsed time,
 * so that every machine draws the same views.
 *
 * @remarks
 * Owns: the four parts of the path: 10 s east at 400 pixels a second at zoom 14; 10 s from zoom 12 to
 * 16 and back; 5 s a turn of 90 degrees at zoom 14, tilted 45 degrees; 5 s east at zoom 16. Each pan
 * passes the anchor, the middle of the terrain pack, at its half time; the two other parts stand on
 * it.
 * Does not own: moving the map (`play-pan-zoom.ts`).
 * Runs in: Electron renderer. No DOM.
 */
import type { CameraPose } from '@/shared/map-adapter/index.ts';

export const PAN_ZOOM_MS = 30_000;

const PAN_PX_PER_S = 400;

/** The view `elapsedMs` after the start of the path, held at its ends before and after it. */
export function panZoomPose(
  elapsedMs: number,
  anchor: { readonly latDeg: number; readonly lonDeg: number },
): CameraPose {
  const s = Math.min(Math.max(elapsedMs, 0), PAN_ZOOM_MS) / 1000;
  const at = (lonDeg: number, zoom: number, bearingDeg = 0, pitchDeg = 0): CameraPose => ({
    center: { latDeg: anchor.latDeg, lonDeg },
    zoom,
    bearingDeg,
    pitchDeg,
    relief: null,
  });
  // The world is 512 pixels across at zoom 0, and longitude is linear across it.
  const east = (px: number, zoom: number): number => anchor.lonDeg + (px * 360) / (512 * 2 ** zoom);
  if (s < 10) return at(east(PAN_PX_PER_S * (s - 5), 14), 14);
  if (s < 20) return at(anchor.lonDeg, 16 - (Math.abs(s - 15) * 4) / 5);
  if (s < 25) return at(anchor.lonDeg, 14, (s - 20) * 18, 45);
  return at(east(PAN_PX_PER_S * (s - 27.5), 16), 16);
}
