/**
 * Places of the map as places of the open pack's grid, and back.
 *
 * @remarks
 * Owns: `gridPointOf` and `placeOf`.
 * Does not own: the projection (`@miltiadis/domain`).
 * Runs in: Electron renderer.
 */
import {
  geodeticFromGridMm,
  GeoStatus,
  gridMmFromGeodetic,
  type Geodetic,
  type PackFrame,
} from '@miltiadis/domain';

/** Millimetres east and north of the south-western corner of the grid. */
export interface GridPlace {
  readonly xMm: number;
  readonly yMm: number;
}

/** Null off the grid. */
export function gridPointOf(frame: PackFrame, { latDeg, lonDeg }: Geodetic): GridPlace | null {
  const out = new Int32Array(2);
  if (gridMmFromGeodetic(frame, latDeg, lonDeg, out) !== GeoStatus.Ok) return null;
  const [xMm = 0, yMm = 0] = out;
  const isOn = xMm >= 0 && yMm >= 0 && xMm < frame.widthM * 1000 && yMm < frame.heightM * 1000;
  return isOn ? { xMm, yMm } : null;
}

export function placeOf(frame: PackFrame, { xMm, yMm }: GridPlace): Geodetic | null {
  const out = new Float64Array(2);
  if (geodeticFromGridMm(frame, xMm, yMm, out) !== GeoStatus.Ok) return null;
  return { latDeg: out[0] ?? 0, lonDeg: out[1] ?? 0 };
}
