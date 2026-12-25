/**
 * What a drawing looks like as lines of places.
 *
 * @remarks
 * Owns: the outline that lies under the pointer and that is lit up, worked out once for each drawing.
 * Does not own: what the map paints (`features.ts`, `ring-features.ts`) or finding a drawing
 * (`under-pointer.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isOfOne } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import { coursePaths } from './course.ts';
import { edgesOf } from './figures.ts';
import { ringOf } from './ring-features.ts';

const outlines = new WeakMap<Measurement, readonly (readonly Geodetic[])[]>();

/** `outlineOf`, worked out once for each drawing: it is asked for with every frame. */
export function outlinesOf(measurement: Measurement): readonly (readonly Geodetic[])[] {
  let found = outlines.get(measurement);
  if (found === undefined) {
    found = outlineOf(measurement);
    outlines.set(measurement, found);
  }
  return found;
}

/** What a drawing looks like as lines of places: what lies under the pointer, and what is lit up. */
function outlineOf(measurement: Measurement): readonly (readonly Geodetic[])[] {
  const { kind, points, rings } = measurement;
  if (isOfOne(kind) && kind !== 'rings') return [points];
  const edges = edgesOf(measurement);
  if (kind === 'corridor') return [...coursePaths(measurement), ...edges];
  if (edges.length > 0) return edges;
  if (kind !== 'rings') return coursePaths(measurement);
  return points.flatMap((centre) => [
    [centre],
    ...rings.map(({ radiusM }) =>
      ringOf(centre, radiusM).map(([lonDeg, latDeg]) => ({ lonDeg, latDeg })),
    ),
  ]);
}
