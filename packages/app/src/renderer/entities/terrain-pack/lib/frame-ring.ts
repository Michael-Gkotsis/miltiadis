/**
 * A rectangle of a pack's grid as a ring on the map.
 *
 * @remarks
 * Owns: the corners and sides of the rectangle as longitude and latitude.
 * Does not own: what is drawn along it.
 * Runs in: Electron renderer, without the DOM.
 */
import { geodeticFromGridMm, GeoStatus, packFrameOf, type PackFrame } from '@miltiadis/domain';
import type { PackManifest } from '@miltiadis/domain';

/** Points along each side: a straight side of the grid is bent on the map. */
const SIDE_STEPS = 8;

/** UNITS: millimetres of the frame, eastward and northward from its south-western corner. */
export interface GridBox {
  readonly westMm: number;
  readonly southMm: number;
  readonly eastMm: number;
  readonly northMm: number;
}

/** The corners and sides of a rectangle of `frame`, once round, as longitude and latitude in degrees. */
export function gridRing(
  frame: PackFrame,
  { westMm, southMm, eastMm, northMm }: GridBox,
): readonly [number, number][] {
  const corners = [
    [westMm, southMm],
    [eastMm, southMm],
    [eastMm, northMm],
    [westMm, northMm],
    [westMm, southMm],
  ] as const;
  const out = new Float64Array(2);
  const ring: [number, number][] = [];
  for (const [i, [x, y]] of corners.entries()) {
    const [nextX, nextY] = corners[i + 1] ?? [x, y];
    const steps = i === corners.length - 1 ? 1 : SIDE_STEPS;
    for (let step = 0; step < steps; step += 1) {
      const xMm = Math.round(x + ((nextX - x) * step) / steps);
      const yMm = Math.round(y + ((nextY - y) * step) / steps);
      if (geodeticFromGridMm(frame, xMm, yMm, out) === GeoStatus.Ok) {
        ring.push([out[1] ?? 0, out[0] ?? 0]);
      }
    }
  }
  return ring;
}

/** The edge of a whole pack. */
export function frameRing(manifest: PackManifest): readonly [number, number][] {
  const frame = packFrameOf(manifest);
  const [eastMm, northMm] = [frame.widthM * 1000, frame.heightM * 1000];
  return gridRing(frame, { westMm: 0, southMm: 0, eastMm, northMm });
}
