import { expect, inject, test } from 'vitest';
import { abs } from '../det-math/exact.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { bearingToMils, gridBearing, gridConvergenceAt, referenceGridLeg } from './bearing.ts';
import { parseCoordinateText } from './coordinate-text.ts';
import {
  geodeticFromGrid,
  gridFromGeodetic,
  REFERENCE_SYSTEMS,
  referenceText,
  sheetGrid,
  type ReferenceSystemId,
} from './crs.ts';
import { GeoStatus } from './transverse-mercator.ts';
import { utmZone } from './utm.ts';

test(
  'ED50 and Greek Grid coordinates are those of PROJ within 0.01 mm both ways, and ED50 references have the letters of GeographicLib',
  { tags: ['hot:geo'] },
  () => {
    const text = inject('geoReferenceText')['crs'] ?? '';
    const rows = text.split('\n').filter((line) => line !== '' && !line.startsWith('#'));
    expect(rows.length).toBe(469);
    const misses: string[] = [];
    const out = new Float64Array(2);
    const near = (row: string, x: number, y: number, tolerance: number): void => {
      const [a = NaN, b = NaN] = out;
      if (!(abs(a - x) <= tolerance && abs(b - y) <= tolerance)) {
        misses.push(`${row}: ${String(a)}, ${String(b)}, not ${String(x)}, ${String(y)}`);
      }
    };
    for (const row of rows) {
      const fields = row.split(',');
      const numbers = fields.map(Number);
      const [latDeg = NaN, lonDeg = NaN, zone = 0] = numbers;
      const systems = [
        [sheetGrid('ed50-utm', utmZone(zone)), 3],
        [sheetGrid('ggrs87-tm87'), 8],
      ] as const;
      for (const [grid, from] of systems) {
        const [e = NaN, n = NaN, backLat = NaN, backLon = NaN] = numbers.slice(from);
        expect.soft(gridFromGeodetic(grid, latDeg, lonDeg, out), row).toBe(GeoStatus.Ok);
        near(row, e, n, 1e-5);
        expect.soft(geodeticFromGrid(grid, e, n, out), row).toBe(GeoStatus.Ok);
        near(row, backLat, backLon, 1e-10);
      }
      const reference = referenceText('ed50-mgrs', { latDeg, lonDeg }, 5, false);
      if (!reference.ok || reference.value !== fields[7]) misses.push(`${row}: reference`);
    }
    expect(misses).toEqual([]);

    // A sheet in zone 34 goes on past 24 degrees east: M1 plan 10.7, `crs-ed50-evia`, by PROJ 9.8.1.
    gridFromGeodetic(sheetGrid('ed50-utm', utmZone(34)), 38.4, 24.05, out);
    near('Evia in zone 34', 766_412.16, 4_254_785.653, 0.0006);
    expect(misses).toEqual([]);
  },
);

test(
  'a position written in any system reads back to its own cell, with the name before or after it, and is refused in the other systems and outside the area',
  { tags: ['hot:geo'] },
  () => {
    const ids: readonly ReferenceSystemId[] = ['wgs84-mgrs', 'ed50-mgrs', 'ggrs87-tm87'];
    const random = seededInts(39);
    for (let i = 0; i < 100; i += 1) {
      const p = {
        latDeg: (34.5e6 + random.below(7e6)) / 1e6,
        lonDeg: (19.5e6 + random.below(10e6)) / 1e6,
      };
      for (const id of ids) {
        const { name, grid } = REFERENCE_SYSTEMS[id];
        const text = referenceText(id, p, 5);
        const label = `${id} ${JSON.stringify(p)} ${JSON.stringify(text)}`;
        if (!text.ok) throw new Error(label);
        const back = parseCoordinateText(`${name} ${text.value}`, grid);
        if (!back.ok) throw new Error(`${label}: ${back.error.code}`);
        expect.soft(parseCoordinateText(`${text.value} (${name})`, grid), label).toEqual(back);
        // Half a diagonal of the cell is 0.71 m, 0.0000082 degrees of longitude at most.
        expect.soft(abs(back.value.position.latDeg - p.latDeg), label).toBeLessThan(6.5e-6);
        expect.soft(abs(back.value.position.lonDeg - p.lonDeg), label).toBeLessThan(8.7e-6);
        expect.soft(referenceText(id, back.value.position, 5), label).toEqual(text);
        for (const other of ids.filter((one) => one !== id)) {
          const wrong = parseCoordinateText(`${name} ${text.value}`, REFERENCE_SYSTEMS[other].grid);
          expect.soft(wrong, label).toEqual({ ok: false, error: { code: 'coord.grid-mismatch' } });
        }
      }
    }
    const texts = (latDeg: number, lonDeg: number, digits: 3 | 5): readonly string[] =>
      ids.map((id) => {
        const text = referenceText(id, { latDeg, lonDeg }, digits);
        return text.ok ? text.value : text.error.code;
      });
    expect(texts(37.9715, 23.7267, 3)).toEqual([
      '34S GH 395 061',
      '34S GH 395 063',
      'E 475800 N 4202400',
    ]);
    // Cairo: the datums are not used there, and an answer would be wrong without a sign of it.
    expect(texts(30.05, 31.25, 5)).toEqual([
      '36R UU 31288 25616',
      'geo.out-of-area',
      'geo.out-of-area',
    ]);
    expect(texts(NaN, 23, 5)).toEqual(['geo.range', 'geo.range', 'geo.range']);
  },
);

test(
  'the grid of a system gives its own grid north and length: TM87 lies the convergence of zone 34 ' +
    'from UTM near 24 degrees, across the equator a line keeps its length, and there is none outside',
  { tags: ['hot:geo'] },
  () => {
    // Landmarks alpha and bravo of the fixture pack: 1000 m apart, due east of each other.
    const alpha = { latDeg: 38.00165228, lonDeg: 23.99349318 };
    const bravo = { latDeg: 38.00165173, lonDeg: 24.00487875 };
    const leg = (id: ReferenceSystemId) => {
      const found = referenceGridLeg(id, alpha, bravo);
      if (!found.ok) throw new Error(found.error.code);
      return found.value;
    };
    // The same bits as the bearing on the grid of WGS 84.
    expect(leg('wgs84-mgrs').bearing).toEqual(
      (gridBearing(alpha, bravo) as { value: number }).value,
    );
    // Grid north of zone 34 lies 1.84 degrees (33 mils) east of true north, that of TM87 on it.
    const convergence = gridConvergenceAt(alpha);
    expect(convergence.ok ? (convergence.value * 360) / 4_294_967_296 : NaN).toBeCloseTo(1.844, 3);
    expect(
      [leg('wgs84-mgrs'), leg('ed50-mgrs'), leg('ggrs87-tm87')].map((l) =>
        bearingToMils(l.bearing),
      ),
    ).toEqual([1567, 1567, 1600]);
    // The scale at 3 degrees from a central meridian is above 1, on it 0.9996.
    expect(leg('wgs84-mgrs').distanceM).toBeCloseTo(1000.45, 1);
    expect(leg('ggrs87-tm87').distanceM).toBeCloseTo(999.6, 1);
    // Northings count from the equator: a false northing would add 10,000 km to this line.
    const across = referenceGridLeg(
      'wgs84-mgrs',
      { latDeg: -0.005, lonDeg: 21 },
      { latDeg: 0.005, lonDeg: 21 },
    );
    expect(across.ok ? across.value.distanceM : NaN).toBeCloseTo(1105.3, 0);
    const cairo = { latDeg: 30.05, lonDeg: 31.25 };
    expect(referenceGridLeg('ggrs87-tm87', alpha, cairo)).toEqual({
      ok: false,
      error: { code: 'geo.out-of-area' },
    });
  },
);
