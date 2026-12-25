/**
 * Area and perimeter of a polygon on the ground (M1 plan 4.6).
 *
 * @remarks
 * Owns: `polygonArea` and its test for an outline that crosses itself.
 * Does not own: the limit on the number of vertices (the measuring tool, 200); units for people.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Method: a transverse Mercator at scale 1 on the mean longitude of the vertices, then the shoelace
 * formula; the perimeter is the sum of the geodesics. The projection enlarges areas away from its
 * meridian, so the relative error grows with the square of the width. Against GeographicLib the largest
 * of 300 random polygons was 4e-7 at 17 km and 1.1e-5 at 100 km, the widest pack.
 * Test: `reference.golden.test.ts`.
 *
 * DETERMINISM: the sums run in the order of the vertices. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { abs, max, min } from '../det-math/exact.ts';
import { WGS84 } from './ellipsoid.ts';
import { geodesicInverse } from './geodesic.ts';
import { isPosition, longitudeDifference, type Geodetic, type GeoError } from './geodetic.ts';
import { projectForward, type TmGrid } from './transverse-mercator.ts';

/** The measures of a closed outline. */
export interface PolygonMeasures {
  /** The enclosed area in square metres; what the shoelace formula says when the outline crosses itself. */
  readonly areaM2: number;
  /** The length of the outline in metres, the edge from the last vertex to the first included. */
  readonly perimeterM: number;
  /** Two edges that are not neighbours meet, so the area is not that of one region. */
  readonly selfIntersecting: boolean;
}

/** A point of the projected plane, metres. */
interface PlanePoint {
  readonly x: number;
  readonly y: number;
}

const GRID: TmGrid = { ellipsoid: WGS84, scale: 1, falseEastingM: 0 };

/** The projection of `tmForward` reaches as far. */
const MAX_LONGITUDE_DIFFERENCE_DEG = 6;

/** UNITS: the layout of `projectForward`. */
const scratch = new Float64Array(4);

/** Twice the signed area of the triangle `a`, `b`, `c`: above 0 when `c` lies left of `a` to `b`. */
const turn = (a: PlanePoint, b: PlanePoint, c: PlanePoint): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Whether `p`, a point of the line through `a` and `b`, lies between them. */
const isBetween = (a: PlanePoint, b: PlanePoint, p: PlanePoint): boolean =>
  p.x >= min(a.x, b.x) && p.x <= max(a.x, b.x) && p.y >= min(a.y, b.y) && p.y <= max(a.y, b.y);

/** Whether the segments `a` to `b` and `c` to `d` have a point in common. */
function segmentsMeet(a: PlanePoint, b: PlanePoint, c: PlanePoint, d: PlanePoint): boolean {
  const c1 = turn(a, b, c);
  const d1 = turn(a, b, d);
  const a1 = turn(c, d, a);
  const b1 = turn(c, d, b);
  if (c1 > 0 !== d1 > 0 && a1 > 0 !== b1 > 0 && c1 !== 0 && d1 !== 0 && a1 !== 0 && b1 !== 0) {
    return true;
  }
  return (
    (c1 === 0 && isBetween(a, b, c)) ||
    (d1 === 0 && isBetween(a, b, d)) ||
    (a1 === 0 && isBetween(c, d, a)) ||
    (b1 === 0 && isBetween(c, d, b))
  );
}

/**
 * Whether two edges of the outline that are not neighbours meet.
 *
 * @remarks
 * The edges are taken from west to east, and each is compared only with those that begin before it ends: a
 * smooth outline of thousands of short edges costs little more than sorting them.
 */
function crossesItself(points: readonly PlanePoint[]): boolean {
  const last = points.length - 1;
  const edges = points
    .map((a, index) => {
      const b = points[index === last ? 0 : index + 1] ?? a;
      return { a, b, index, west: min(a.x, b.x), east: max(a.x, b.x) };
    })
    .sort((one, other) => one.west - other.west);
  for (const [i, { a, b, index, east }] of edges.entries()) {
    for (let k = i + 1; k < edges.length; k += 1) {
      const other = edges[k];
      if (other === undefined || other.west > east) break;
      const apart = abs(other.index - index);
      if (apart > 1 && apart !== last && segmentsMeet(a, b, other.a, other.b)) return true;
    }
  }
  return false;
}

/**
 * The area and perimeter of the polygon with these corners, in order, in either direction.
 *
 * @remarks
 * The first vertex need not be repeated at the end, and a vertex equal to the one before it counts once.
 * Fewer than three different vertices enclose nothing: area 0.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `geo.range` for a vertex that is no position; `geo.out-of-zone` for a polygon that reaches more
 *   than 6 degrees from its mean longitude; `geo.no-convergence` never for one within that reach.
 */
export function polygonArea(ring: readonly Geodetic[]): Result<PolygonMeasures, GeoError> {
  if (!ring.every((v) => isPosition(v.latDeg, v.lonDeg))) return err({ code: 'geo.range' });
  const vertices = ring.filter((v, i) => {
    const before = ring[(i + ring.length - 1) % ring.length];
    return v.latDeg !== before?.latDeg || v.lonDeg !== before.lonDeg;
  });
  const start = vertices[0];
  if (start === undefined) return ok({ areaM2: 0, perimeterM: 0, selfIntersecting: false });

  const longitudes = vertices.map((v) => longitudeDifference(start.lonDeg, v.lonDeg));
  const mean = longitudes.reduce((sum, lon) => sum + lon, 0) / longitudes.length;
  if (longitudes.some((lon) => abs(lon - mean) > MAX_LONGITUDE_DIFFERENCE_DEG)) {
    return err({ code: 'geo.out-of-zone' });
  }
  const points = vertices.map((v, i): PlanePoint => {
    projectForward(GRID, v.latDeg, (longitudes[i] ?? 0) - mean, scratch);
    // SAFETY: `scratch` has four elements, so `?? 0` never applies.
    return { x: scratch[0] ?? 0, y: scratch[1] ?? 0 };
  });

  // Triangles from the first vertex: the products stay small, so no digits of the area are lost.
  const origin = points[0] ?? { x: 0, y: 0 };
  let twiceArea = 0;
  let perimeterM = 0;
  for (const [i, v] of vertices.entries()) {
    const next = (i + 1) % vertices.length;
    twiceArea += turn(origin, points[i] ?? origin, points[next] ?? origin);
    const edge = geodesicInverse(v, vertices[next] ?? v);
    if (!edge.ok) return edge;
    perimeterM += edge.value.distanceM;
  }
  return ok({ areaM2: abs(twiceArea) / 2, perimeterM, selfIntersecting: crossesItself(points) });
}
