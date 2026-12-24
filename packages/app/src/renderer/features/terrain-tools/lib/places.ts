/**
 * Places of the map as places of the open pack's grid, and back.
 *
 * @remarks
 * Owns: `gridPointOf`, `placeOf`, and the box of grid places in view.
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
import type { MapAdapter, ViewState } from '@/shared/map-adapter/index.ts';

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

export interface GridBox {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** UNITS: millimetres of the grid. Null when the view shows nothing of it. */
export function boxInView(frame: PackFrame, view: ViewState): GridBox | null {
  const out = new Int32Array(2);
  const xs: number[] = [];
  const ys: number[] = [];
  // The edges of the view bend on the grid, so their middles count too.
  for (const latDeg of [view.south, (view.south + view.north) / 2, view.north]) {
    for (const lonDeg of [view.west, (view.west + view.east) / 2, view.east]) {
      // Far from the grid there is no place on it: the view then holds all of it.
      const isPlace = gridMmFromGeodetic(frame, latDeg, lonDeg, out) === GeoStatus.Ok;
      xs.push(isPlace ? (out[0] ?? 0) : lonDeg === view.west ? -Infinity : Infinity);
      ys.push(isPlace ? (out[1] ?? 0) : latDeg === view.south ? -Infinity : Infinity);
    }
  }
  const box = {
    west: Math.max(0, Math.min(...xs)),
    south: Math.max(0, Math.min(...ys)),
    east: Math.min(frame.widthM * 1000 - 1, Math.max(...xs)),
    north: Math.min(frame.heightM * 1000 - 1, Math.max(...ys)),
  };
  return box.west > box.east || box.south > box.north ? null : box;
}

export function centreOf(map: MapAdapter): Geodetic {
  const { latE7, lonE7 } = map.getCenterE7();
  return { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
}

/** Where the pointer is on the map, if it is on it. */
export function pointerOf(map: MapAdapter): Geodetic | null {
  const at = new Float64Array(2);
  return map.pointer.latest(at) ? { lonDeg: at[0] ?? 0, latDeg: at[1] ?? 0 } : null;
}

/** Whether two places are within `reachPx` on the screen. */
export function isNear(map: MapAdapter, a: Geodetic, b: Geodetic, reachPx: number): boolean {
  const [p, q] = [new Float64Array(2), new Float64Array(2)];
  map.camera.project(a.lonDeg, a.latDeg, p);
  map.camera.project(b.lonDeg, b.latDeg, q);
  return Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0)) <= reachPx;
}
