/**
 * What a hand drew, with as few points as show the same line (ADR-0074).
 *
 * @remarks
 * Owns: leaving points out (Douglas and Peucker, 1973).
 * Does not own: collecting the stroke (`../model/tool-machine.ts`) or the curve through what is left
 * (`course.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { Geodetic } from '@miltiadis/domain';

const METRES_PER_DEGREE = 111_320;

/** How far `p` lies from the leg from `a` to `b`, in metres on flat ground. */
function away(p: Geodetic, a: Geodetic, b: Geodetic): number {
  const east = METRES_PER_DEGREE * Math.cos((a.latDeg * Math.PI) / 180);
  const [x, y] = [(p.lonDeg - a.lonDeg) * east, (p.latDeg - a.latDeg) * METRES_PER_DEGREE];
  const [dx, dy] = [(b.lonDeg - a.lonDeg) * east, (b.latDeg - a.latDeg) * METRES_PER_DEGREE];
  const length = dx * dx + dy * dy;
  const share = length === 0 ? 0 : Math.min(1, Math.max(0, (x * dx + y * dy) / length));
  return Math.hypot(x - share * dx, y - share * dy);
}

function thinned(points: readonly Geodetic[], toleranceM: number): readonly Geodetic[] {
  const kept = new Set([0, points.length - 1]);
  const spans: (readonly [number, number])[] = [[0, points.length - 1]];
  for (let span = spans.pop(); span !== undefined; span = spans.pop()) {
    const [from, to] = span;
    const [a, b] = [points[from], points[to]];
    if (a === undefined || b === undefined) continue;
    let [farthest, most] = [-1, toleranceM];
    for (let i = from + 1; i < to; i += 1) {
      const point = points[i];
      const distance = point === undefined ? 0 : away(point, a, b);
      if (distance > most) [farthest, most] = [i, distance];
    }
    if (farthest === -1) continue;
    kept.add(farthest);
    spans.push([from, farthest], [farthest, to]);
  }
  return points.filter((_, i) => kept.has(i));
}

/** `points` without those nearer than `toleranceM` to the line of the others; `most` of them at most. */
export function simplified(
  points: readonly Geodetic[],
  toleranceM: number,
  most: number,
): readonly Geodetic[] {
  let tolerance = toleranceM;
  let found = thinned(points, tolerance);
  while (found.length > most) {
    tolerance *= 1.5;
    found = thinned(points, tolerance);
  }
  return found;
}
