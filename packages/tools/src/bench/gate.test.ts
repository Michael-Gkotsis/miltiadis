import { PerfBudget, type BenchResult } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { judge, type GateInput } from './gate.ts';

const budget = (
  id: string,
  gate: PerfBudget['gate'],
  compare: PerfBudget['compare'],
  limit: number | null,
): PerfBudget =>
  PerfBudget.parse({
    id,
    fixture: 'invented',
    metric: 'ms',
    stat: 'value',
    budget: limit,
    unit: 'ms',
    gate,
    compare,
    since: 'M0',
    basis: 'estimate',
  });

const BUDGETS = [
  budget('count.exact', 'counter', 'eq', 1025),
  budget('count.ceiling', 'counter', 'max', 100),
  budget('time.start', 'ref-machine', 'max', 3000),
  budget('speed.read', 'ref-machine', 'min', null),
  budget('rate.hash', 'ci-ratio', 'min', null),
];

const row = (budgetId: string, value: number): BenchResult['results'][number] => ({
  budgetId,
  value,
  unit: 'ms',
  samples: 1,
  processRuns: 1,
  checksum: null,
  counters: {},
});

/** Every budget met: the run that each case below changes in one point. */
const GOOD = [
  row('count.exact', 1025),
  row('count.ceiling', 100),
  row('time.start', 3000),
  row('speed.read', 500),
  row('rate.hash', 200),
];
const BASELINE = [row('time.start', 2700), row('speed.read', 500)];

const run = (changes: Partial<GateInput> = {}): GateInput => ({
  budgets: BUDGETS,
  results: GOOD,
  base: null,
  baseline: BASELINE,
  isReference: false,
  isWindows: false,
  ...changes,
});

/** The good run with the results of one budget replaced. */
const having = (id: string, ...values: number[]): BenchResult['results'] => [
  ...GOOD.filter((result) => result.budgetId !== id),
  ...values.map((value) => row(id, value)),
];

const verdicts = (input: GateInput): Record<string, string> =>
  Object.fromEntries(judge(input).map((found) => [found.id, found.verdict]));

test(
  'the gate fails a missing or unknown result and a broken limit, and judges a timing on the reference machine only',
  { tags: ['exit:M00-X09'] },
  () => {
    // Off the reference machine: counters gate; timings and a ratio without a base are not judged.
    expect(verdicts(run())).toEqual({
      'count.exact': 'pass',
      'count.ceiling': 'pass',
      'time.start': 'not evaluated',
      'speed.read': 'not evaluated',
      'rate.hash': 'not evaluated',
    });
    const cases: readonly (readonly [string, Partial<GateInput>, string, string])[] = [
      ['one more block', { results: having('count.exact', 1026) }, 'count.exact', 'FAIL'],
      ['one byte over', { results: having('count.ceiling', 101) }, 'count.ceiling', 'FAIL'],
      ['a counter is missing', { results: having('count.exact') }, 'count.exact', 'FAIL'],
      ['a ratio is missing', { results: having('rate.hash') }, 'rate.hash', 'FAIL'],
      [
        'a result without a budget',
        { results: [...GOOD, row('count.new', 1)] },
        'count.new',
        'FAIL',
      ],
      ['off: missing timing', { results: having('time.start') }, 'time.start', 'not evaluated'],
      ['off: over budget', { results: having('time.start', 9000) }, 'time.start', 'not evaluated'],
      [
        'ref: missing timing',
        { isReference: true, results: having('time.start') },
        'time.start',
        'FAIL',
      ],
      [
        'ref: over budget',
        { isReference: true, results: having('time.start', 3001) },
        'time.start',
        'FAIL',
      ],
      ['ref: at the budget, 11 % over the baseline', { isReference: true }, 'time.start', 'pass'],
      // 500 MB/s was the baseline; the floor of 15 % below it is 425.
      [
        'ref: speed at the floor',
        { isReference: true, results: having('speed.read', 425) },
        'speed.read',
        'pass',
      ],
      [
        'ref: speed fell',
        { isReference: true, results: having('speed.read', 424) },
        'speed.read',
        'FAIL',
      ],
      // 2,700 ms was the baseline; 15 % above it is 3,105, so a smaller baseline is needed to see it.
      [
        'ref: slower than the baseline, within the budget',
        { isReference: true, baseline: [row('time.start', 2000)] },
        'time.start',
        'FAIL',
      ],
      [
        'Windows never gates a timing',
        { isReference: true, isWindows: true, results: having('time.start', 9000) },
        'time.start',
        'not evaluated',
      ],
      [
        'Windows gates counters',
        { isWindows: true, results: having('count.exact', 1026) },
        'count.exact',
        'FAIL',
      ],
      ['a ratio with its base', { base: [row('rate.hash', 200)] }, 'rate.hash', 'pass'],
      ['a ratio that fell', { base: [row('rate.hash', 300)] }, 'rate.hash', 'FAIL'],
    ];
    for (const [name, changes, id, verdict] of cases) {
      expect.soft(verdicts(run(changes))[id], name).toBe(verdict);
    }
  },
);
