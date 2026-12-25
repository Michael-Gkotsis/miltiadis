import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { MEASURE_LOOK } from '../model/look.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { coursePaths, legCourse, split, viaOf } from './course.ts';
import { ringAround, stepOf, turned, RADIUS_STEPS_M } from './radii.ts';
import {
  grown,
  legsOf,
  nearestPoint,
  withBend,
  withMoved,
  withoutLeg,
  withoutPoint,
} from './shape.ts';

const at = (lonDeg: number, latDeg = 38): Geodetic => ({ latDeg, lonDeg });
const [A, B, C, D, E] = [at(24), at(24.01), at(24.02), at(24.03), at(24.01, 38.01)];
const route: Measurement = {
  id: 1,
  kind: 'distance',
  label: '',
  labelStyle: FIGURE_STYLE,
  paint: null,
  look: MEASURE_LOOK,
  hasFigures: true,
  extent: null,
  marker: null,
  points: [A, B, C],
  branches: [],
  shape: 'straight',
  bends: [],
  ways: [],
  rings: [],
  groupId: null,
  typeId: null,
  isLocked: false,
};

test(
  'a distance goes on from any point, loses any leg, and a moved junction takes both lines along',
  { tags: ['hot:view'] },
  () => {
    // From its end the line grows; from a point between, a second line branches off and can grow too.
    expect.soft(grown(route, [C, D]).points).toEqual([A, B, C, D]);
    const forked = grown(route, [B, E]);
    expect.soft(forked).toMatchObject({ points: [A, B, C], branches: [[B, E]] });
    expect.soft(grown(forked, [E, D]).branches).toEqual([[B, E, D]]);
    expect.soft(legsOf(forked)).toEqual([
      { a: A, b: B },
      { a: B, b: C },
      { a: B, b: E },
    ]);
    // A leg out of the middle parts the line; the legs on both sides stay.
    const long = grown(route, [C, D]);
    expect.soft(withoutLeg(long, 1)).toMatchObject({ points: [A, B], branches: [[C, D]] });
    expect.soft(withoutLeg(forked, 2)).toMatchObject({ points: [A, B, C], branches: [] });
    expect.soft(withoutLeg({ ...route, points: [A, B] }, 0)).toBeNull();
    const moved = withMoved(forked, B, D);
    expect.soft(moved).toMatchObject({ points: [A, D, C], branches: [[D, E]] });
    // No leg gets a length of nothing; two ends may meet, and an area keeps its corners apart.
    expect.soft(withMoved(forked, B, C)).toBe(forked);
    expect.soft(withMoved(forked, E, C)).toMatchObject({ points: [A, B, C], branches: [[B, C]] });
    const area = { ...route, kind: 'area' as const, points: [A, B, C, D] };
    expect.soft(withMoved(area, A, C)).toBe(area);
    expect.soft(nearestPoint([route, { ...forked, id: 2 }], at(24.0101, 38.009))).toEqual({
      id: 2,
      at: E,
    });

    // The wheel goes from one round radius to the next and stays within the limits of the setting.
    expect.soft(RADIUS_STEPS_M[stepOf(300)]).toBe(300);
    expect.soft([turned(300, 1), turned(300, -1), turned(10, 1)]).toEqual([320, 290, 20]);
    expect.soft([turned(10, -5), turned(100_000, 5)]).toEqual([10, 100_000]);
    // 600 m east of the centre is outside the ring of 300 m and in that of 900 m, not only 2000 m.
    const rings = [2000, 300, 900].map((radiusM) => ({ radiusM, paint: null, label: '' }));
    expect.soft(ringAround(rings, A, at(24.00683))).toBe(2);
    expect.soft(ringAround(rings, A, D)).toBe(-1);
  },
);

test(
  'a curve passes every point, a bent leg its handle, and going back to straight loses nothing',
  { tags: ['hot:view'] },
  () => {
    const zigzag = { ...route, points: [A, E, C, D] };
    const [curve = []] = coursePaths({ ...zigzag, shape: 'curved' });
    for (const point of zigzag.points) expect.soft(curve).toContainEqual(point);
    // It turns through the corner: no two steps differ by more than a part of the turn.
    const headings = curve.slice(1).map((to, i) => {
      const from = curve[i] ?? to;
      return Math.atan2(to.latDeg - from.latDeg, (to.lonDeg - from.lonDeg) * 0.788);
    });
    const turns = headings.slice(1).map((heading, i) => Math.abs(heading - (headings[i] ?? 0)));
    expect.soft(Math.max(...turns)).toBeLessThan(0.35);
    expect.soft(coursePaths(zigzag)).toEqual([zigzag.points]);
    // Over 100 km no two steps show a corner close by either.
    const [far = []] = coursePaths({
      ...route,
      points: [A, at(24.5, 38.3), at(25)],
      shape: 'curved',
    });
    expect.soft(far.length).toBeGreaterThan(400);

    // Halfway along the leg lies the handle; the end that moves takes it half as far.
    const via = at(24.015, 38.004);
    const bent = withBend(route, { a: B, b: C }, via);
    const course = legCourse(bent, 1) ?? [];
    const middle = course[(course.length - 1) / 2];
    expect.soft(middle?.latDeg).toBeCloseTo(via.latDeg, 9);
    expect.soft(middle?.lonDeg).toBeCloseTo(via.lonDeg, 9);
    expect.soft(legCourse(bent, 0)).toEqual([A, B]);
    // Pulled at a quarter of its way it passes there; near its very end it is not thrown far out.
    const pull = at(24.013, 38.002);
    const pulled = legCourse(withBend(route, { a: B, b: C }, viaOf({ a: B, b: C }, 0.25, pull)), 1);
    const quarter = pulled?.[(pulled.length - 1) / 4];
    expect.soft(quarter?.latDeg).toBeCloseTo(pull.latDeg, 9);
    expect.soft(quarter?.lonDeg).toBeCloseTo(pull.lonDeg, 9);
    expect.soft(viaOf({ a: B, b: C }, 0.01, pull)).toEqual(viaOf({ a: B, b: C }, 0.25, pull));
    const moved = withMoved(bent, C, at(24.03));
    expect.soft(moved.bends[0]?.b).toEqual(at(24.03));
    expect.soft(moved.bends[0]?.via.lonDeg).toBeCloseTo(24.02, 9);
    expect.soft(withBend(bent, { a: B, b: C }, null)).toEqual(route);
    expect.soft(withoutLeg(bent, 1)?.bends).toEqual([]);
  },
);

test(
  'a point put on a leg makes two of it that run as it did, and taken out again leaves one',
  { tags: ['hot:view'] },
  () => {
    const forked = grown(route, [B, E]);
    const halved = split(forked, 2, 0.5);
    const middle = halved.branches[0]?.[1] ?? A;
    expect.soft(halved).toMatchObject({ points: [A, B, C], branches: [[B, middle, E]] });
    expect.soft(middle.latDeg).toBeCloseTo(38.005, 9);
    expect.soft(withoutPoint(halved, middle)).toEqual(forked);
    // Neither an end nor a place where lines meet is taken out, and an end is not put in twice.
    expect.soft(withoutPoint(forked, A)).toBeNull();
    expect.soft(withoutPoint(forked, B)).toBeNull();
    expect.soft(split(route, 0, 0)).toBe(route);

    const bent = withBend(route, { a: A, b: B }, at(24.005, 38.004));
    const parted = split(bent, 0, 0.25);
    const [whole, first, second] = [
      legCourse(bent, 0) ?? [],
      legCourse(parted, 0) ?? [],
      legCourse(parted, 1) ?? [],
    ];
    expect.soft(parted.bends).toHaveLength(2);
    // A quarter of 24 steps on, the first half ends; its middle lay at step 3, that of the rest at 15.
    for (const [part, step, of] of [
      [first, 24, 6],
      [first, 12, 3],
      [first, 4, 1],
      [second, 12, 15],
      [second, 4, 9],
    ] as const) {
      expect.soft(part[step]?.latDeg).toBeCloseTo(whole[of]?.latDeg ?? 0, 9);
      expect.soft(part[step]?.lonDeg).toBeCloseTo(whole[of]?.lonDeg ?? 0, 9);
    }
    const point = parted.points[1];
    expect.soft(point && withoutPoint(parted, point)?.bends).toHaveLength(1);
  },
);
