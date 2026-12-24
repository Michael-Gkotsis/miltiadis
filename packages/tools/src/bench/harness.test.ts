import { expect, test } from 'vitest';
import { runEach } from './harness.ts';
import type { AnyCase, MeasureContext } from './registry.ts';

const measured = (id: string, measure: () => number): AnyCase => ({
  kind: 'measured',
  id,
  budgetIds: [id],
  runtime: 'node',
  kernelSet: 'none',
  processes: 1,
  measure: () =>
    Promise.resolve([
      { budgetId: id, value: measure(), unit: 'ms', samples: 1, checksum: null, counters: {} },
    ]),
});

test(
  'a case that fails is recorded without its folders and the next case still runs',
  { tags: ['exit:M01-X06'] },
  async () => {
    const failures: string[] = [];
    const context: MeasureContext = {
      root: '/checkout',
      isReference: true,
      profile: null,
      cloud: [],
      note: () => undefined,
      fail: (what) => failures.push(what),
      pack: null,
    };
    const quit = measured('app.first', () => {
      throw new Error('no application in /checkout/out');
    });
    const { rows } = await runEach([quit, measured('app.second', () => 5)], context);
    expect(rows.map((row) => [row.budgetId, row.value])).toEqual([['app.second', 5]]);
    expect(failures).toEqual(['app.first: no application in <repository>/out']);
  },
);
