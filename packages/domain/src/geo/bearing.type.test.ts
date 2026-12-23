import { expectTypeOf, test } from 'vitest';
import type { Declination, GridBearing, GridConvergence, TrueBearing } from './bearing.ts';
import { geodesicDirect } from './geodesic.ts';
import { magneticFromTrue, trueFromGrid } from './bearing.ts';

test(
  'a bearing from one north, and a convergence or a declination, does not pass for another',
  { tags: ['hot:geo'] },
  () => {
    const grid = 0 as GridBearing;
    const truly = 0 as TrueBearing;
    const convergence = 0 as GridConvergence;
    const declination = 0 as Declination;
    expectTypeOf(trueFromGrid(grid, convergence)).toEqualTypeOf<TrueBearing>();
    // @ts-expect-error: a grid bearing is not a true bearing
    geodesicDirect({ latDeg: 38, lonDeg: 24 }, grid, 600);
    // @ts-expect-error: a declination is not a convergence
    trueFromGrid(grid, declination);
    // @ts-expect-error: a convergence is not a declination
    magneticFromTrue(truly, convergence);
    // @ts-expect-error: a sum of a grid and a true bearing is a plain number, not a bearing
    const sum: TrueBearing = grid + truly;
    expectTypeOf(sum).toEqualTypeOf<TrueBearing>();
  },
);
