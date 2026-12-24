import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import type { Measurement } from '../model/measurement.ts';
import { ringAround, stepOf, turned, RADIUS_STEPS_M } from './radii.ts';
import { grown, legsOf, nearestPoint, withMoved, withoutLeg } from './shape.ts';

const at = (lonDeg: number, latDeg = 38): Geodetic => ({ latDeg, lonDeg });
const [A, B, C, D, E] = [at(24), at(24.01), at(24.02), at(24.03), at(24.01, 38.01)];
const route: Measurement = {
  id: 1,
  kind: 'distance',
  label: '',
  paint: null,
  points: [A, B, C],
  branches: [],
  rings: [],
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
