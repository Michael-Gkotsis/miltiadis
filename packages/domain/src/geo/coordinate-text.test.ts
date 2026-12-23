import { expect, test } from 'vitest';
import { parseCoordinateText, parseReferenceText, type CoordError } from './coordinate-text.ts';
import { REFERENCE_SYSTEMS, sheetGrid, type ReferenceSystemId } from './crs.ts';
import { utmZone } from './utm.ts';

const WGS = REFERENCE_SYSTEMS['wgs84-mgrs'].grid;
const ED50 = REFERENCE_SYSTEMS['ed50-mgrs'].grid;
const TM87 = REFERENCE_SYSTEMS['ggrs87-tm87'].grid;
const DEGREES = sheetGrid('wgs84-geo');
const ED50_34 = sheetGrid('ed50-utm', utmZone(34));
const PACK_34 = sheetGrid('pack-frame', utmZone(34));

test(
  'typed MGRS, metres and degrees give the position and the grid coordinates they name, in Latin and Greek and with commas or points',
  { tags: ['hot:geo'] },
  () => {
    // Athens and a point east of 24 degrees; the metres by PROJ 9.8.1 (M1 plan 4.13).
    const athens = [37.9715, 23.7267] as const;
    const inSeconds = [37.9715, 23 + 2616.1 / 3600] as const;
    const evia = [38.4, 24.05] as const;
    const rows: readonly (readonly [
      string,
      typeof WGS,
      readonly [number, number],
      readonly [number, number],
      number,
    ])[] = [
      ['34S GH 39511 06160', WGS, athens, [739_511.5, 4_206_160.5], 0.5],
      ['34sgh3951006160', WGS, athens, [739_510.5, 4_206_160.5], 0.5],
      ['ED50: 34S GH 3957 0634', ED50_34, athens, [739_575, 4_206_345], 5],
      ['34S GH 39511 06160', DEGREES, athens, [23.7267, 37.9715], 0.5],
      ['35SKC4238454318', PACK_34, evia, [766_350, 4_254_603], 0.5],
      ['34S 739512 4206161', WGS, athens, [739_512, 4_206_161], 0.5],
      ['34N 739512E 4206161N', WGS, athens, [739_512, 4_206_161], 0.5],
      ['34 E 739574 N 4206343', ED50, athens, [739_574, 4_206_343], 0.5],
      ['739574 4206343', ED50_34, athens, [739_574, 4_206_343], 0.5],
      ['E 475846 N 4202400', TM87, athens, [475_846, 4_202_400], 0.5],
      ['475846,4202400', TM87, athens, [475_846, 4_202_400], 0.5],
      ['475846,0 4202400,2 (ΕΓΣΑ87)', TM87, athens, [475_846, 4_202_400.2], 0.05],
      ['Β 4202400 μ, Α 475846 μ', TM87, athens, [475_846, 4_202_400], 0.5],
      ['37.9715, 23.7267', DEGREES, athens, [23.7267, 37.9715], 5.6],
      ['37,9715 23,7267', DEGREES, athens, [23.7267, 37.9715], 5.6],
      ['37,9715, 23,7267', WGS, athens, [739_511.762, 4_206_160.915], 5.6],
      ['E 23.7267 N 37.9715', DEGREES, athens, [23.7267, 37.9715], 5.6],
      ['37°58′17.4″Β 23°43′36.1″Α', DEGREES, inSeconds, [23 + 2616.1 / 3600, 37.9715], 1.6],
      ['37 58 17,4 23 43 36,1', DEGREES, inSeconds, [23 + 2616.1 / 3600, 37.9715], 1.6],
      ["N37°58.29' E23°43.602'", DEGREES, athens, [23.7267, 37.9715], 9.3],
      ['37,9715Ν 23,7267Ε', DEGREES, athens, [23.7267, 37.9715], 5.6], // Greek letters typed for N and E
      ['37.9715Ν 23.7267Α', DEGREES, [-37.9715, 23.7267], [23.7267, -37.9715], 5.6], // Νότος, south
      ['56H 314214 6291491', WGS, [-33.5, 151], [314_214, 6_291_491], 0.5],
      ['-33.5 151', DEGREES, [-33.5, 151], [151, -33.5], 55_660],
    ];
    for (const [text, grid, [latDeg, lonDeg], [x, y], uncertaintyM] of rows) {
      const name = `${text} in ${grid.id}`;
      const read = parseCoordinateText(text, grid);
      if (!read.ok) {
        expect.soft(read.error.code, name).toBe('a position');
        continue;
      }
      const { position, grid: at } = read.value;
      // Whole metres and cells lie up to 5 m from the point, 0.00006 degrees; degrees are exact. In the
      // zone of the pack the corner of a cell of its neighbour is no round number.
      const isExact = grid.id === 'wgs84-geo' && !text.startsWith('34');
      const digits = isExact ? 7 : 4;
      const gridDigits = grid.id === 'pack-frame' ? -1 : isExact ? 7 : 3;
      expect.soft(position.latDeg, name).toBeCloseTo(latDeg, digits);
      expect.soft(position.lonDeg, name).toBeCloseTo(lonDeg, digits);
      expect.soft(at[0], name).toBeCloseTo(x, gridDigits);
      expect.soft(at[1], name).toBeCloseTo(y, gridDigits);
      expect.soft(read.value.uncertaintyM / uncertaintyM, name).toBeCloseTo(1, 1);
    }
  },
);

test(
  'a text of another system, with two meanings or with a lost digit is refused and never gives a place some hundred metres off',
  { tags: ['hot:geo'] },
  () => {
    const rows: readonly (readonly [CoordError['code'], typeof WGS, readonly string[]])[] = [
      [
        'coord.grid-mismatch',
        ED50_34,
        [
          '35S 242431 4254498',
          '35SKC4243054497',
          'WGS84 34SGH3951106160',
          '34SGH3951106160 (WGS 84)',
        ],
      ],
      [
        'coord.grid-mismatch',
        TM87,
        ['34SGH3951106160', '34S 739574 4206343', 'ED50 475846 4202400'],
      ],
      ['coord.zone', ED50, ['739574 4206343', '61S 739574 4206343', '34T 739574 4206343']],
      ['coord.zone', WGS, ['34I 739574 4206343', '0 739574 4206343']],
      [
        'coord.range',
        TM87,
        ['4202400 475846', 'E 475846 N 420240', '475,846 4202400', '91 23', '30.05, 31.25'],
      ],
      ['mgrs.digits', WGS, ['34S GH 3951 06160']],
      ['mgrs.letters', WGS, ['34S IH 39511 06160']],
      ['mgrs.polar', WGS, ['ZAH 12345 12345']],
      [
        'coord.syntax',
        DEGREES,
        [
          '',
          'Athens',
          '37.9715',
          '37.9715Ν', // one Greek letter: north or south?
          '37.9715N 23.7267Α', // a Latin and a Greek one
          '37N 23N',
          '37.5 23 43',
          '37°58.2\'17" 23°43\'36"',
          "37°61' 23°43'",
          '-37N 23E',
          '1 2 3 4 5 6 7 8',
          '4.202.400 475.846',
          '37,9715,23,7267',
          '9'.repeat(81),
        ],
      ],
      ['coord.syntax', TM87, ['S 475846 W 4202400', 'E 475846 4202400', '1 2 475846 4202400']],
    ];
    for (const [code, grid, texts] of rows) {
      for (const text of texts) {
        const read = parseCoordinateText(text, grid);
        expect.soft(read.ok ? read.value : read.error.code, `${text} in ${grid.id}`).toBe(code);
      }
    }
  },
);

test(
  'typed under the setting, degrees are on WGS 84 whatever system is chosen and name no other datum, ' +
    'and every other form is that of the chosen system',
  { tags: ['hot:geo'] },
  () => {
    const ids: readonly ReferenceSystemId[] = ['wgs84-mgrs', 'ed50-mgrs', 'ggrs87-tm87'];
    // Athens; and Cairo, where ED50 and the Greek Grid are not used but degrees still name a place.
    const degrees = [
      ['37.9715, 23.7267', 37.9715, 23.7267],
      ['37°58′17.4″Β 23°43′36.1″Α (WGS 84)', 37.9715, 23 + 2616.1 / 3600],
      ['WGS84 30.05 31.25', 30.05, 31.25],
    ] as const;
    for (const id of ids) {
      for (const [text, latDeg, lonDeg] of degrees) {
        const read = parseReferenceText(text, id);
        const position = read.ok ? read.value.position : { latDeg: NaN, lonDeg: NaN };
        expect.soft(position.latDeg, `${text} in ${id}`).toBeCloseTo(latDeg, 7);
        expect.soft(position.lonDeg, `${text} in ${id}`).toBeCloseTo(lonDeg, 7);
      }
      for (const text of ['ED50 37.9715, 23.7267', '37.9715, 23.7267 (ΕΓΣΑ87)']) {
        const read = parseReferenceText(text, id);
        expect
          .soft(read.ok ? 'a position' : read.error.code, `${text} in ${id}`)
          .toBe('coord.degrees-datum');
      }
    }
    // A grid reference and metres are read as `parseCoordinateText` reads them in the chosen system.
    const rows = [
      ['34S GH 39573 06343', 'ed50-mgrs'],
      ['E 475846 N 4202400', 'ggrs87-tm87'],
      ['34S GH 39511 06160 (WGS 84)', 'ed50-mgrs'],
      ['ED50 475846 4202400', 'ggrs87-tm87'],
      ['475846 4202400', 'wgs84-mgrs'],
      ['somewhere', 'ed50-mgrs'],
      ['9'.repeat(81), 'wgs84-mgrs'],
    ] as const;
    for (const [text, id] of rows) {
      const inGrid = parseCoordinateText(text, REFERENCE_SYSTEMS[id].grid);
      const expected = inGrid.ok
        ? {
            ok: true,
            value: {
              position: inGrid.value.position,
              uncertaintyM: inGrid.value.uncertaintyM,
            },
          }
        : inGrid;
      expect.soft(parseReferenceText(text, id), `${text} in ${id}`).toMatchObject(expected);
    }
  },
);
