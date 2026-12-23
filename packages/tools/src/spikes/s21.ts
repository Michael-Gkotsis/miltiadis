/**
 * Spike S-21: Stryker and its Vitest runner with Vitest 5 (M0 plan 10.4). `pnpm spike S-21`.
 *
 * @remarks
 * Owns: the criterion on planted code: the mutant that no test notices is reported as `Survived`, the
 * one that a test notices as `Killed`, and each names the one test that covers it (per-test coverage).
 * Does not own: running Stryker (`../tests/mutation.ts`), or the rest of the criterion, a run on
 * `domain` within 10 minutes: `pnpm tools mutation` is that run, stops there and prints its time.
 * Runs in: Node 24 and 26 only.
 */
import { runStryker } from '../tests/mutation.ts';
import type { SpikeRecord } from './s08.ts';

const FOLDER = 'packages/tools/src/spikes/s21';
/** The line of `planted.ts` where the function with the missed limit starts. */
const SECOND_FUNCTION = 9;

export function runS21(root: string): SpikeRecord {
  const report = runStryker(root, {
    mutate: [`${FOLDER}/planted.ts`],
    vitestConfig: `${FOLDER}/vitest.config.ts`,
    testFolder: FOLDER,
  });
  const names = new Map(
    Object.values(report.testFiles ?? {}).flatMap(({ tests }) =>
      tests.map(({ id, name }) => [id, name] as const),
    ),
  );
  const mutants = Object.values(report.files).flatMap((file) => file.mutants);
  // `>=` becomes `>`, which only a test at the limit itself can tell apart.
  const tested = mutants.filter(({ location }) => location.start.line < SECOND_FUNCTION);
  const missed = mutants.filter(({ location }) => location.start.line >= SECOND_FUNCTION);
  const isCoveredBy = (title: string, group: typeof mutants): boolean =>
    group.length > 0 &&
    group.every(({ coveredBy = [] }) => {
      const [id = ''] = coveredBy;
      return coveredBy.length === 1 && (names.get(id)?.endsWith(title) ?? false);
    });
  const survivors = missed.filter(({ status }) => status === 'Survived').length;
  const isPerTest =
    isCoveredBy('checks the limit', tested) && isCoveredBy('misses the limit', missed);
  const allKilled = tested.length > 0 && tested.every(({ status }) => status === 'Killed');
  const passed = isPerTest && allKilled && survivors === 1;
  return {
    id: 'S-21',
    title:
      'Stryker with Vitest 5: a planted mutant survives and is reported with the test that covers it',
    outcome: passed ? 'pass' : 'fail',
    measured: {
      mutants: mutants.length,
      killedAtTestedLimit: allKilled,
      plantedSurvivors: survivors,
      perTestCoverage: isPerTest,
    },
    note: passed
      ? 'the run on domain is `pnpm tools mutation`, which stops at 10 minutes'
      : 'the planted case was not reported as it should be; the mutation gate goes to the owner at stop A',
  };
}
