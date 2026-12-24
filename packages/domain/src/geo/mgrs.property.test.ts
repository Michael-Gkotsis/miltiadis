import { expect, test } from 'vitest';
import { seededInts } from '../testing/seeded-ints.ts';
import { mgrsFromGeodetic, mgrsToText, parseMgrs } from './mgrs.ts';
import { geodeticFromUtm, utmFromGeodetic, utmZone } from './utm.ts';

test(
  'a reference at every digit count reads back as a cell that contains the position, near every kind of edge',
  { tags: ['hot:geo'] },
  () => {
    const random = seededInts(3);
    const within = (span: number): number => (random.below(200_001) / 100_000 - 1) * span;
    // About a metre is 1e-5 degrees.
    const places: readonly (() => readonly [number, number])[] = [
      () => [78 + within(6), within(180)],
      () => [within(80), within(180)],
      () => [38 + within(4), 24 + within(1e-5)],
      () => [40 + within(1e-5), 23 + within(3)],
      () => {
        // A corner of a 100 km square of zone 34, and a metre around it.
        const corner = geodeticFromUtm({
          zone: utmZone(34),
          south: false,
          eastingM: 300_000 + 100_000 * random.below(5),
          northingM: 3_800_000 + 100_000 * random.below(8),
        });
        if (!corner.ok) return [38, 22];
        return [corner.value.latDeg + within(1e-5), corner.value.lonDeg + within(1e-5)];
      },
    ];
    for (let i = 0; i < 100; i += 1) {
      const [latDeg, lonDeg] = places[i % places.length]?.() ?? [38, 22];
      const point = utmFromGeodetic({ latDeg, lonDeg });
      const finest = mgrsFromGeodetic({ latDeg, lonDeg }, 5);
      const name = `${String(latDeg)}, ${String(lonDeg)}`;
      expect.soft(point.ok && finest.ok, name).toBe(true);
      if (!point.ok || !finest.ok) continue;
      for (const digits of [0, 1, 2, 3, 4, 5] as const) {
        const ref = mgrsFromGeodetic({ latDeg, lonDeg }, digits);
        const cell = parseMgrs(ref.ok ? mgrsToText(ref.value, false) : '');
        expect.soft(ref.ok && cell.ok && cell.value.ref, name).toEqual(ref.ok && ref.value);
        if (!ref.ok || !cell.ok) continue;
        const { sizeM, southWest } = cell.value;
        const cut = (value: number): number => (value - (value % sizeM)) / sizeM;
        expect.soft(ref.value, name).toMatchObject({
          easting: cut(finest.value.easting),
          northing: cut(finest.value.northing),
        });
        // Near the pole the corner of a wide cell lies too far from the meridian to be projected.
        if (latDeg > 70 && sizeM > 1000) continue;
        const corner = utmFromGeodetic(southWest, point.value.zone);
        expect.soft(corner.ok, name).toBe(true);
        if (!corner.ok) continue;
        const east = point.value.eastingM - corner.value.eastingM;
        const north = point.value.northingM - corner.value.northingM;
        for (const inside of [east, north]) {
          expect.soft(inside, `${name}, ${String(digits)}`).toBeGreaterThan(-1e-6);
          expect.soft(inside, `${name}, ${String(digits)}`).toBeLessThan(sizeM + 1e-6);
        }
      }
    }
  },
);
