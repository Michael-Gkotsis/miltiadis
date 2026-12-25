import { expect, test } from 'vitest';
import {
  figureOf,
  plannedGroundMm,
  scaleForOneSheet,
  sheetFormat,
  sheetGridLines,
  sheetsFor,
  sheetsOf,
  type GridRectMm,
} from './sheet-layout.ts';

const KM = 1_000_000;
const CENTRE = [440 * KM, 4_560 * KM] as const;
const around = (widthKm: number, heightKm: number): GridRectMm => ({
  westMm: CENTRE[0] - (widthKm * KM) / 2,
  eastMm: CENTRE[0] + (widthKm * KM) / 2,
  southMm: CENTRE[1] - (heightKm * KM) / 2,
  northMm: CENTRE[1] + (heightKm * KM) / 2,
});

test('a millimetre of paper is the scale in millimetres of ground', { tags: ['hot:geo'] }, () => {
  const plan = { format: sheetFormat('a4', 'wide'), scale: 25_000, across: 1, down: 1 } as const;
  expect(plannedGroundMm(plan)).toEqual({ widthMm: 6.75 * KM, heightMm: 3.65 * KM });
  const [sheet] = sheetsOf(plan, ...CENTRE);
  expect(sheet?.ground).toEqual(around(6.75, 3.65));

  // Lines from 437 to 443 km, 40 mm apart, the one of the centre in the middle of 270 mm.
  const { eastings, northings } = sheetGridLines(around(6.75, 3.65), 25_000);
  expect(eastings.map(({ valueM }) => valueM / 1000)).toEqual([437, 438, 439, 440, 441, 442, 443]);
  expect(eastings.map(({ atUm }) => atUm / 1000)).toEqual([15, 55, 95, 135, 175, 215, 255]);
  expect(eastings.filter(({ isMajor }) => isMajor).map(({ valueM }) => valueM)).toEqual([440_000]);
  // Northings grow to the north, and paper is measured from its top.
  expect(northings.map(({ valueM, atUm }) => [valueM / 1000, atUm / 1000])).toEqual([
    [4559, 113],
    [4560, 73],
    [4561, 33],
  ]);
});

test('sheets to join share 20 mm and name their neighbours', { tags: ['hot:geo'] }, () => {
  const plan = { format: sheetFormat('a4', 'wide'), scale: 25_000, across: 2, down: 2 } as const;
  expect(plannedGroundMm(plan)).toEqual({ widthMm: 13 * KM, heightMm: 6.8 * KM });
  const sheets = sheetsOf(plan, ...CENTRE);
  const whole = around(13, 6.8);
  expect(sheets[0]).toMatchObject({ number: 1, north: null, west: null, east: 2, south: 3 });
  expect(sheets[3]).toMatchObject({ number: 4, north: 2, west: 3, east: null, south: null });
  expect(sheets[0]?.ground).toMatchObject({ westMm: whole.westMm, northMm: whole.northMm });
  expect(sheets[3]?.ground).toMatchObject({ eastMm: whole.eastMm, southMm: whole.southMm });
  const [first, second] = sheets;
  expect((first?.ground.eastMm ?? 0) - (second?.ground.westMm ?? 0)).toBe(0.5 * KM);
});

test(
  'an area gets the fewest sheets and the largest scale that hold it',
  { tags: ['hot:geo'] },
  () => {
    const format = sheetFormat('a4', 'wide');
    expect(sheetsFor(around(6.75, 3.65), format, 25_000)).toMatchObject({ across: 1, down: 1 });
    expect(sheetsFor(around(6.751, 3.65), format, 25_000)).toMatchObject({ across: 2, down: 1 });
    expect(sheetsFor(around(13, 6.801), format, 25_000)).toMatchObject({ across: 2, down: 3 });
    expect(sheetsFor(around(100, 3), format, 25_000), 'more than five in a row').toBeNull();
    expect(scaleForOneSheet(around(13, 6.8), format)).toBe(50_000);
    expect(scaleForOneSheet(around(0, 0), format), 'one place').toBe(5_000);
    expect(scaleForOneSheet(around(100, 100), format)).toBeNull();
  },
);

test('a line bears the digits that a reference uses', { tags: ['hot:geo'] }, () => {
  expect(figureOf(437_000, true)).toEqual({ small: '', main: '37', tenth: '' });
  expect(figureOf(440_000, true)).toEqual({ small: '4', main: '40', tenth: '' });
  expect(figureOf(4_560_000, true)).toEqual({ small: '45', main: '60', tenth: '' });
  expect(figureOf(4_600_000, true)).toEqual({ small: '46', main: '00', tenth: '' });
  expect(figureOf(475_000, false), 'Greek Grid').toEqual({ small: '', main: '475', tenth: '' });
  expect(figureOf(437_100, true), 'between two kilometres').toEqual({
    small: '',
    main: '37',
    tenth: '1',
  });
});
