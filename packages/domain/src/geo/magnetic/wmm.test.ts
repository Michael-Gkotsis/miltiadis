import { expect, inject, test } from 'vitest';
import { InvariantError } from '../../core/errors.ts';
import { abs, atan2 } from '../../det-math/index.ts';
import { declinationDeg } from './wmm.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to the tests of `domain` (`test.provide`). */
  export interface ProvidedContext {
    /** The text of `packages/domain/fixtures/geo/wmm2025-test-values.csv`. */
    wmmTestValuesCsv: string;
  }
}

const DEG_PER_RAD = 57.29577951308232;

/** The rows of the published table, by the column names of its header row. */
function publishedRows(): ReadonlyMap<string, number>[] {
  const [header = '', ...lines] = inject('wmmTestValuesCsv')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'));
  const columns = header.split(',');
  return lines.map((line) => {
    const cells = line.split(',').map(Number);
    return new Map(columns.map((column, i) => [column, cells[i] ?? NaN]));
  });
}

/** The size of the angle between two directions, in degrees: -179.9 and 180 are 0.1 apart. */
const apartDeg = (a: number, b: number): number => abs(((((a - b + 180) % 360) + 360) % 360) - 180);

test(
  'the declination and its yearly change are the published WMM2025 test values at every row',
  { tags: ['hot:geo'] },
  () => {
    const rows = publishedRows();
    expect(rows.length).toBe(100);
    for (const row of rows) {
      const at = (column: string): number => row.get(column) ?? NaN;
      const place = [at('latDeg'), at('lonDeg'), at('heightKm') * 1000] as const;
      const actual = declinationDeg(...place, at('decimalYear'));
      const name = `${String(at('decimalYear'))} at ${place.join(', ')}`;
      // The table prints the declination to 0.01 degree. The angle of its north and east field is sharper:
      // the north field is up to 7e-4 nT away from what the authors' own package (wmm-calculator 1.4.4)
      // gives for the same row, which is 1.5e-6 degree; that package and this function agree to 2e-12.
      const fromField = atan2(at('yNt'), at('xNt')) * DEG_PER_RAD;
      expect
        .soft(apartDeg(actual.declinationDeg, at('declinationDeg')), `${name}: declination`)
        .toBeLessThanOrEqual(0.005 + 1e-9);
      expect
        .soft(apartDeg(actual.declinationDeg, fromField), `${name}: declination from the field`)
        .toBeLessThan(2e-6);
      expect
        .soft(abs(actual.annualChangeDeg - at('dDeclinationDeg')), `${name}: change in a year`)
        .toBeLessThanOrEqual(0.5e-6 + 1e-9);
      expect.soft(actual.outsideValidity, name).toBe(false);
    }
  },
);

test(
  'a date outside 2025.0 to 2030.0 gets a value and the flag outsideValidity',
  { tags: ['hot:geo'] },
  () => {
    const athens = (year: number) => declinationDeg(37.9715, 23.7267, 100, year);
    expect(
      [2024.99, 2025, 2030, 2030.5].map((year) => [year, athens(year).outsideValidity]),
    ).toEqual([
      [2024.99, true],
      [2025, false],
      [2030, false],
      [2030.5, true],
    ]);
    // The value goes on with the model's yearly change, and does not stop at the end of its validity.
    const { declinationDeg: atEnd, annualChangeDeg } = athens(2030);
    expect(athens(2030.5).declinationDeg).toBeCloseTo(atEnd + annualChangeDeg / 2, 4);
  },
);

test(
  'at a geographic pole the declination is counted from the meridian asked for, and bad input throws geo.range',
  { tags: ['hot:geo'] },
  () => {
    for (const lat of [90, -90]) {
      // One direction of the field, seen from meridians that turn under it.
      const first = declinationDeg(lat, 0, 0, 2026);
      for (const lon of [-180, -90, 45, 180, 270]) {
        const { declinationDeg: seen, annualChangeDeg } = declinationDeg(lat, lon, 0, 2026);
        const turned = first.declinationDeg + (lat > 0 ? lon : -lon);
        expect.soft(apartDeg(seen, turned), `${String(lat)}, ${String(lon)}`).toBeLessThan(1e-9);
        expect.soft(annualChangeDeg).toBeCloseTo(first.annualChangeDeg, 9);
        // No jump on the way to the pole: 0.1 m away the answer is the same.
        const beside = declinationDeg(lat * (1 - 1e-8), lon, 0, 2026);
        expect.soft(apartDeg(seen, beside.declinationDeg)).toBeLessThan(1e-4);
      }
    }
    const refused: readonly (readonly [number, number, number, number])[] = [
      [90.0000001, 0, 0, 2026],
      [0, 360.0000001, 0, 2026],
      [0, 0, -11_001, 2026],
      [0, 0, 850_001, 2026],
      [NaN, 0, 0, 2026],
      [0, NaN, 0, 2026],
      [0, 0, NaN, 2026],
      [0, 0, 0, Infinity],
    ];
    for (const input of refused) {
      let thrown: unknown;
      try {
        declinationDeg(...input);
      } catch (error) {
        thrown = error;
      }
      expect.soft(thrown, input.join(', ')).toBeInstanceOf(InvariantError);
      expect.soft(thrown, input.join(', ')).toMatchObject({ code: 'geo.range' });
    }
  },
);
