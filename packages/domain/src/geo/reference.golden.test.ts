import { expect, inject, test } from 'vitest';
import type { Result } from '../core/result.ts';
import { abs, cos, floor, min, round } from '../det-math/index.ts';
import { polygonArea } from './area.ts';
import type { TrueBearing } from './bearing.ts';
import { geodesicDirect, geodesicInverse } from './geodesic.ts';
import {
  DEGREES_PER_RADIAN,
  RADIANS_PER_DEGREE,
  type Geodetic,
  type GeoError,
} from './geodetic.ts';
import { mgrsFromGeodetic, mgrsToText } from './mgrs.ts';
import { GeoStatus, tmForward, tmInverse } from './transverse-mercator.ts';
import { utmFromGeodetic } from './utm.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to the tests of `domain` (`test.provide`). */
  export interface ProvidedContext {
    /** The files `packages/domain/fixtures/geo/<name>-reference.v1.csv`, by name. */
    geoReferenceText: Readonly<Record<string, string>>;
  }
}

const TURN = 4_294_967_296;

/** The rows of a reference file, each as its fields; the lines with `#` say where they come from. */
function rowsOf(name: string): readonly (readonly string[])[] {
  const text = inject('geoReferenceText')[name] ?? '';
  const rows = text.split('\n').filter((line) => line !== '' && !line.startsWith('#'));
  return rows.map((line) => line.split(','));
}

/** Notes a row whose value is farther from the expected one than `tolerance`. */
class Misses {
  readonly rows: string[] = [];

  /** Compares one number; NaN is a miss. */
  check(row: readonly string[], what: string, actual: number, expected: number, tolerance: number) {
    if (abs(actual - expected) <= tolerance) return;
    this.rows.push(`${row.join(',')}: ${what} is ${String(actual)}, not ${String(expected)}`);
  }
}

/** The value of a result, or a value that misses every expectation. */
const orElse = <T>(result: Result<T, GeoError>, fallback: T): T =>
  result.ok ? result.value : fallback;

/** How far east of `expected` a longitude lies, in degrees of latitude: near the pole a degree is short. */
const eastOf = (lonDeg: number, expected: number, latDeg: number): number =>
  (lonDeg - expected) * cos(latDeg * RADIANS_PER_DEGREE);

const NOWHERE: Geodetic = { latDeg: NaN, lonDeg: NaN };

test(
  'the projection agrees with PROJ within 0.01 mm, and with GeographicLib in convergence and scale',
  { tags: ['hot:geo'] },
  () => {
    const rows = rowsOf('utm');
    expect(rows.length).toBe(5012);
    const misses = new Misses();
    const out = new Float64Array(4);
    for (const row of rows) {
      const [lat = 0, lon = 0, zone = 0, easting = 0, northing = 0, convergence = 0, scale = 0] =
        row.map(Number);
      const lon0 = zone * 6 - 183;
      const south = lat < 0;
      misses.check(row, 'status', tmForward(lon0, south, lat, lon, out), GeoStatus.Ok, 0);
      misses.check(row, 'easting', out[0] ?? 0, easting, 1e-5);
      misses.check(row, 'northing', out[1] ?? 0, northing, 1e-5);
      misses.check(row, 'convergence', (out[2] ?? 0) * DEGREES_PER_RADIAN, convergence, 1e-11);
      misses.check(row, 'scale', out[3] ?? 0, scale, 1e-12);
      misses.check(row, 'status', tmInverse(lon0, south, easting, northing, out), GeoStatus.Ok, 0);
      misses.check(row, 'latitude', out[0] ?? 0, lat, 1e-10);
      misses.check(row, 'longitude', eastOf(out[1] ?? 0, lon, lat), 0, 1e-10);
    }
    expect(misses.rows).toEqual([]);
  },
);

test(
  'every MGRS reference is that of GeographicLib, and GEOTRANS differs only next to a whole metre',
  { tags: ['hot:geo'] },
  () => {
    const rows = rowsOf('mgrs');
    expect(rows.length).toBe(21_674);
    const wrong: string[] = [];
    const unexplained: string[] = [];
    // The random points come first; after them come edges, where the two programs differ most.
    const RANDOM = 20_000;
    const differing = { random: 0, edges: 0 };
    for (const [index, row] of rows.entries()) {
      const [lat = '', lon = '', expected = '', geotrans = ''] = row;
      const p = { latDeg: Number(lat), lonDeg: Number(lon) };
      const ref = mgrsFromGeodetic(p, 5);
      const text = ref.ok ? mgrsToText(ref.value, false) : ref.error.code;
      if (text !== expected) wrong.push(`${lat}, ${lon}: ${text}, not ${expected}`);
      if (geotrans === '') continue;
      differing[index < RANDOM ? 'random' : 'edges'] += 1;
      // GEOTRANS rounds to the millimetre before it truncates. Our rule floors the coordinate itself
      // (M1 plan 4.3, open question 2), so the two differ only this close below a metre line. At the
      // equator GEOTRANS also takes a point 1.1 mm south of it for one on it.
      const utm = utmFromGeodetic(p);
      const toNextMetre = (value: number): number => floor(value) + 1 - value;
      const gap = utm.ok
        ? min(toNextMetre(utm.value.eastingM), toNextMetre(utm.value.northingM))
        : NaN;
      if (!(gap <= (lat === '-0.00000001' ? 0.0012 : 0.0005001))) {
        unexplained.push(`${lat}, ${lon}: ${text}, GEOTRANS ${geotrans}, ${String(gap)} m`);
      }
    }
    expect(wrong).toEqual([]);
    expect(unexplained).toEqual([]);
    // Under 0.2 % of the random points (M1 plan 10.2).
    expect(differing).toEqual({ random: 19, edges: 149 });
  },
);

test(
  'geodesics and polygons agree with GeographicLib: 0.01 mm, 10^-7 degrees and 10^-6 of the area',
  { tags: ['hot:geo'] },
  () => {
    const rows = rowsOf('geodesic');
    expect(rows.length).toBe(2600);
    const misses = new Misses();
    for (const row of rows) {
      const n = row.slice(1).map(Number);
      const at = (index: number): Geodetic => ({
        latDeg: n[index] ?? NaN,
        lonDeg: n[index + 1] ?? NaN,
      });
      if (row[0] === 'inverse') {
        const none = 0 as TrueBearing;
        const line = geodesicInverse(at(0), at(2));
        const { distanceM, initial, final } = orElse(line, {
          distanceM: NaN,
          initial: none,
          final: none,
        });
        const [, , , , distance = 0, first = 0, last = 0] = n;
        misses.check(row, 'distance', distanceM, distance, 1e-5);
        const off = (bearing: TrueBearing, degrees: number): number => {
          const turns = bearing / TURN - degrees / 360;
          return 360 * (turns - round(turns));
        };
        // Rounding moves an end by up to 0.0001 mm, which shows in the direction of the shortest lines.
        const tolerance = 1e-7 + (1e-7 / distance) * DEGREES_PER_RADIAN;
        misses.check(row, 'first bearing', off(initial, first), 0, tolerance);
        misses.check(row, 'last bearing', off(final, last), 0, tolerance);
      } else if (row[0] === 'direct') {
        const [, , bearing = 0, distance = 0, lat = 0, lon = 0] = n;
        const end = orElse(geodesicDirect(at(0), bearing as TrueBearing, distance), NOWHERE);
        misses.check(row, 'latitude', end.latDeg, lat, 1e-10);
        misses.check(row, 'longitude', eastOf(end.lonDeg, lon, lat), 0, 1e-10);
      } else {
        const corners = Array.from({ length: (n.length - 2) / 2 }, (_, i) => at(2 + 2 * i));
        const none = { areaM2: NaN, perimeterM: NaN, selfIntersecting: true };
        const { areaM2, perimeterM, selfIntersecting } = orElse(polygonArea(corners), none);
        misses.check(row, 'area, relative', areaM2 / (n[0] ?? NaN), 1, 1e-6);
        misses.check(row, 'perimeter', perimeterM, n[1] ?? NaN, 1e-4);
        misses.check(row, 'crossing', Number(selfIntersecting), 0, 0);
      }
    }
    expect(misses.rows).toEqual([]);
  },
);
