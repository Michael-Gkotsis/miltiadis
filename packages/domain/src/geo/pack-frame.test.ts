import { expect, test } from 'vitest';
import { abs, round } from '../det-math/exact.ts';
import { aPackManifest } from '../testing/builders.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { DEGREES_PER_RADIAN } from './geodetic.ts';
import {
  frameExtentE7,
  frameGrid,
  geodeticFromGridMm,
  gridMmFromGeodetic,
  packFrameOf,
  type PackFrame,
} from './pack-frame.ts';
import { GeoStatus, tmInverse } from './transverse-mercator.ts';
import { utmZone } from './utm.ts';

/** A frame of zone 34 that lies on both sides of 24 degrees east. */
const frame: PackFrame = {
  utmZone: utmZone(34),
  hemisphere: 'N',
  originEastingM: 755_200,
  originNorthingM: 4_300_800,
  widthM: 20_480,
  heightM: 20_480,
};

test(
  'a position keeps its place through grid millimetres to one unit of 10^-8 degrees, and grid millimetres to 1 mm',
  { tags: ['hot:geo'] },
  () => {
    const random = seededInts(7);
    const mm = new Int32Array(2);
    const moved = new Int32Array(2);
    const position = new Float64Array(2);
    // 512 m to the west and to the south; and the same ground in a frame of the southern hemisphere.
    const shifted = { ...frame, originEastingM: 754_688, originNorthingM: 4_300_288 };
    const south = { ...frame, hemisphere: 'S', originNorthingM: 10_000_000 - 4_300_800 } as const;
    for (let i = 0; i < 100; i += 1) {
      const latE8 = 3_882_000_000 + random.below(18_000_000);
      const lonE8 = 2_396_000_000 + random.below(20_000_000);
      const name = `${String(latE8)}, ${String(lonE8)}`;
      expect.soft(gridMmFromGeodetic(frame, latE8 / 1e8, lonE8 / 1e8, mm), name).toBe(GeoStatus.Ok);
      const [x = 0, y = 0] = mm;
      geodeticFromGridMm(frame, x, y, position);
      const [lat = 0, lon = 0] = position;
      expect.soft(abs(round(lat * 1e8) - latE8), name).toBeLessThanOrEqual(1);
      expect.soft(abs(round(lon * 1e8) - lonE8), name).toBeLessThanOrEqual(1);
      gridMmFromGeodetic(frame, round(lat * 1e8) / 1e8, round(lon * 1e8) / 1e8, moved);
      expect.soft(abs((moved[0] ?? 0) - x), name).toBeLessThanOrEqual(1);
      expect.soft(abs((moved[1] ?? 0) - y), name).toBeLessThanOrEqual(1);
      gridMmFromGeodetic(shifted, latE8 / 1e8, lonE8 / 1e8, moved);
      expect.soft([...moved], name).toEqual([x + 512_000, y + 512_000]);
      gridMmFromGeodetic(south, -latE8 / 1e8, lonE8 / 1e8, moved);
      expect.soft(abs((moved[1] ?? 0) + y), name).toBeLessThanOrEqual(1);
      geodeticFromGridMm(south, x, -y, position);
      expect.soft(abs(round((position[0] ?? 0) * 1e8) + latE8), name).toBeLessThanOrEqual(1);
    }
    // 38.4 N, 24.05 E is E 766,349.8121 and N 4,254,603.1682 in zone 34 by PROJ, south of the frame.
    gridMmFromGeodetic(frame, 38.4, 24.05, mm);
    expect([...mm]).toEqual([11_149_812, -46_196_832]);
    // Too far for the zone, and too far for an int32: nothing is written.
    expect(gridMmFromGeodetic(frame, 38.4, 27.1, mm)).toBe(GeoStatus.OutOfZone);
    expect(gridMmFromGeodetic(frame, 10, 21, mm)).toBe(GeoStatus.OutOfZone);
    expect(gridMmFromGeodetic(frame, 91, 21, mm)).toBe(GeoStatus.Range);
    expect([...mm]).toEqual([11_149_812, -46_196_832]);
    expect(geodeticFromGridMm(frame, 1e12, 0, position)).toBe(GeoStatus.Range);
  },
);

test(
  'the box, the convergence plane and the scale error of a frame are those of PROJ',
  { tags: ['hot:geo'] },
  () => {
    // PROJ 9.8.1: least squares over the same 9 by 9 points of its own convergence, 1,843,357.32 +
    // 7,233.66 per km east + 617.43 per km north, residual 243.3; largest scale 1 + 535.97e-6.
    const grid = frameGrid(frame);
    expect(grid.ok).toBe(true);
    if (!grid.ok) return;
    const { c0, cE, cN, maxFitError } = grid.value.convergence;
    expect({ c0, cE, cN }).toEqual({ c0: 1_843_357, cE: 7234, cN: 617 });
    expect(grid.value.maxScaleErrorPpm).toBe(536);
    // The stored plane is rounded, so its residual is a little larger; it holds between the points too.
    expect(maxFitError).toBeGreaterThanOrEqual(244);
    expect(maxFitError).toBeLessThanOrEqual(251);
    const out = new Float64Array(4);
    for (const [east, north] of [
      [0, 0],
      [20.48, 20.48],
      [10, 10],
      [3.3, 17.9],
    ] as const) {
      tmInverse(21, false, 755_200 + east * 1000, 4_300_800 + north * 1000, out);
      const exact = (out[2] ?? 0) * DEGREES_PER_RADIAN * 1e6;
      const residual = abs(c0 + cE * east + cN * north - exact);
      expect.soft(residual, `${String(east)}, ${String(north)}`).toBeLessThanOrEqual(maxFitError);
    }

    // Mirrored at the equator the convergence changes its sign, and north and south change places.
    const south = frameGrid({ ...frame, hemisphere: 'S', originNorthingM: 10_000_000 - 4_321_280 });
    expect(south.ok && south.value.convergence).toMatchObject({
      c0: -1_856_002,
      cE: -7234,
      cN: 617,
    });

    // Across the central meridian the northern edge reaches farther north than its corners.
    const across = { ...frame, originEastingM: 460_800, widthM: 76_800, heightM: 51_200 };
    expect(frameExtentE7(across)).toEqual({
      ok: true,
      value: {
        minLonE7: 205_452_690,
        minLatE7: 388_551_537,
        maxLonE7: 214_361_711,
        maxLatE7: 393_174_022,
      },
    });
    const nowhere = { ...frame, originEastingM: 1e12 };
    expect(frameExtentE7(nowhere)).toEqual({ ok: false, error: { code: 'geo.range' } });
    const far = { ...frame, originEastingM: 1_300_480 };
    expect(frameExtentE7(far)).toEqual({ ok: false, error: { code: 'geo.out-of-zone' } });
    expect(frameGrid(far)).toEqual({ ok: false, error: { code: 'geo.out-of-zone' } });
    expect(packFrameOf(aPackManifest())).toEqual(aPackManifest().frame);
  },
);
