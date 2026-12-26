import type { SavedStep } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { beginningAt, endingAt, inTheWayOf, movedWithRest, without } from './step-edits.ts';
import { rowsOf, snapped } from './rows.ts';

const step = (id: number, startMs: number, lengthMs: number, thing = id): SavedStep => ({
  id,
  thing: { of: 'drawing', id: thing, part: 'all', ring: null },
  kind: 'appears',
  startMs,
  lengthMs,
  pace: 'even',
  way: 'fade',
  fromShare: 0,
  toShare: 65_536,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  view: null,
  follows: null,
});
const STEPS = [step(1, 1000, 500), step(2, 1200, 100, 1), step(3, 1500, 300), step(4, 2000, 0)];
const NO_CHANGE = {
  line: null,
  widthPx: null,
  fill: null,
  strengthPct: null,
  sizePx: null,
  place: null,
} as const;
const times = (steps: readonly SavedStep[]) =>
  steps.map(({ startMs, lengthMs }) => [startMs, lengthMs]);

test(
  'an edge that is drawn keeps the other one, and what follows moves along or closes the gap',
  { tags: ['hot:view'] },
  () => {
    const [first, second, third, fourth] = times(STEPS);
    expect(times(beginningAt(STEPS, 1, 700))).toEqual([[700, 800], second, third, fourth]);
    expect(beginningAt(STEPS, 1, 1500)).toEqual(STEPS);
    expect(times(endingAt(STEPS, 1, 1100))).toEqual([[1000, 100], second, third, fourth]);
    // The second begins before the end of the first, so it stays; and nothing goes before the start.
    expect(times(movedWithRest(STEPS, 1, -4000))).toEqual([
      [0, 500],
      second,
      [500, 300],
      [1000, 0],
    ]);
    expect(times(without(STEPS, 1, true))).toEqual([second, [1000, 300], [1500, 0]]);
    expect(times(without(STEPS, 1))).toEqual([second, third, fourth]);
    expect(times(STEPS)[0]).toEqual(first);
    const change = { ...NO_CHANGE, text: 'A', radiusMm: 5000, paint: 'red' } as const;
    const [mine, other] = [step(1, 0, 500), step(2, 0, 700)].map((each) => ({ ...each, change }));
    if (mine === undefined || other === undefined) throw new Error('no steps');
    const like = {
      ...other,
      change: { ...change, text: 'B', radiusMm: 9000, paint: 'blue' } as const,
    };
    expect(inTheWayOf(mine, like)).toMatchObject({
      lengthMs: 700,
      change: { text: 'A', radiusMm: 5000, paint: 'blue' } as const,
    });
    // An older version does not know this key, so one that was not there does not come by a paste.
    const pasted = inTheWayOf(mine, { ...like, change: { ...like.change, targetMm: 9000 } });
    expect(JSON.stringify(pasted)).not.toContain('targetMm');
    // Two steps of one drawing at one time lie under each other in its row.
    expect(rowsOf(STEPS).map(({ lanes }) => lanes.map((lane) => lane.map(({ id }) => id)))).toEqual(
      [[[1], [2]], [[3]], [[4]]],
    );
    expect([snapped(1490, [0, 1500], 20), snapped(1480, [0, 1500], 20)]).toEqual([1500, 1480]);
  },
);
