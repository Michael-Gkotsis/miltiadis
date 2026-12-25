import { expect, test } from 'vitest';
import type { Frame } from './frame.ts';
import { gridPlan, leastGridCellMm } from './grid.ts';

/** A pack in zone 34 of `km` by `km` kilometres, rounded up to 512 m. */
const square = (km: number): Frame => {
  const side = Math.ceil((km * 1000) / 512) * 512;
  return {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 512_000,
    originNorthingM: 4_096_000,
    widthM: side,
    heightM: side,
  };
};

test(
  'the grid keeps the detail of its source, leaves room for finer patches and fits the page table',
  { tags: ['format'] },
  () => {
    const plans = (
      [
        // [side in km, cell of the source in mm, wanted cell]: [cell of level 0, native level]
        [20, 1000, 'auto'],
        [20, 500, 'auto'],
        [20, 5000, 'auto'],
        [20, 25_000, 'auto'],
        [20, 30_000, 'auto'],
        [20, 90_000, 'auto'],
        // 100 km has no room for 1 m; its coarse data does not mind.
        [100, 30_000, 'auto'],
        // One tile of 1 m holds the whole pack, so there is no level for cells of 32 m.
        [0.5, 30_000, 'auto'],
        [4, 2000, 500],
        // The planner chose less detail than the source has.
        [100, 1000, 2000],
      ] as const
    ).map(([km, source, wanted]) => {
      const plan = gridPlan(square(km), source, wanted);
      return plan.ok ? [plan.value.frame.cellMm, plan.value.nativeLevel] : plan.error.message;
    });
    expect(plans).toEqual([
      [1000, 0],
      [500, 0],
      [1000, 2],
      [1000, 4],
      [1000, 5],
      [1000, 6],
      [2000, 4],
      [32_000, 0],
      [500, 2],
      [2000, 0],
    ]);

    const refusal = gridPlan(square(100), 1000, 'auto');
    expect(refusal.ok ? '' : refusal.error.message).toBe(
      'elevation: a pack of this size holds cells of 2 m or more, and the data has 1 m: ' +
        'take a smaller area, or set grid.frameCellMm to 2000',
    );
    expect(gridPlan(square(100), 30_000, 1000).ok).toBe(false);
    // The cell that a pack from a planner's own files asks for instead of being refused.
    expect([4, 20, 60, 100].map((km) => leastGridCellMm(square(km)))).toEqual([
      250, 500, 2000, 2000,
    ]);
  },
);
