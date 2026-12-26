import { expect, test } from 'vitest';
import { gradeLengthsOf, gradesOf, partFiguresOf } from './grade.ts';
import { groundAt, groundRunsOf } from './ground-runs.ts';
import { sectionCsv } from './section-csv.ts';
import { layoutOf } from './section-layout.ts';
import { sightAngleOf, topMmAt, type Section } from './section.ts';

/** 1000 m on cells of 10 m: level for 500 m, then up by 20 m in 100. */
const RISING: Section = {
  lengthMm: 1_000_000,
  cellMm: 10_000,
  groundMm: Array.from({ length: 101 }, (_, i) => 100_000 + Math.max(0, i - 50) * 2000),
  lineMm: null,
};

test(
  'the grade along a line falls into the classes of the slope layer, with their lengths',
  { tags: ['hot:view'] },
  () => {
    const grades = gradesOf(RISING);
    expect(grades[10]).toBe(0);
    // 20 in 100 is 11.3 degrees.
    expect(grades[80]).toBeCloseTo(11.31, 2);
    const { flat, gentle, steep, verySteep } = gradeLengthsOf(RISING, grades);
    expect([steep, verySteep]).toEqual([0, 0]);
    expect(flat + gentle).toBeCloseTo(1_000_000, 3);
    expect(Math.abs(flat - 500_000)).toBeLessThanOrEqual(10_000);

    // Over a height that is not known there is no grade, and none is made up from its other side.
    const groundMm = RISING.groundMm.map((mm, i) => (i === 80 ? null : mm));
    const holed = gradesOf({ ...RISING, groundMm });
    expect([holed[79], holed[80]]).toEqual([null, null]);
    expect(holed[78]).toBeCloseTo(11.31, 2);
    expect(holed[81]).toBeCloseTo(11.31, 2);
  },
);

test(
  'a chosen part tells its length, its rise and its average slope',
  { tags: ['hot:view'] },
  () => {
    expect(partFiguresOf(RISING, 100, 50)).toEqual({
      lengthMm: 500_000,
      riseMm: 100_000,
      percent: 20,
      degrees: expect.closeTo(11.31, 2) as number,
    });
    const groundMm = RISING.groundMm.map((mm, i) => (i === 50 ? null : mm));
    expect(partFiguresOf({ ...RISING, groundMm }, 50, 100).riseMm).toBeNull();
  },
);

test(
  'true scale draws heights and lengths alike, also where the ground is too steep to fill the width',
  { tags: ['hot:view'] },
  () => {
    const size = { width: 800, height: 184 };
    const usual = layoutOf(RISING, size, false);
    const alike = layoutOf(RISING, size, true);
    expect(usual?.stretch).toBeGreaterThan(1);
    expect(alike?.stretch).toBe(1);
    // A hundred metres across are as long as a hundred up.
    const across = (alike?.x(0.1) ?? 0) - (alike?.x(0) ?? 0);
    expect((alike?.y(100_000) ?? 0) - (alike?.y(200_000) ?? 0)).toBeCloseTo(across, 6);
    expect(usual?.partAt(usual.x(0.25))).toBeCloseTo(0.25, 9);

    const cliff = { ...RISING, groundMm: RISING.groundMm.map((mm) => (mm ?? 0) * 20) };
    const narrow = layoutOf(cliff, size, true);
    expect(narrow?.y(narrow.highMm)).toBeGreaterThanOrEqual(28);
    expect(narrow?.width).toBeLessThan(usual?.width ?? 0);
  },
);

test(
  'the kinds of ground along a line are joined to pieces, and the table file holds every station',
  { tags: ['hot:view'] },
  () => {
    const runs = groundRunsOf(['wood', 'wood', null, 'field']);
    expect(runs).toEqual([
      { from: 0, to: 0.5, kind: 'wood' },
      { from: 0.5, to: 0.75, kind: null },
      { from: 0.75, to: 1, kind: 'field' },
    ]);
    expect([groundAt(runs, 0.5), groundAt(runs, 1), groundAt([], 0)]).toEqual([
      'wood',
      'field',
      undefined,
    ]);

    const section = {
      lengthMm: 20_000,
      cellMm: 10_000,
      groundMm: [1000, null, 3000],
      objects: [null, null, { kind: 'trees', heightMm: 8000 }],
      lineMm: null,
    } as const;
    const bytes = sectionCsv(
      { section, placeAt: (part) => ({ latDeg: 38 + part, lonDeg: 24 }) },
      { grades: [null, null], runs },
      'wgs84-mgrs',
      {
        distance: 'Distance',
        ground: 'Height',
        object: 'Building or trees',
        line: 'Line',
        slope: 'Slope',
        kind: 'Ground, kind',
        latitude: 'Latitude',
        longitude: 'Longitude',
        reference: 'Reference',
        kindOf: (kind) => kind,
      },
    );
    const rows = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).split('\r\n');
    expect(rows[0]).toBe(
      '\u{feff}Distance (m),Height (m),Building or trees (m),Slope (°),"Ground, kind",Latitude (WGS 84),Longitude (WGS 84),Reference',
    );
    expect(rows[2]).toMatch(/^10\.0,,,,wood,38\.500000,24\.000000,35S KC/);
    expect(rows[3]).toMatch(/^20\.0,3\.0,8\.0,/);
    expect(topMmAt(section, 2)).toBe(11_000);
    expect(rows).toHaveLength(5);
  },
);

test('the angle to the target is that of the line from the eye', { tags: ['hot:view'] }, () => {
  expect(sightAngleOf({ ...RISING, lineMm: [0, 50_000, 100_000] })).toBeCloseTo(5.71, 2);
  expect(sightAngleOf({ ...RISING, lineMm: [100_000, 0] })).toBeCloseTo(-5.71, 2);
  // 10 km away the round earth lowers a target by 6.7 m.
  const level = { ...RISING, lengthMm: 10_000_000, lineMm: [0, 0], dropMm: 6719 };
  expect(sightAngleOf(level)).toBeCloseTo(-0.0385, 4);
  expect(sightAngleOf(RISING)).toBeNull();
});
