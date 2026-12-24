import { describe, expect, it } from 'vitest';
import { previewBands, viewBands } from './view-bands.ts';

const squared = (cells: number): number => cells * cells;

/** Squared distance, in cells of `level`, between the centres of the cells that hold two cells of level 0. */
const squareAt = (level: number, a: readonly number[], b: readonly number[]): number => {
  const apart = (axis: number): number => ((a[axis] ?? 0) >> level) - ((b[axis] ?? 0) >> level);
  return squared(apart(0)) + squared(apart(1));
};

describe('viewBands', { tags: ['hot:los'] }, () => {
  it('leaves no cell without an answer, wherever the observer stands in the coarser cells', () => {
    const radius = 9000;
    const bands = viewBands(0, radius, 7);
    expect(bands.map((band) => [band.level, band.radiusCells])).toEqual([
      [0, 2048],
      [1, 2048],
      [2, 2048],
      [3, 1125],
    ]);
    const missing: number[][] = [];
    for (const observer of [
      [20_000, 20_000],
      [20_007, 20_003],
      [20_001, 20_006],
    ]) {
      for (const [east, north] of [
        [5, 0],
        [0, -5],
        [-4, 3],
        [3, 4],
      ] as const) {
        // Cells along the direction, near enough to each other to meet both sides of every seam.
        for (let step = 1; 5 * step <= radius - 16; step += 1) {
          const cell = [(observer[0] ?? 0) + east * step, (observer[1] ?? 0) + north * step];
          const isAnswered = bands.some((band) => {
            const square = squareAt(band.level, cell, observer);
            return square <= squared(band.radiusCells) && square >= squared(band.innerRadiusCells);
          });
          if (!isAnswered) missing.push(cell);
        }
      }
    }
    expect(missing).toEqual([]);
    // At a coarse last level the one tile of the grid is inside the radius.
    expect(viewBands(2, 60_000, 3).map((band) => band.level)).toEqual([2, 3]);
    // The quick answer of the same viewshed walks a sixty-fourth of the cells.
    expect(previewBands(0, radius, 7)).toEqual([
      { level: 3, radiusCells: 1125, innerRadiusCells: 0, isHighest: false },
    ]);
  });
});
