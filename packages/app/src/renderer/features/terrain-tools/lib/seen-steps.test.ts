import { expect, test } from 'vitest';
import { seenLengthsOf, seenRunsOf } from './seen-runs.ts';
import { stationsAlong, stepsAlong, stepsForSeveral } from './seen-steps.ts';

const named = (steps: ReturnType<typeof stepsAlong>) => steps.map(({ id, from }) => [id, from]);

test(
  'every count of places falls in one class, and the parts of a line add up to its length',
  {
    tags: ['hot:view'],
  },
  () => {
    expect.soft(named(stepsForSeveral(2))).toEqual([
      ['one', 1],
      ['two', 2],
    ]);
    expect.soft(named(stepsAlong(32))).toEqual([
      ['some', 1],
      ['tenth', 4],
      ['quarter', 8],
      ['half', 16],
    ]);
    // Of few places one is a tenth already, and of a single one it is the half.
    expect.soft(named(stepsAlong(8))).toEqual([
      ['tenth', 1],
      ['quarter', 2],
      ['half', 4],
    ]);
    expect.soft(named(stepsAlong(1))).toEqual([['half', 1]]);

    expect.soft(stationsAlong([5, 5, null, 5, 5, 5, 5], 4)).toEqual([0, 4, 6]);
    expect.soft(stationsAlong([null], 4)).toEqual([]);

    const runs = seenRunsOf(['seen', 'seen', 'hidden', 'uncertain', 'uncertain']);
    expect.soft(runs.map(({ class: of, to }) => [of, to])).toEqual([
      ['seen', 0.375],
      ['hidden', 0.625],
      ['uncertain', 1],
    ]);
    expect
      .soft(seenLengthsOf(runs, 800))
      .toEqual({ seen: 300, uncertain: 300, probablyHidden: 0, hidden: 200, unknown: 0 });
  },
);
