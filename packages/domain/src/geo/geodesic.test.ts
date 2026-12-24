import { expect, test } from 'vitest';
import { seededInts } from '../testing/seeded-ints.ts';
import { polygonArea } from './area.ts';
import {
  bearingToMils,
  bearingToWholeDegrees,
  declinationFromDegrees,
  gridBearing,
  gridConvergenceAt,
  gridFromTrue,
  magneticFromTrue,
  trueBearingFromDegrees,
  trueFromGrid,
  trueFromMagnetic,
} from './bearing.ts';
import { geodesicDirect, geodesicInverse } from './geodesic.ts';
import type { Geodetic } from './geodetic.ts';
import { utmZone } from './utm.ts';

const at = (latDeg: number, lonDeg: number): Geodetic => ({ latDeg, lonDeg });

/** Degrees of an angle in 2^-32 turns. */
const degreesOf = (units: number): number => (units * 360) / 4_294_967_296;

/** How far each corner of an outline lies from the line of its two sides, in degrees. */
const AWAY = [0, 0, -1, 0, 0, 1];

/** The value of a result; the test fails on an error. */
function valueOf<T>(result: { ok: true; value: T } | { ok: false; error: { code: string } }): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

test(
  'a line has its known length and directions, and the direct formula ends where the line does',
  { tags: ['hot:geo'] },
  () => {
    // From, to; metres, first and last bearing: `GeodSolve` 2.7 of GeographicLib. The first line is
    // Vincenty's published example, Flinders Peak to Buninyong: 54,972.271 m, 306 deg 52' 05.37".
    const lines: readonly (readonly [Geodetic, Geodetic, readonly number[]])[] = [
      [
        at(-37.951033416667, 144.424867888889),
        at(-37.652821138889, 143.926495527778),
        [54972.271139, 306.86815920291, 307.17363062905],
      ],
      [at(38, 23.9), at(38, 24.1), [17566.488826, 89.93843381349, 90.06156618651]],
      [at(38, 24), at(38.1, 24), [11099.742308, 0, 0]],
      [at(38.1, 24), at(38, 24), [11099.742308, 180, 180]],
      [at(38, 24), at(38, 24), [0, 0, 0]],
      [at(0, 179.95), at(0, -179.95), [11131.949079, 90, 90]],
    ];
    for (const [a, b, [distance = 0, initial = 0, final = 0]] of lines) {
      const name = JSON.stringify([a, b]);
      const line = valueOf(geodesicInverse(a, b));
      expect.soft(line.distanceM, name).toBeCloseTo(distance, 5);
      expect.soft(degreesOf(line.initial), name).toBeCloseTo(initial, 6);
      expect.soft(degreesOf(line.final), name).toBeCloseTo(final, 6);
      const end = valueOf(geodesicDirect(a, line.initial, distance));
      expect.soft(end.latDeg, name).toBeCloseTo(b.latDeg, 8);
      expect.soft(end.lonDeg, name).toBeCloseTo(b.lonDeg, 8);
    }
    const start = at(38.4, 24.05);
    const east = valueOf(geodesicDirect(start, trueBearingFromDegrees(90), 600));
    expect.soft(east.latDeg).toBeCloseTo(38.39999979875, 9);
    expect.soft(east.lonDeg).toBeCloseTo(24.05686866336, 9);
    const north = valueOf(geodesicDirect(start, trueBearingFromDegrees(-360), 600));
    expect.soft(north.latDeg).toBeCloseTo(38.40540520524, 9);
    expect.soft(north.lonDeg).toBeCloseTo(24.05, 9);

    const refusals = [
      geodesicInverse(at(0, 0), at(0, 180)),
      geodesicInverse(at(0, 0), at(0.5, 179.7)),
      geodesicInverse(at(0, 0), at(91, 0)),
      geodesicDirect(start, trueBearingFromDegrees(0), -1),
      geodesicDirect(start, trueBearingFromDegrees(0), NaN),
    ].map((result) => (result.ok ? 'ok' : result.error.code));
    expect(refusals).toEqual([
      'geo.no-convergence',
      'geo.no-convergence',
      'geo.range',
      'geo.range',
      'geo.range',
    ]);

    // The same line from the other end, and the direct formula against the inverse one.
    const random = seededInts(4);
    for (let i = 0; i < 100; i += 1) {
      const a = at(random.below(170) - 85, random.below(360) - 180);
      const bearing = trueBearingFromDegrees(random.below(3600) / 10);
      const distance = 1 + random.below(200_000);
      const name = `${JSON.stringify(a)} ${String(bearing)} ${String(distance)}`;
      const b = valueOf(geodesicDirect(a, bearing, distance));
      const there = valueOf(geodesicInverse(a, b));
      const back = valueOf(geodesicInverse(b, a));
      expect.soft(there.distanceM, name).toBeCloseTo(distance, 4);
      expect.soft(back.distanceM, name).toBeCloseTo(there.distanceM, 6);
      const half = ((there.final - back.initial) >>> 0) - 0x8000_0000;
      expect.soft(half * distance, name).toBeCloseTo(0, -6); // 0.5 mm across the line's end
    }
  },
);

test(
  'grid, true and magnetic bearings of a line follow the sign conventions, in whole degrees and mils',
  { tags: ['hot:geo'] },
  () => {
    // 38 N, 23.7 E to 23.9 E: GeographicLib's bearing, and the grid coordinates of `GeoConvert`.
    const a = at(38, 23.7);
    const b = at(38, 23.9);
    const grid = valueOf(gridBearing(a, b));
    const convergence = valueOf(gridConvergenceAt(a));
    const { initial } = valueOf(geodesicInverse(a, b));
    expect.soft(degreesOf(initial)).toBeCloseTo(89.93843381, 6);
    expect.soft(degreesOf(grid)).toBeCloseTo(88.27533, 4);
    expect.soft(degreesOf(convergence)).toBeCloseTo(1.66306, 5);
    // True = grid + convergence, but for the curve of the geodesic on the map.
    expect.soft(degreesOf(trueFromGrid(grid, convergence) - initial)).toBeCloseTo(0, 2);
    expect.soft(gridFromTrue(trueFromGrid(grid, convergence), convergence)).toBe(grid);
    // West of its central meridian convergence is negative; a forced zone has its own.
    const p = at(38.4, 24.05);
    expect.soft(degreesOf(valueOf(gridConvergenceAt(p)))).toBeLessThan(0);
    expect.soft(degreesOf(valueOf(gridConvergenceAt(p, utmZone(34))))).toBeCloseTo(1.89561, 5);

    // East of true north, magnetic north makes the magnetic bearing smaller; both turns wrap.
    const north = trueBearingFromDegrees(2);
    const magnetic = magneticFromTrue(north, declinationFromDegrees(5));
    expect.soft(degreesOf(magnetic)).toBeCloseTo(357, 6);
    expect.soft(trueFromMagnetic(magnetic, declinationFromDegrees(5))).toBe(north);
    const west = magneticFromTrue(north, declinationFromDegrees(-5));
    expect.soft(degreesOf(west)).toBeCloseTo(7, 6);

    const display = [grid, ...[88, 359.4, 359.6, 359.98, 0].map(trueBearingFromDegrees)];
    expect.soft(display.map(bearingToWholeDegrees)).toEqual([88, 88, 359, 0, 0, 0]);
    expect.soft(display.map(bearingToMils)).toEqual([1569, 1564, 6389, 6393, 0, 0]);

    const refusals = [
      gridBearing(at(85, 24), b),
      gridBearing(a, at(38, 27.1)),
      gridBearing(a, at(NaN, 24)),
      gridConvergenceAt(p, utmZone(33)),
    ].map((result) => (result.ok ? 'ok' : result.error.code));
    expect(refusals).toEqual(['mgrs.polar', 'geo.out-of-zone', 'geo.range', 'geo.out-of-zone']);
  },
);

test(
  'the area of a polygon does not depend on its first corner or direction, and an outline that crosses itself is flagged',
  { tags: ['hot:geo'] },
  () => {
    // About 17 by 22 km; `Planimeter` 2.7 of GeographicLib.
    const ring = [at(38.35, 23.9), at(38.36, 24.1), at(38.55, 24.12), at(38.54, 23.92)];
    const measures = valueOf(polygonArea(ring));
    expect.soft(measures.areaM2 / 366_280_419).toBeCloseTo(1, 6);
    expect.soft(measures.perimeterM).toBeCloseTo(77313.842232, 4);
    expect.soft(measures.selfIntersecting).toBe(false);

    const [a, b, c, d] = ring as [Geodetic, Geodetic, Geodetic, Geodetic];
    const same = [
      [b, c, d, a],
      [d, c, b, a],
      [a, a, b, c, c, d, a], // closed, and with taps repeated
    ].map((other) => valueOf(polygonArea(other)));
    for (const other of same) {
      expect.soft(other.areaM2 / measures.areaM2).toBeCloseTo(1, 11);
      expect.soft(other.perimeterM).toBeCloseTo(measures.perimeterM, 6);
      expect.soft(other.selfIntersecting).toBe(false);
    }
    const halves = [valueOf(polygonArea([a, b, c])), valueOf(polygonArea([a, c, d]))];
    const sum = halves.reduce((total, half) => total + half.areaM2, 0);
    expect.soft(sum / measures.areaM2).toBeCloseTo(1, 6);

    // Across 180 degrees, as wide as the same outline elsewhere.
    const moved = ring.map((v) => at(v.latDeg, v.lonDeg + 155.98));
    expect.soft(valueOf(polygonArea(moved)).areaM2 / measures.areaM2).toBeCloseTo(1, 11);

    const crossing: readonly (readonly [string, readonly Geodetic[], boolean])[] = [
      ['a bow tie', [a, c, b, d], true],
      ['a corner on another edge', [at(0, 0), at(0, 2), at(2, 2), at(0, 1), at(2, 0)], true],
      ['a corner passed twice', [a, b, c, at(38.4, 24), d, at(38.4, 24)], true],
      ['a star that turns twice', [at(0, 0), at(2, 1), at(0, 2), at(1.4, 0), at(1.4, 2)], true],
      ['a notch', [a, b, c, at(38.4, 24), d], false],
      // Edges on one straight line, a meridian or the equator, that do not touch.
      ['two sides in line', [0, 1, 1.5, 2, 3, 1.5].map((y, i) => at(y, AWAY[i] ?? 0)), false],
      ['two sides in line, flat', [0, 1, 1.5, 2, 3, 1.5].map((x, i) => at(AWAY[i] ?? 0, x)), false],
      ['a triangle', [a, b, c], false],
      ['a line', [a, b], false],
    ];
    for (const [name, corners, isCrossing] of crossing) {
      for (const [i] of corners.entries()) {
        const turned = [...corners.slice(i), ...corners.slice(0, i)];
        const { selfIntersecting } = valueOf(polygonArea(turned));
        expect.soft(selfIntersecting, `${name}, from corner ${String(i)}`).toBe(isCrossing);
      }
    }
    expect.soft(valueOf(polygonArea([a, b])).areaM2).toBe(0);
    const nothing = { areaM2: 0, perimeterM: 0, selfIntersecting: false };
    expect
      .soft([[], [a], [a, a]].map((few) => valueOf(polygonArea(few))))
      .toEqual([nothing, nothing, nothing]);
    const wide = polygonArea([at(38, 10), at(38, 24), at(39, 24)]);
    expect(wide).toEqual({ ok: false, error: { code: 'geo.out-of-zone' } });
    expect(polygonArea([a, b, at(38, 400)])).toEqual({ ok: false, error: { code: 'geo.range' } });
  },
);
