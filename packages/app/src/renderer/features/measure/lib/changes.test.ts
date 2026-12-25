import { geodesicInverse, polygonArea, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { FIGURE_STYLE, type Extent, type Measurement } from '../model/measurement.ts';
import type { MeasureKind } from '../model/kinds.ts';
import { firstLookOf } from '../model/look.ts';
import {
  carried,
  connected,
  conversionsOf,
  converted,
  factorWithin,
  leastApartOf,
  middleOf,
  partedAt,
  placesAlong,
  reversed,
  simpler,
  sizedBy,
  turnedBy,
} from './changes.ts';
import { coursePaths } from './course.ts';
import { edgesOf } from './figures.ts';

const at = (lonDeg: number, latDeg = 41): Geodetic => ({ latDeg, lonDeg });
const LINE = [at(26), at(26.01), at(26.01, 41.01), at(26.03, 41.01)];

const drawing = (
  kind: MeasureKind,
  points: readonly Geodetic[],
  extent: Extent | null = null,
): Measurement => ({
  id: 1,
  kind,
  label: 'name',
  labelStyle: FIGURE_STYLE,
  paint: 'red',
  look: firstLookOf(kind),
  hasFigures: false,
  extent,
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

const metres = (a: Geodetic | undefined, b: Geodetic | undefined): number => {
  if (a === undefined || b === undefined) return Number.NaN;
  const line = geodesicInverse(a, b);
  return line.ok ? line.value.distanceM : Number.NaN;
};
const legs = (places: readonly Geodetic[]): number[] =>
  places.slice(1).map((b, i) => metres(places[i], b));
const areaM2 = (measurement: Measurement): number => {
  const area = polygonArea(edgesOf(measurement)[0]?.slice(0, -1) ?? []);
  return area.ok ? area.value.areaM2 : Number.NaN;
};

test(
  'moved, turned and resized, a drawing keeps its form on the ground',
  { tags: ['hot:geo'] },
  () => {
    const line = drawing('line', LINE);
    const before = legs(LINE);
    const centre = middleOf([line]) ?? at(26);
    // Two degrees north a degree of longitude is 3 % shorter, but no leg is.
    const north = carried(line, at(26), at(26, 43));
    for (const [i, m] of legs(north.points).entries())
      expect(m / (before[i] ?? 0)).toBeCloseTo(1, 2);
    const turned = turnedBy(line, centre, 90);
    for (const [i, m] of legs(turned.points).entries())
      expect(m / (before[i] ?? 0)).toBeCloseTo(1, 3);
    const [first, second] = turned.points;
    // What ran east now runs south.
    expect(first?.lonDeg).toBeCloseTo(second?.lonDeg ?? 0, 4);
    expect((second?.latDeg ?? 0) < (first?.latDeg ?? 0)).toBe(true);
    const box: Extent = { kind: 'box', lengthM: 400, widthM: 100, turnDeg: 350 };
    const figure = drawing('rectangle', [at(26)], box);
    expect(turnedBy(figure, at(26), 20).extent).toMatchObject({ turnDeg: 10 });
    expect(areaM2(sizedBy(figure, at(26), 3)) / 360_000).toBeCloseTo(1, 4);
    // However often it is resized, no size leaves what can be typed.
    expect(factorWithin([figure], at(26), 100) * 400).toBeCloseTo(40_000, 6);
    expect(factorWithin([figure], at(26), 10_000) * 400).toBeCloseTo(1_000_000, 6);
    expect(factorWithin([figure], at(26), 0.001) * 100).toBeCloseTo(1, 6);
    // A line has its limit in how far it reaches, and what is too small already is not made larger.
    expect(factorWithin([line], centre, 1e-9)).toBeGreaterThan(1e-5);
    const small = drawing('rectangle', [at(26)], { ...box, lengthM: 0.6, widthM: 0.5 });
    expect(factorWithin([small], at(26), 0.5)).toBe(1);
  },
);

test('a line parted at a point and joined again is the same line', { tags: ['hot:geo'] }, () => {
  const [a = at(0), b = at(0), c = at(0)] = LINE;
  const line = { ...drawing('line', LINE), bends: [{ a: b, b: c, via: at(26.012, 41.005) }] };
  const parts = partedAt(line, b);
  if (parts === null) throw new Error('its second point is an inner one');
  expect(parts.map(({ points, bends }) => [points.length, bends.length])).toEqual([
    [2, 0],
    [3, 1],
  ]);
  expect(partedAt(line, a)).toBeNull();
  // Whichever way round the second part runs, it is joined where it was parted.
  expect(connected(parts[0], reversed(parts[1]))).toEqual(line);
  expect(coursePaths(reversed(line))[0]?.toReversed()).toHaveLength(
    coursePaths(line)[0]?.length ?? 0,
  );
});

test('converted, a drawing covers the same ground', { tags: ['hot:geo'] }, () => {
  const sector = drawing('sector', [at(26)], {
    kind: 'sector',
    fromDeg: 10,
    toDeg: 80,
    nearM: 200,
    farM: 900,
  });
  expect(conversionsOf(sector)).toEqual(['closed']);
  const area = converted(sector, 'closed');
  expect([area.extent, area.paint, area.kind]).toEqual([null, 'red', 'closed']);
  expect(areaM2(area)).toBeCloseTo(areaM2(sector), 0);
  const edge = converted(area, 'line');
  expect(edge.points[0]).toEqual(edge.points.at(-1));
  expect(converted(drawing('line', LINE), 'corridor').extent).toMatchObject({ kind: 'strip' });
});

test(
  'markers stand at equal distances, and points that show nothing go first',
  { tags: ['hot:geo'] },
  () => {
    const marks = placesAlong(drawing('line', [at(26), at(26.05)]), 1_000);
    expect(marks).toHaveLength(4);
    // On a long line they stand no closer than leaves 200 of them.
    const far = drawing('line', [at(26), at(26.5)]);
    expect(placesAlong(far, leastApartOf(far)).length).toBeGreaterThan(195);
    for (const m of legs([at(26), ...marks])) expect(Math.abs(m - 1_000)).toBeLessThan(5);
    // One point lies 1 m off the line, one 1 km.
    const line = drawing('line', [at(26), at(26.01, 41.000_01), at(26.02, 41.01), at(26.03)]);
    const once = simpler(line, 0.5);
    expect(once.points.length).toBeLessThan(4);
    expect(once.points).toContainEqual(at(26.02, 41.01));
  },
);
