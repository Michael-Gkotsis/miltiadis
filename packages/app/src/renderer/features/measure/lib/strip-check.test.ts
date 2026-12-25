import { polygonArea, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { isEdgeOfStrip } from './strip-check.ts';
import { stripEdge } from './strip.ts';

/** A place so many metres east and north of a corner of the map. */
const at = (eastM: number, northM: number): Geodetic => ({
  latDeg: 41 + northM / 111_053.9,
  lonDeg: 26 + eastM / 84_135.2,
});
const strip = (widthM: number, headM: number | null = null) =>
  ({ kind: 'strip', widthM, headM }) as const;

test(
  'the edge of a strip is right only where it goes round just the ground of the strip',
  { tags: ['hot:geo'] },
  () => {
    const winding = Array.from({ length: 300 }, (_, i) => at(i * 20, 300 * Math.sin(i / 25)));
    const ring = [at(0, 0), at(1_000, 0), at(1_000, 1_000), at(0, 1_000)];
    const rows = [
      ['one leg', [at(0, 0), at(500, 0)], strip(200), true],
      ['a bend', [at(0, 0), at(1_000, 0), at(1_400, 300)], strip(200), true],
      ['many slight bends', winding, strip(100), true],
      ['an arrow', [at(0, 0), at(600, 0), at(1_100, 300)], strip(100, 200), true],
      ['open, its ends apart', [...ring, at(0, 120)], strip(100), true],
      // GEOS finds 11 % and 8 % more ground than these two edges go round.
      ['hardly longer than half its width', [at(0, 0), at(68, 74), at(97, 74)], strip(200), false],
      ['a sharp bend in a short one', [at(0, 0), at(27, 36), at(120, 41)], strip(200), false],
      ['closed round open ground', [...ring, at(0, 0)], strip(100), false],
    ] as const;
    for (const [name, course, of, isRight] of rows) {
      const edge = stripEdge(course, of);
      expect.soft(isEdgeOfStrip(edge, course, of), name).toBe(isRight);
    }
    // An edge that is right for one width is wrong for another.
    const line = [at(0, 0), at(1_000, 0)];
    expect.soft(isEdgeOfStrip(stripEdge(line, strip(200)), line, strip(210))).toBe(false);
  },
);

test(
  'round sharp bends the area shown is that of GEOS, and none is shown where the edge is wrong',
  { tags: ['hot:geo'] },
  () => {
    // Corners in metres, 200 m wide. The areas are those of GEOS for the boxes and fans together, in square metres.
    const rows = [
      {
        corners: [
          [0, 0],
          [500, 0],
        ],
        m2: 100_000,
      },
      {
        corners: [
          [0, 0],
          [1_000, 0],
          [1_400, 300],
        ],
        m2: 299_884,
      },
      {
        corners: [
          [0, 0],
          [600, 0],
          [700, 500],
          [100, 700],
        ],
        m2: 345_544,
      },
      {
        corners: [
          [0, 0],
          [400, 0],
          [100, 300],
          [700, 500],
        ],
        m2: 272_972,
      },
      {
        corners: [
          [0, 0],
          [300, 0],
          [300, 260],
          [0, 260],
        ],
        m2: 167_707,
      },
      // Turned back on itself, its end lies in its own first leg: 157,812 m² that its edge does not go round.
      {
        corners: [
          [0, 0],
          [500, 0],
          [30, 170],
        ],
        m2: null,
      },
    ];
    for (const { corners, m2 } of rows) {
      const course = corners.map(([x = 0, y = 0]) => at(x, y));
      const edge = stripEdge(course, strip(200));
      const name = JSON.stringify(corners);
      expect.soft(isEdgeOfStrip(edge, course, strip(200)), name).toBe(m2 !== null);
      const area = polygonArea(edge.slice(0, -1));
      if (!area.ok) throw new Error(area.error.code);
      if (m2 !== null) expect.soft(Math.abs(area.value.areaM2 / m2 - 1), name).toBeLessThan(0.001);
    }
  },
);
