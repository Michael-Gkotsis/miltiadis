/**
 * The two places a point can be put at: under the pointer and at the centre of the view.
 *
 * @remarks
 * Owns: reading them as places on the ground.
 * Does not own: which of the two counts (`../ui`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

export function centreOf(map: MapAdapter): Geodetic {
  const { latE7, lonE7 } = map.getCenterE7();
  return { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
}

/** Where the pointer is on the map, if it is on it. */
export function pointerOf(map: MapAdapter): Geodetic | null {
  const at = new Float64Array(2);
  return map.pointer.latest(at) ? { lonDeg: at[0] ?? 0, latDeg: at[1] ?? 0 } : null;
}
