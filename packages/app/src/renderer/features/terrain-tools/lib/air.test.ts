import { expect, test } from 'vitest';
import { airLinesOf, hitOf } from './air.ts';
import type { Drawn } from './overlay.ts';

/** A line of 10 km from 100 m up over level ground at sea level with a ridge of 90 m at `ridge` of 10. */
function drawnWith(ridge: number | null): Drawn {
  const steps = Array.from({ length: 11 }, (_, i) => i);
  // As the service hands it over: with the curve of the earth the line hangs, 1.68 m in the middle.
  const sagMm = (i: number) => ((i / 10) * (1 - i / 10) * 1e14 * 6) / 7 / (2 * 6.371e9);
  const block = ridge === null ? null : ridge * 1e6;
  return {
    line: { a: { latDeg: 38, lonDeg: 24 }, b: { latDeg: 38.1, lonDeg: 24 } },
    answer: {
      kind: 'sight',
      section: {
        lengthMm: 1e7,
        cellMm: 2000,
        groundMm: steps.map((i) => (i === ridge ? 90_000 : 0)),
        lineMm: steps.map((i) => 100_000 - 10_000 * i - sagMm(i)),
      },
      sight: {
        class: block === null ? 'visible' : 'hidden',
        minClearMm: 0,
        critDistMm: 0,
        requiredMm: 25_000,
        firstBlockDistMm: block,
        marginMm: 0,
        overGround: null,
      },
      blockedAt: null,
      blockedBy: null,
      isInside: { a: false, b: false },
      // A little beside the places that were pressed: between the middles of their cells.
      placeAt: (part) => ({ latDeg: 38 + part / 10, lonDeg: 24.001 }),
    },
    observer: null,
    held: null,
    lineLabel: '',
    viewLabel: '',
    names: { a: 'A', b: 'B', observer: '' },
  };
}

test(
  'a line of sight in the air has the places and heights of the calculation, and is parted where it is blocked',
  { tags: ['hot:los'] },
  () => {
    const [free, ...none] = airLinesOf(drawnWith(null));
    expect(none).toEqual([]);
    expect(hitOf(drawnWith(null))).toBeNull();
    const middle = free?.points[5];
    expect.soft(middle?.latDeg).toBeCloseTo(38.05, 9);
    expect.soft(middle?.lonDeg).toBe(24.001);
    expect.soft(middle?.heightM).toBeCloseTo(50 - 1.682, 2);
    expect.soft([free?.points[0]?.heightM, free?.points[10]?.heightM]).toEqual([100, 0]);
    expect.soft(free?.points.every(({ footM }) => footM !== null && footM < 0)).toBe(true);

    const [mast, seen, hidden] = airLinesOf(drawnWith(4));
    expect.soft(mast?.points.map(({ heightM }) => heightM)).toEqual([0, 25]);
    expect.soft(seen?.points.at(-1)?.latDeg).toBeCloseTo(38.04, 9);
    expect.soft(hidden?.points[0]).toEqual({ ...seen?.points.at(-1), footM: null });
    expect.soft(hidden?.isDashed).toBe(true);
    expect.soft(hidden?.points.at(-1)?.latDeg).toBeCloseTo(38.1, 9);
    const hit = hitOf(drawnWith(4));
    expect.soft(hit?.heightMm).toBeCloseTo(90_000, 6);
    expect.soft(hit).toMatchObject({ distanceMm: 4e6, requiredMm: 25_000 });

    // A bump right before the eye: no mast of kilometres.
    const near = drawnWith(4);
    const far = { ...near.answer?.sight, requiredMm: 7_465_400 };
    // SAFETY: the sight of the drawing above, with another height.
    const high = { ...near, answer: { ...near.answer, sight: far } } as typeof near;
    expect.soft(airLinesOf(high)[0]?.points).toEqual([]);
    expect.soft(hitOf(high)?.requiredMm).toBeNull();

    // A profile has no line in the air.
    const { answer, ...rest } = drawnWith(null);
    if (answer === null) throw new Error('no answer');
    const section = { ...answer.section, lineMm: null };
    expect.soft(airLinesOf({ ...rest, answer: { ...answer, section } })).toEqual([]);
  },
);
