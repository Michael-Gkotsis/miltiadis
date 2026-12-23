import { expect, test } from 'vitest';
import { toHex } from '../bytes/hex.ts';
import { InvariantError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import { sha256 } from '../hash/sha256.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { polygonArea } from './area.ts';
import { parseCoordinateText } from './coordinate-text.ts';
import { gridFromGeodetic, REFERENCE_SYSTEMS, referenceText, sheetGrid } from './crs.ts';
import { gridBearing, trueBearingFromDegrees } from './bearing.ts';
import { geodesicDirect, geodesicInverse } from './geodesic.ts';
import type { GeoError } from './geodetic.ts';
import { mgrsGridLines, referenceGridLines, type MgrsGridBuffers } from './mgrs-grid.ts';
import { mgrsFromGeodetic, mgrsToText, parseMgrs } from './mgrs.ts';
import { frameExtentE7, frameGrid, gridMmFromGeodetic } from './pack-frame.ts';
import { tmForward, tmInverse } from './transverse-mercator.ts';
import { utmZone, utmZoneOf } from './utm.ts';

const POINTS = 10_000;

/** The value of a result that cannot fail here. */
function valueOf<T>(result: Result<T, GeoError | { readonly code: string }>): T {
  if (!result.ok) throw new InvariantError(result.error.code);
  return result.value;
}

test(
  'projection, references, geodesics, areas, a pack frame and the grid lines give the same bits on every runtime',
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

    // A frame in zone 34 and a view, both across 24 degrees east.
    const frame = {
      utmZone: utmZone(34),
      hemisphere: 'N',
      originEastingM: 755_200,
      originNorthingM: 4_300_800,
      widthM: 20_480,
      heightM: 20_480,
    } as const;
    const { convergence, maxScaleErrorPpm } = valueOf(frameGrid(frame));
    numbers.push(...Object.values(convergence), maxScaleErrorPpm);
    numbers.push(...Object.values(valueOf(frameExtentE7(frame))));
    const mm = new Int32Array(2);
    gridMmFromGeodetic(frame, 38.9, 24.1, mm);
    numbers.push(...mm);
    const grid: MgrsGridBuffers = {
      coords: new Float64Array(0),
      lineStart: new Uint32Array(0),
      labels: [],
    };
    const view = { west: 23.9, south: 38.8, east: 24.1, north: 38.9 };
    const { lines, vertices } = mgrsGridLines(view, 15, grid);
    expect(lines).toBeGreaterThan(256); // the buffers grow while they are written
    numbers.push(...grid.coords.subarray(0, 2 * vertices));
    numbers.push(...grid.lineStart.subarray(0, lines + 1));

    expect(numbers.every((value) => Number.isFinite(value))).toBe(true);
    // The known answer was written by the first run, on Node 24 (Linux, x64), once the reference tests
    // passed. No number is a NaN, so the bytes are the same wherever the values are (SIM-DET-08).
    expect(toHex(sha256(new Uint8Array(Float64Array.from(numbers).buffer)))).toBe(
      'dca9f41c1a1753ceeb60ab4f6dfee31575a6c55c95764e5fc9d0d879351aa8b6',
    );
  },
);

test(
  'ED50 and Greek Grid coordinates, texts read back and grid lines give the same bits on every runtime',
  { tags: ['determinism'] },
  () => {
    const random = seededInts(28);
    const numbers: number[] = [];
    const out = new Float64Array(2);
    const grid: MgrsGridBuffers = {
      coords: new Float64Array(0),
      lineStart: new Uint32Array(0),
      labels: [],
    };
    const view = { west: 23.98, south: 38.88, east: 24.02, north: 38.9 };
    for (const id of ['ed50-mgrs', 'ggrs87-tm87'] as const) {
      const system = REFERENCE_SYSTEMS[id];
      const sheet = sheetGrid(system.grid.id, utmZone(34));
      for (let i = 0; i < 2000; i += 1) {
        // Greece, in whole units of 10^-8 degrees.
        const latDeg = (34.5e8 + random.below(7e8)) / 1e8;
        const lonDeg = (19.5e8 + random.below(7e8)) / 1e8;
        gridFromGeodetic(sheet, latDeg, lonDeg, out);
        const text = valueOf(referenceText(id, { latDeg, lonDeg }, 5));
        const { position } = valueOf(parseCoordinateText(text, system.grid));
        numbers.push(...out, position.latDeg, position.lonDeg);
      }
      const { lines, vertices } = referenceGridLines(id, view, 15, grid);
      numbers.push(lines, ...grid.coords.subarray(0, 2 * vertices));
    }
    expect(numbers.every((value) => Number.isFinite(value))).toBe(true);
    // The known answer was written by the first run, on Node 24 (Linux, x64), once `crs.test.ts` passed.
    expect(toHex(sha256(new Uint8Array(Float64Array.from(numbers).buffer)))).toBe(
      '81d7e1993aec1ef4688e090139e33f7324f85834079897df4908574399e5a336',
    );
  },
);
