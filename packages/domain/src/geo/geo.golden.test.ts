import { expect, test } from 'vitest';
import { toHex } from '../bytes/hex.ts';
import { InvariantError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import { sha256 } from '../hash/sha256.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { polygonArea } from './area.ts';
import { gridBearing, trueBearingFromDegrees } from './bearing.ts';
import { geodesicDirect, geodesicInverse } from './geodesic.ts';
import type { GeoError } from './geodetic.ts';
import { mgrsFromGeodetic, mgrsToText, parseMgrs } from './mgrs.ts';
import { tmForward, tmInverse } from './transverse-mercator.ts';
import { utmZoneOf } from './utm.ts';

const POINTS = 10_000;

/** The value of a result that cannot fail here. */
function valueOf<T>(result: Result<T, GeoError | { readonly code: string }>): T {
  if (!result.ok) throw new InvariantError(result.error.code);
  return result.value;
}

test(
  'projection, references, geodesics and areas give the same bits on every runtime',
  { tags: ['determinism'] },
  () => {
    const random = seededInts(5);
    const numbers: number[] = [];
    const out = new Float64Array(4);
    for (let i = 0; i < POINTS; i += 1) {
      // Half of the points over Greece, half anywhere between 80 S and 84 N; whole units of 10^-8 degrees.
      const isNear = i % 2 === 0;
      const latDeg = (isNear ? 34e8 + random.below(8e8) : -80e8 + 4 * random.below(41e8)) / 1e8;
      const lonDeg = (isNear ? 19e8 + random.below(11e8) : -180e8 + 9 * random.below(4e9)) / 1e8;
      const p = { latDeg, lonDeg };
      const lon0 = valueOf(utmZoneOf(p)) * 6 - 183;
      tmForward(lon0, latDeg < 0, latDeg, lonDeg, out);
      numbers.push(...out);
      tmInverse(lon0, latDeg < 0, out[0] ?? 0, out[1] ?? 0, out);
      numbers.push(...out);

      const text = mgrsToText(valueOf(mgrsFromGeodetic(p, 5)), false);
      for (let k = 0; k < text.length; k += 1) numbers.push(text.charCodeAt(k));
      const { southWest } = valueOf(parseMgrs(text));
      numbers.push(southWest.latDeg, southWest.lonDeg);

      const bearing = trueBearingFromDegrees(random.below(3600) / 10);
      const q = valueOf(geodesicDirect(p, bearing, random.below(200_000_000) / 1000));
      const { distanceM, initial, final } = valueOf(geodesicInverse(p, q));
      numbers.push(q.latDeg, q.lonDeg, distanceM, initial, final);
      if (isNear) {
        const r = valueOf(geodesicDirect(p, trueBearingFromDegrees(100), 5000));
        const { areaM2, perimeterM } = valueOf(polygonArea([p, q, r]));
        numbers.push(valueOf(gridBearing(p, r)), areaM2, perimeterM);
      }
    }
    expect(numbers.every((value) => Number.isFinite(value))).toBe(true);
    // The known answer was written by the first run, on Node 24 (Linux, x64), once the reference tests
    // passed. No number is a NaN, so the bytes are the same wherever the values are (SIM-DET-08).
    expect(toHex(sha256(new Uint8Array(Float64Array.from(numbers).buffer)))).toBe(
      'eb6f319014849ceec090da37976bca20a45657e7e047a50f9695e7c8e5db267e',
    );
  },
);
