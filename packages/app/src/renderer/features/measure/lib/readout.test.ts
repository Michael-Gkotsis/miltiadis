import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { addWorkspaceMessages, createI18n } from '@/shared/i18n/index.ts';
import type { BearingReference } from '@/shared/config/index.ts';
import { MEASURE_LOOK } from '../model/look.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { readoutOf, summaryOf, type Wording } from './readout.ts';

// Landmarks of the fixture pack: bravo lies 1000 m from alpha, at a true bearing of 90 degrees.
const ALPHA: Geodetic = { latDeg: 38.00165228, lonDeg: 23.99349318 };
const BRAVO: Geodetic = { latDeg: 38.00165173, lonDeg: 24.00487875 };
/** About 3 km east of alpha, far enough for the grid to differ by more than 0.5 m. */
const FAR: Geodetic = { latDeg: 38.00165, lonDeg: 24.02766 };
const VERY_FAR: Geodetic = { latDeg: 38.00165, lonDeg: 24.25 };

test(
  'a readout gives the length without a group separator and the bearing from the chosen north',
  { tags: ['hot:geo'] },
  () => {
    const i18n = createI18n();
    addWorkspaceMessages(i18n);
    const t = i18n.getFixedT('en', 'measure');
    const words = (reference: BearingReference, decimalYear = 2026.5): Wording => ({
      t,
      locale: 'en',
      reference,
      system: 'wgs84-mgrs',
      decimalYear,
    });
    const rows: readonly (readonly [Wording, string, string])[] = [
      // Grid north of zone 34 lies 1.8 degrees east of true north at this place.
      [words('grid'), '1000 m · 088° grid', '1567 mils'],
      [words('true'), '1000 m · 090° true', '1600 mils'],
      // The declination is some 5 degrees east.
      [words('magnetic'), '1000 m · 085° magnetic', '1508 mils'],
    ];
    for (const [wording, main, detail] of rows) {
      expect.soft(readoutOf(wording, 'distance', [ALPHA, BRAVO])).toEqual({ main, detail });
    }
    expect
      .soft(readoutOf(words('magnetic', 2035), 'distance', [ALPHA, BRAVO])?.detail)
      .toContain('Magnetic model out of date');
    // The bearing tool leads with the angle; a long line also says its length on the grid.
    const long = readoutOf(words('true'), 'bearing', [ALPHA, FAR]);
    expect.soft(long?.main).toBe('090° true');
    expect.soft(long?.detail).toMatch(/mils · 3001 m · 3002 m on the grid$/);
    // From ten kilometres on it reads in kilometres.
    expect
      .soft(readoutOf(words('true'), 'distance', [ALPHA, VERY_FAR])?.main)
      .toMatch(/^22\.5 km · /);
    // With TM87 chosen, grid north and the grid's length are those of TM87, and both say so: here its
    // grid north lies 1.84 degrees (33 mils) west of that of zone 34, and its scale is below 1.
    const tm87 = (reference: BearingReference): Wording => ({
      ...words(reference),
      system: 'ggrs87-tm87',
    });
    expect.soft(readoutOf(tm87('grid'), 'distance', [ALPHA, BRAVO])).toEqual({
      main: '1000 m · 090° TM87 grid',
      detail: '1600 mils',
    });
    expect
      .soft(readoutOf(tm87('grid'), 'bearing', [ALPHA, FAR])?.detail)
      .toMatch(/mils · 3001 m · 3000 m on the TM87 grid$/);
    expect
      .soft(readoutOf(tm87('true'), 'distance', [ALPHA, BRAVO])?.main)
      .toBe('1000 m · 090° true');
    // Outside the area of TM87 there is no grid to count from, and that is said.
    const cairo = { latDeg: 30.05, lonDeg: 31.25 };
    const north = { latDeg: 30.06, lonDeg: 31.25 };
    expect
      .soft(readoutOf(tm87('grid'), 'bearing', [cairo, north])?.detail)
      .toBe('no TM87 grid here');
    const corner = { ...BRAVO, latDeg: 38.0106 };
    const area = readoutOf(words('grid'), 'area', [ALPHA, BRAVO, corner]);
    expect.soft(area?.main).toMatch(/^(\d+ m²|\d+\.\d+ km²)$/);
    expect.soft(area?.detail).toMatch(/^Perimeter 3\d{3} m$/);
    expect.soft(readoutOf(words('grid'), 'distance', [ALPHA])).toBeNull();
    // The area of a strip is said only where its edge goes round just its ground.
    const corridor = (points: readonly Geodetic[]): Measurement => ({
      id: 1,
      kind: 'corridor',
      label: '',
      labelStyle: FIGURE_STYLE,
      paint: 'blue',
      look: MEASURE_LOOK,
      hasFigures: true,
      extent: { kind: 'strip', widthM: 2_000, headM: null },
      marker: null,
      points,
      branches: [],
      shape: 'straight',
      bends: [],
      ways: [],
      rings: [],
      groupId: null,
      typeId: null,
      isLocked: false,
    });
    expect
      .soft(summaryOf(words('grid'), corridor([ALPHA, BRAVO]))?.detail)
      .toMatch(/^Area 2\.00 km²/);
    const bent = { latDeg: ALPHA.latDeg + 0.0066, lonDeg: ALPHA.lonDeg + 0.0078 };
    const short = corridor([ALPHA, bent, { ...bent, lonDeg: bent.lonDeg + 0.0033 }]);
    expect
      .soft(summaryOf(words('grid'), short)?.detail)
      .toMatch(/^No area: it bends too sharply for its width/);
  },
);
