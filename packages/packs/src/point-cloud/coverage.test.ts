/** How much ground the points of a file cover, judged by a sample of its runs. */
import { expect, test } from 'vitest';
import { sampleStart } from '../from-files/point-files.ts';
import { Coverage } from './coverage.ts';
import type { PointRun } from './las.ts';

/** A box of 3,200 by 3,200 m with a point in the middle of each square metre that the file covers. */
const SIDE = 3200;
const PLACES = 100;
const RUN = 10_000;

/** The share that a sample of 100 runs finds in a file whose point `i` of `count` lies at `placeOf(i)`. */
function shareOf(count: number, placeOf: (i: number) => readonly [number, number]): number {
  const coverage = new Coverage([0, 0, SIDE, SIDE], count);
  for (let place = 0; place < PLACES; place += 1) {
    const start = sampleStart(place, count);
    const run: Pick<PointRun, 'count' | 'coordinate'> = {
      count: RUN,
      coordinate: (i, axis) => placeOf(start + i)[axis === 0 ? 0 : 1],
    };
    coverage.add(run as PointRun);
  }
  return coverage.share;
}

/** Blocks of 100 m, one after another, each in rows. */
const inBlocks =
  (blocks: readonly (readonly [number, number])[]) =>
  (i: number): readonly [number, number] => {
    const [col, row] = blocks[Math.floor(i / 10_000)] ?? [0, 0];
    return [100 * col + (i % 100) + 0.5, 100 * row + Math.floor((i % 10_000) / 100) + 0.5];
  };

test(
  'the ground that points cover is found whether they lie in the order of a flight or in blocks',
  { tags: ['format'] },
  () => {
    const all = Array.from({ length: 1024 }, (_, i) => [i % 32, Math.floor(i / 32)] as const);
    // As an L: a quarter of the box has no points.
    const three = all.filter(([col, row]) => col < 16 || row < 16);
    // Rows over the whole box: a sample crosses everything between the first and the last.
    const flown = (i: number) => [(i % SIDE) + 0.5, Math.floor(i / SIDE) + 0.5] as const;

    // The side of a cell goes with the root: a tenth more or less is a twentieth of it.
    expect(Math.abs(shareOf(SIDE * SIDE, flown) - 1)).toBeLessThan(0.1);
    expect(Math.abs(shareOf(10_000 * all.length, inBlocks(all)) - 1)).toBeLessThan(0.1);
    expect(Math.abs(shareOf(10_000 * three.length, inBlocks(three)) - 0.75)).toBeLessThan(0.1);
  },
);
