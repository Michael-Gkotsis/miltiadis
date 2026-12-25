import { geodesicInverse, polygonArea, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { MEASURE_LOOK } from '../model/look.ts';
import { FIGURE_STYLE, type Extent, type Measurement } from '../model/measurement.ts';
import type { MeasureKind } from '../model/kinds.ts';
import { drawingFeatures } from './features.ts';
import { PALETTE } from './paints.ts';
import { edgesOf, gripsOf, madeOf, movedAt } from './figures.ts';
import { coursePaths } from './course.ts';
import { cutAt } from './marks.ts';
import { simplified } from './stroke.ts';

const M_PER_DEG = 111_320;
const CENTRE: Geodetic = { latDeg: 41, lonDeg: 26 };
/** A place so many metres east and north of the centre, within a metre or two at these distances. */
const at = (east: number, north: number): Geodetic => ({
  latDeg: 41 + north / 111_050,
  lonDeg: 26 + east / (M_PER_DEG * Math.cos((41 * Math.PI) / 180)),
});

const drawing = (
  kind: MeasureKind,
  points: readonly Geodetic[],
  extent: Extent | null = null,
): Measurement => ({
  id: 7,
  kind,
  label: 'name',
  labelStyle: FIGURE_STYLE,
  paint: 'blue',
  look: { ...MEASURE_LOOK, line: 'solid', hasPoints: false },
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
const areaM2 = (measurement: Measurement): number => {
  const area = polygonArea(edgesOf(measurement)[0]?.slice(0, -1) ?? []);
  return area.ok ? area.value.areaM2 : Number.NaN;
};
const made = (kind: MeasureKind, ...points: readonly Geodetic[]): Measurement => {
  const { points: places, extent } = madeOf(kind, points, 0);
  return drawing(kind, places, extent);
};

test(
  'a figure covers the ground that its typed size says, and a moved corner leaves the one across',
  { tags: ['hot:geo'] },
  () => {
    const turned = drawing('rectangle', [CENTRE], {
      kind: 'box',
      lengthM: 400,
      widthM: 300,
      turnDeg: 30,
    });
    expect.soft(areaM2(turned) / 120_000).toBeCloseTo(1, 4);
    // Pi times a half of each side; the edge has 96 corners and covers 0.07 % less.
    const ellipse = drawing('ellipse', [CENTRE], {
      kind: 'box',
      lengthM: 400,
      widthM: 300,
      turnDeg: 30,
    });
    expect.soft(areaM2(ellipse) / (Math.PI * 200 * 150)).toBeCloseTo(0.9993, 3);
    // Through north, with nothing nearer than 100 m: a quarter of the ring from 100 to 500 m.
    const sector = drawing('sector', [CENTRE], {
      kind: 'sector',
      fromDeg: 315,
      toDeg: 45,
      nearM: 100,
      farM: 500,
    });
    expect.soft(areaM2(sector) / ((Math.PI * (500 ** 2 - 100 ** 2)) / 4)).toBeCloseTo(1, 2);

    const box = made('rectangle', at(0, 0), at(300, 400));
    const [, , corner, , across] = gripsOf(box);
    if (corner === undefined || across === undefined) throw new Error('a rectangle has corners');
    const pulled = movedAt(box, corner, at(500, 600));
    expect
      .soft(
        gripsOf(pulled)
          .map((grip) => metres(grip, across))
          .some((m) => m < 0.05),
      )
      .toBe(true);
    expect.soft(pulled.extent).not.toEqual(box.extent);
    // Its middle takes the whole of it along.
    expect.soft(movedAt(box, box.points[0] ?? CENTRE, at(900, 0)).extent).toEqual(box.extent);
  },
);

test(
  'a corridor is as wide everywhere as it says, round sharp turns too, and has no loops',
  { tags: ['hot:geo'] },
  () => {
    const line = [at(0, 0), at(1_000, 0), at(200, 150), at(1_200, 300)];
    const corridor = drawing('corridor', line, { kind: 'strip', widthM: 100, headM: null });
    const [edge = []] = edgesOf(corridor);
    const nearest = (place: Geodetic): number =>
      Math.min(
        ...line.slice(1).flatMap((b, i) => {
          const a = line[i] ?? b;
          return Array.from({ length: 401 }, (_, k) =>
            metres(place, {
              latDeg: a.latDeg + ((b.latDeg - a.latDeg) * k) / 400,
              lonDeg: a.lonDeg + ((b.lonDeg - a.lonDeg) * k) / 400,
            }),
          );
        }),
      );
    for (const place of edge) expect(Math.abs(nearest(place) - 50)).toBeLessThan(1);
    // Turned gently or sharply, straight or smooth, it covers its length times its width, and no more.
    for (const deg of [2, 5, 30, 90, 140]) {
      const turn = (deg * Math.PI) / 180;
      const bent = [
        at(0, 0),
        at(1_000, 0),
        at(1_000 + 1_000 * Math.cos(turn), 1_000 * Math.sin(turn)),
      ];
      for (const shape of ['straight', 'curved'] as const) {
        const strip = {
          ...drawing('corridor', bent, { kind: 'strip', widthM: 100, headM: null }),
          shape,
        };
        const area = polygonArea(edgesOf(strip)[0]?.slice(0, -1) ?? []);
        if (!area.ok) throw new Error(area.error.code);
        const [course = []] = coursePaths(strip);
        const lengthM = course.slice(1).reduce((sum, b, i) => sum + metres(course[i], b), 0);
        expect.soft(area.value.selfIntersecting, `${shape} ${String(deg)}`).toBe(false);
        // Sharply turned, its two halves share the ground inside the turn.
        const shared = 2_500 * (Math.tan(turn / 2) - turn / 2);
        const share = (area.value.areaM2 + (shape === 'straight' ? shared : 0)) / (lengthM * 100);
        expect.soft(Math.abs(share - 1), `${shape} ${String(deg)}`).toBeLessThan(0.015);
      }
    }
    // A short leg into a sharp turn, and points in a row on a smooth line, leave it whole and without a crossing.
    const strips = [
      {
        corners: [at(0, 0), at(900, 0), at(906, 13), at(24, 187)],
        shape: 'straight',
        least: 0.7,
      },
      {
        corners: [at(0, 0), at(300, 200), at(600, 400), at(900, 600)],
        shape: 'curved',
        least: 0.99,
      },
      { corners: [at(0, 0), at(500, 0), at(500, 0), at(974, 160)], shape: 'straight', least: 0.99 },
    ] as const;
    for (const { corners, shape, least } of strips) {
      const strip = {
        ...drawing('corridor', corners, { kind: 'strip', widthM: 100, headM: null }),
        shape,
      };
      const area = polygonArea(edgesOf(strip)[0]?.slice(0, -1) ?? []);
      if (!area.ok) throw new Error(area.error.code);
      const [course = []] = coursePaths(strip);
      const lengthM = course.slice(1).reduce((sum, b, i) => sum + metres(course[i], b), 0);
      expect.soft(area.value.selfIntersecting).toBe(false);
      expect.soft(area.value.areaM2 / (lengthM * 100)).toBeGreaterThan(least);
      expect.soft(area.value.areaM2 / (lengthM * 100)).toBeLessThan(1.01);
    }
    // Wound up on itself it says so, and is no larger than what can be drawn.
    const coil = Array.from({ length: 1_000 }, (_, i) =>
      at(40 * Math.cos(i / 53), 40 * Math.sin(i / 53)),
    );
    const [wound = []] = edgesOf(
      drawing('corridor', coil, { kind: 'strip', widthM: 100, headM: null }),
    );
    expect(wound.length).toBeLessThan(10_000);
    // The tip of a wide arrow is where the line ends.
    const arrow = drawing('wide-arrow', line.slice(0, 2), {
      kind: 'strip',
      widthM: 100,
      headM: 200,
    });
    expect(Math.min(...(edgesOf(arrow)[0] ?? []).map((p) => metres(p, line[1])))).toBeLessThan(
      0.01,
    );
  },
);

test(
  'half a line has half its length with its head at the tip, and every part says whose it is',
  { tags: ['hot:view'] },
  () => {
    const line = [at(0, 0), at(600, 0), at(600, 400)];
    const arrow: Measurement = {
      ...drawing('arrow', line),
      look: { ...MEASURE_LOOK, line: 'solid', end: 'arrow', hasPoints: false },
    };
    const half = drawingFeatures(arrow, {
      text: 'name',
      metresPerPx: 2,
      share: 0.5,
      palette: PALETTE,
    });
    const head = half.find(({ properties }) => properties['role'] === 'head')?.geometry;
    const tip = head?.type === 'Polygon' ? head.coordinates[0]?.[0] : undefined;
    expect(metres({ lonDeg: tip?.[0] ?? 0, latDeg: tip?.[1] ?? 0 }, at(500, 0))).toBeLessThan(3);
    expect(half.map(({ properties }) => [properties['id'], properties['part']])).toEqual([
      [7, 'line'],
      [7, 'line'],
      [7, 'label'],
    ]);
    // At another scale the head is as large on the screen, so it is another size on the ground.
    const sizeAt = (metresPerPx: number): number => {
      const found = drawingFeatures(arrow, { text: '', metresPerPx, palette: PALETTE }).find(
        ({ properties }) => properties['role'] === 'head',
      )?.geometry;
      const [a, b] = found?.type === 'Polygon' ? (found.coordinates[0] ?? []) : [];
      return metres(
        { lonDeg: a?.[0] ?? 0, latDeg: a?.[1] ?? 0 },
        { lonDeg: b?.[0] ?? 0, latDeg: b?.[1] ?? 0 },
      );
    };
    expect(sizeAt(4) / sizeAt(2)).toBeCloseTo(2, 2);
    expect(cutAt(line, 0)).toHaveLength(1);
  },
);

test('a stroke keeps its form with few points', { tags: ['hot:geo'] }, () => {
  const wave = Array.from({ length: 5_000 }, (_, i) => at(i, 200 * Math.sin(i / 300)));
  const few = simplified(wave, 5, 200);
  expect(few.length).toBeLessThan(60);
  expect([few[0], few.at(-1)]).toEqual([wave[0], wave.at(-1)]);
  expect(simplified(wave, 0.001, 200).length).toBeLessThanOrEqual(200);
});
