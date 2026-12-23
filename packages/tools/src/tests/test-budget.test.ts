import { expect, test } from 'vitest';
import { judgeSuite, type TestBudget, type TestRun } from './test-budget.ts';

const layer = (count: number, seconds: number, files: readonly string[] = []) => ({
  count,
  testMs: 50,
  seconds,
  files,
});
const BUDGET: TestBudget = {
  total: 6,
  reserve: 1,
  milestone: { id: 'M9', testsAtStart: 2, journeysAtStart: 0, newTests: 2, newJourneys: 1 },
  layers: { unit: layer(3, 1), property: layer(1, 1, ['.parity.test.ts']), journey: layer(1, 1) },
  hotPaths: {},
  tiers: {},
};
const run = (file: string, ms: number | null = 10): TestRun => ({
  file,
  title: 't',
  ms,
  isSlow: false,
});
const JOURNEY: TestRun = { ...run('a.journey.ts', null), layer: 'journey' };
/** Every count at its ceiling: 3 unit, 1 property and 1 journey; 4 tests, 2 of them new. */
const FULL = [
  run('a.test.ts'),
  run('b.test.ts'),
  run('c.test.ts'),
  run('d.parity.test.ts'),
  JOURNEY,
];

test(
  'the test budget fails one test, one journey or one tenth of a second too many, and only names a slow test',
  { tags: ['exit:M00-X01'] },
  () => {
    const over = (tests: readonly TestRun[]) => judgeSuite(BUDGET, tests).over;
    expect(over(FULL)).toEqual([]);
    expect(over([...FULL, run('e.test.ts')])).toEqual([
      'unit tests: 4, ceiling 3',
      'all tests without the reserve: 6, ceiling 5',
      'new tests of M9: 3, ceiling 2',
    ]);
    expect(over([...FULL.slice(1), JOURNEY])).toEqual([
      'journey tests: 2, ceiling 1',
      'new journeys of M9: 2, ceiling 1',
    ]);
    // 1,000 ms is the ceiling; 1,100 ms is over it, from one test that is over its own 50 ms too.
    expect(over([run('a.test.ts', 1000)])).toEqual([]);
    const late = judgeSuite(BUDGET, [
      run('a.test.ts', 1100),
      { ...run('b.test.ts', 60), isSlow: true },
    ]);
    expect(late.over).toEqual(['unit total: 1.2 s, ceiling 1 s']);
    expect(late.slow).toHaveLength(1);
  },
);
