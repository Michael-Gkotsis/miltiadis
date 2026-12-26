import { expect, test } from 'vitest';
import { max, round } from '../det-math/exact.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { checkPoints, suggestCrossing } from './check-points.ts';
import { geodeticFromGrid, gridFromGeodetic, sheetGrid } from '../geo/crs.ts';
import { utmZone } from '../geo/utm.ts';
import { placeSheet, type PlacedByPoints } from './placed-sheet.ts';
import { readQgisPoints, writeQgisPoints } from './qgis-points.ts';
import {
  distanceBetween,
  fitSheet,
  LEAST_POINTS,
  type ControlPoint,
  type Place,
  type SheetFit,
  type SheetModel,
} from './fit.ts';

const pointsOf = (rows: readonly (readonly [number, number, number, number])[]): ControlPoint[] =>
  rows.map(([x, y, e, n], i) => ({ id: i + 1, sheet: [x, y], grid: [e, n] }));

const placed = (model: SheetModel, points: readonly ControlPoint[]): SheetFit => {
  const fit = fitSheet(model, points);
  if (!fit.ok) throw new Error(fit.error);
  return fit.value;
};

/** A sheet of 5,000 by 7,000 pixels at 4 m a pixel; the fourth corner is 3 m east and 2 m south of its place. */
const FIVE = pointsOf([
  [0, 0, 730_000, 4_220_000],
  [5_000, 0, 750_000, 4_220_400],
  [0, 7_000, 730_560, 4_192_000],
  [5_000, 7_000, 750_563, 4_192_398],
  [2_500, 3_500, 740_280, 4_206_200],
]);

const near = (actual: Place, expected: Place, within: number): void => {
  expect(distanceBetween(actual, expected)).toBeLessThan(within);
};

// Expected values: NumPy least squares (M1 plan 4.13).
test(
  'a sheet lies where least squares put it, the same to the last bit in any order of its points',
  { tags: ['hot:geo'] },
  () => {
    const fit = placed('affine', FIVE.slice(0, 4));
    near(fit.toGrid([0, 0]), [729_999.25, 4_220_000.5], 1e-6);
    near(
      fit.toGrid([1_000, 1_000]),
      [729_999.25 + 4_000.3 + 80.2142857, 4_220_000.5 + 79.8 - 4_000.1428571],
      1e-6,
    );
    near(fit.toSheet([740_000, 4_200_000]), [2_398.781, 5_047.8], 1e-3);
    const five = placed('affine', FIVE);
    near(five.toGrid([5_000, 7_000]), [750_562.1, 4_192_398.6], 1e-6);
    const turned = placed('affine', [...FIVE].reverse());
    for (const { sheet } of FIVE) expect(turned.toGrid(sheet)).toEqual(five.toGrid(sheet));
    const two = placed('similarity', [
      { id: 1, sheet: [0, 0], grid: [730_000, 4_220_000] },
      { id: 2, sheet: [5_000, 7_000], grid: [750_560, 4_192_400] },
    ]);
    near(two.toGrid([1_000, 0]), [734_000, 4_220_080], 1e-6);
  },
);

test(
  'every kind of sheet comes back to its own places, there and back, from few points and from many',
  { tags: ['hot:geo'] },
  () => {
    const random = seededInts(15);
    const unit = (): number => random.below(1_000_001) / 500_000 - 1;
    for (let turn = 0; turn < 100; turn += 1) {
      const [a, b, s, t, u, v] = [unit(), unit(), unit(), unit(), unit(), unit()];
      const metres = 2 + unit();
      const flat = ([x, y]: Place): Place => [
        700_000 + metres * (x * (1 + a / 50) + (y * b) / 2),
        4_200_000 + metres * ((x * b) / 2 - y),
      ];
      const truths: Record<SheetModel, (place: Place) => Place> = {
        similarity: ([x, y]) => [700_000 + metres * (x + b * y), 4_200_000 + metres * (b * x - y)],
        affine: flat,
        projective: ([x, y]) => {
          const depth = 1 + (s * x + t * y) / 60_000;
          const [e, n] = flat([x, y]);
          return [700_000 + (e - 700_000) / depth, 4_200_000 + (n - 4_200_000) / depth];
        },
        // Paper bent by up to 5 pixels over a sheet of 5,000.
        poly2: ([x, y]) => {
          const [e, n] = flat([x, y]);
          return [e + (s * x * x + t * x * y) / 5e6, n + (u * y * y + v * x * y) / 5e6];
        },
      };
      for (const model of ['similarity', 'affine', 'projective', 'poly2'] as const) {
        const truth = truths[model];
        // The corners and the middle of the sides keep random points from lying in one line.
        const frame: Place[] = [
          [0, 0],
          [5_000, 5_000],
          [5_000, 0],
          [0, 5_000],
          [2_500, 200],
          [300, 2_400],
        ];
        const sheets = frame.slice(0, LEAST_POINTS[model]);
        if (turn % 2 === 1)
          for (let i = 0; i < 20; i += 1) sheets.push([random.below(5_000), random.below(5_000)]);
        const fit = placed(
          model,
          sheets.map((sheet, i) => ({ id: i + 1, sheet, grid: truth(sheet) })),
        );
        const place: Place = [random.below(5_000), random.below(5_000)];
        near(fit.toGrid(place), truth(place), 1e-5);
        // The way back of bent paper is a fit of its own: half a pixel is what it may cost.
        near(fit.toSheet(truth(place)), place, model === 'poly2' ? 0.5 : 1e-5);
      }
    }
  },
);

test(
  'points that do not settle a sheet are refused, and so is a sheet that would lie face down',
  { tags: ['hot:geo'] },
  () => {
    const line = pointsOf([
      [0, 0, 730_000, 4_220_000],
      [1_000, 1_000, 734_000, 4_216_000],
      [2_000, 2_001, 738_000, 4_212_000],
      [3_000, 3_000, 742_000, 4_208_000],
    ]);
    const twice = FIVE.map((point) => ({ ...point, sheet: [7, 7] as const }));
    const swapped = FIVE.map(({ id, sheet, grid: [e, n] }) => ({
      id,
      sheet,
      grid: [n, e] as const,
    }));
    const errors = [
      fitSheet('affine', FIVE.slice(0, 2)),
      fitSheet('affine', line),
      fitSheet('projective', line),
      fitSheet('similarity', twice),
      fitSheet('affine', swapped),
    ].map((fit) => (fit.ok ? null : fit.error));
    expect(errors).toEqual([
      'too-few-points',
      'points-in-line',
      'points-in-line',
      'points-in-line',
      'mirrored',
    ]);
  },
);

test(
  'a mistyped point is named with the place that the others give it, and a careless press blames nobody',
  { tags: ['hot:geo'] },
  () => {
    const check = (points: readonly ControlPoint[]): ReturnType<typeof checkPoints> =>
      checkPoints(placed('affine', points), points);
    // 3.6 m, less than a pixel: nobody is blamed, and the error is spread over all (the plan's values).
    const small = check(FIVE);
    expect(small.odd).toBeNull();
    expect(small.offM.map((off) => round(off * 1000))).toEqual([1082, 721, 721, 1082, 721]);
    for (const wrong of FIVE) {
      const typed = FIVE.map((point) =>
        point === wrong ? { ...point, grid: [point.grid[0], point.grid[1] + 100] as const } : point,
      );
      const found = check(typed);
      expect(found.odd?.id).toBe(wrong.id);
      near(found.odd?.expected ?? [0, 0], wrong.grid, 15);
      // The sheet lies by the others, and not between them and the wrong one.
      near(found.fit.toGrid(wrong.sheet), wrong.grid, 15);
      const others = found.offM.filter((_, i) => typed[i]?.id !== wrong.id);
      expect(others.reduce((a, b) => max(a, b), 0)).toBeLessThan(2);
    }
    // A sheet stretched by 2 % is not even, so the corner across may be the wrong one just as well.
    const stretched = FIVE.map(({ id, sheet, grid: [e, n] }) => ({
      id,
      sheet,
      grid: [e + (e - 730_000) / 50, id === 1 ? n + 100 : n] as const,
    }));
    expect(check(stretched).odd).toBeNull();
    // With one point more than needed, the error could be anywhere.
    expect(
      check(FIVE.slice(0, 4).map((p, i) => (i === 3 ? { ...p, grid: [750_560, 4_192_900] } : p)))
        .odd,
    ).toBeNull();
  },
);

test(
  'after two crossings of the printed grid a press near a third suggests it, and a press between lines does not',
  { tags: ['hot:geo'] },
  () => {
    const two = pointsOf([
      [100, 100, 758_000, 4_270_000],
      [1_100, 100, 762_000, 4_270_000],
    ]);
    const fit = placed('similarity', two);
    expect(suggestCrossing(fit, two, [355, 844])).toEqual([759_000, 4_267_000]);
    expect(suggestCrossing(fit, two, [470, 844])).toBeNull();
    const bridges = pointsOf([
      [100, 100, 758_013, 4_270_112],
      [1_100, 100, 762_013, 4_270_112],
    ]);
    expect(suggestCrossing(placed('similarity', bridges), bridges, [355, 844])).toBeNull();
  },
);

test(
  'the saved points of a sheet give its place back, in metres, in degrees and by way of QGIS',
  { tags: ['hot:geo'] },
  () => {
    const utm = sheetGrid('wgs84-utm', utmZone(34));
    const out = new Float64Array(2);
    const saved = (inDegrees: boolean): PlacedByPoints['points'] =>
      FIVE.map(({ id, sheet: [x, y], grid: [e, n] }) => {
        geodeticFromGrid(utm, e, n, out);
        const [lat = 0, lon = 0] = out;
        return {
          id,
          at: { xMilli: x * 1000, yMilli: y * 1000 },
          east: inDegrees ? round(lon * 1e8) : e * 1000,
          north: inDegrees ? round(lat * 1e8) : n * 1000,
          isUsed: id !== 4,
        };
      });
    const inMetres = placeSheet({
      grid: 'wgs84-utm',
      utmZone: 34,
      paper: 'flat',
      points: saved(false),
    });
    const inDegrees = placeSheet({
      grid: 'wgs84-geo',
      utmZone: null,
      paper: 'flat',
      points: saved(true),
    });
    if (!inMetres.ok || !inDegrees.ok) throw new Error('no place');
    expect(inMetres.value.points.map(({ id }) => id)).toEqual([1, 2, 3, 5]);
    expect(inMetres.value.fit.model).toBe('affine');
    const place: Place = [1234.5, 6789];
    near(inDegrees.value.fit.toGrid(place), inMetres.value.fit.toGrid(place), 0.002);

    // Printed degrees on both sides of the equator, one minute apart, are one sheet.
    const across = [0, 1, 2, 3].map((i) => ({
      id: i + 1,
      at: { xMilli: (i % 2) * 1_000_000, yMilli: i < 2 ? 0 : 1_000_000 },
      east: 2_100_000_000 + (i % 2) * 1_666_667,
      north: i < 2 ? 833_333 : -833_334,
      isUsed: true,
    }));
    const equator = placeSheet({ grid: 'wgs84-geo', utmZone: null, paper: 'flat', points: across });
    expect(equator.ok && equator.value.check.offM.every((off) => off < 0.1)).toBe(true);

    const ed50 = placeSheet({ grid: 'ed50-utm', utmZone: 34, paper: 'flat', points: saved(false) });
    if (!ed50.ok) throw new Error('no place');
    expect(ed50.value.grid.id).toBe('ed50-utm');
    // Its numbers mean another place on the ground, some 200 m away.
    geodeticFromGrid(ed50.value.grid, 740_000, 4_200_000, out);
    gridFromGeodetic(utm, out[0] ?? 0, out[1] ?? 0, out);
    expect(distanceBetween([out[0] ?? 0, out[1] ?? 0], [740_000, 4_200_000])).toBeGreaterThan(150);

    const points = FIVE.map(({ id, sheet, grid }) => ({ sheet, grid, isUsed: id !== 4 }));
    const file = { points, epsg: 32_634, size: [5_000, 7_000] as const };
    expect(readQgisPoints(writeQgisPoints(file))).toEqual(file);
    const older = '#CRS: x\r\nmapX,mapY,pixelX,pixelY,enable\r\n730000.5,4.2e6,10.25,-20,1\r\n';
    const point = { sheet: [10.25, 20], grid: [730_000.5, 4_200_000], isUsed: true };
    expect(readQgisPoints(older)).toEqual({ points: [point], epsg: null, size: null });
    // The system of WKT is the last that it names; the ones before are of its parts.
    const wkt = 'PROJCRS["x",BASEGEOGCRS["y",ID["EPSG",4230]],ID["EPSG",23034]]';
    expect(readQgisPoints(older.replace(': x', `: ${wkt}`))?.epsg).toBe(23_034);
    // Rows that do not agree on the size of the sheet say nothing of it.
    const sizes = (last: string) =>
      readQgisPoints(
        `mapX,mapY,sourceX,sourceY,sheetWidth,sheetHeight\n1,2,3,-4,90,80\n1,2,3,-4,${last}`,
      )?.size;
    expect([sizes('90,80'), sizes('45,40'), sizes(',')]).toEqual([[90, 80], null, null]);
    for (const wrong of ['', 'a,b\n1,2', 'mapX,mapY,sourceX,sourceY\n1,2,=1,3']) {
      expect(readQgisPoints(wrong)).toBeNull();
    }
  },
);
