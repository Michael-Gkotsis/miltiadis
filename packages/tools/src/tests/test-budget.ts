/**
 * `pnpm tools test-budget`: the suite against its ceilings in `tests/budget.json` (`test-strategy.md`
 * Rule 4 and change C2, sections 5 and 7).
 *
 * @remarks
 * Owns: which layer a test belongs to, the counts, the total seconds per layer, the allowance of the
 * milestone, and the list of the slowest tests for a milestone close.
 * Does not own: the ceilings (`tests/budget.json`, the owner's), running the tests (Vitest and
 * Playwright write the reports read here), the tag of each test (`local/guard-tag`), or the wall time
 * of a run (`ci/full-check.sh` prints the seconds of each part; `tiers` in the budget file is read by
 * no command).
 * Runs in: Node 24 and 26 only.
 *
 * Without options it reads the report of the last Vitest run (`pnpm check --group unit` writes it) and
 * asks Playwright for its list of journeys, which starts no application. `--journeys <report>...` reads
 * the JSON reports of journey runs instead and checks their total seconds.
 *
 * A count or a total of seconds over its ceiling fails. A single test over the time of its layer is
 * named but does not fail: one time from a shared machine is no proof, and the totals bind first.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

/** Where the unit group's Vitest step writes its JSON report. */
export const VITEST_REPORT = 'test-results/vitest.json';
const LINT_RULES = 'packages/tools/eslint-plugin-local/rules';

interface LayerBudget {
  readonly count: number;
  /** The time of one test. */
  readonly testMs: number;
  /** Path endings of the tests with a time of their own, and that time. */
  readonly longer?: Readonly<Record<string, number>>;
  /** The total of the layer on the pull-request tier. */
  readonly seconds: number;
  /** Path endings of the layer's test files. */
  readonly files: readonly string[];
}

/** The shape of `tests/budget.json`. */
export interface TestBudget {
  readonly total: number;
  /** Part of `total` that only the owner releases. */
  readonly reserve: number;
  readonly milestone: {
    readonly id: string;
    readonly testsAtStart: number;
    readonly journeysAtStart: number;
    readonly newTests: number;
    readonly newJourneys: number;
  };
  readonly layers: Readonly<Record<string, LayerBudget>>;
  /** The folders of each hot path that `domain` holds (`test-strategy.md` section 4). */
  readonly hotPaths: Readonly<Record<string, readonly string[]>>;
  /** Wall seconds of each tier. */
  readonly tiers: Readonly<Record<string, number>>;
}

/** One test as a report has it; `ms` is `null` in a list of tests that did not run. */
export interface TestRun {
  readonly file: string;
  readonly title: string;
  readonly ms: number | null;
  readonly isSlow: boolean;
  /** Given for the layers that no file name shows. */
  readonly layer?: 'journey' | 'lint';
}

export function readTestBudget(root: string): TestBudget {
  // SAFETY: a committed file of this repository; `test-budget.test.ts` reads it through this function.
  return JSON.parse(readFileSync(join(root, 'tests', 'budget.json'), 'utf8')) as TestBudget;
}

const layerOf = (budget: TestBudget, { file, layer }: TestRun): string =>
  layer ??
  Object.entries(budget.layers).find(([, { files }]) =>
    files.some((end) => file.endsWith(end)),
  )?.[0] ??
  'unit';

/** The time that one test of `file` may take. */
const timeOf = ({ testMs, longer = {} }: LayerBudget, file: string): number =>
  Object.entries(longer).find(([end]) => file.endsWith(end))?.[1] ?? testMs;

/** What the suite comes to: the lines to print, and what is over its ceiling. */
export function judgeSuite(
  budget: TestBudget,
  tests: readonly TestRun[],
): {
  readonly table: readonly string[];
  readonly over: readonly string[];
  readonly slow: readonly string[];
} {
  const over: string[] = [];
  const slow: string[] = [];
  const table = [
    '| layer | tests | ceiling | seconds | ceiling |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];
  const limit = (what: string, value: number, ceiling: number, unit = ''): void => {
    if (value > ceiling)
      over.push(`${what}: ${String(value)}${unit}, ceiling ${String(ceiling)}${unit}`);
  };
  for (const [name, layer] of Object.entries(budget.layers)) {
    const own = tests.filter((test) => layerOf(budget, test) === name);
    const timed = own.flatMap(({ ms }) => ms ?? []);
    const seconds = Math.round(timed.reduce((sum, ms) => sum + ms, 0) / 100) / 10;
    limit(`${name} tests`, own.length, layer.count);
    limit(`${name} total`, seconds, layer.seconds, ' s');
    for (const { file, title, ms, isSlow } of own) {
      if (ms !== null && ms > timeOf(layer, file) && !isSlow) {
        slow.push(
          `${String(Math.round(ms))} ms, ${name} limit ${String(timeOf(layer, file))} ms: ${file}: ${title}`,
        );
      }
    }
    const shown = timed.length === 0 ? '-' : seconds.toFixed(1);
    table.push(
      `| ${name} | ${String(own.length)} | ${String(layer.count)} | ${shown} | ${String(layer.seconds)} |`,
    );
  }
  const journeys = tests.filter((test) => layerOf(budget, test) === 'journey').length;
  const others = tests.length - journeys;
  const { id, testsAtStart, journeysAtStart, newTests, newJourneys } = budget.milestone;
  limit('all tests without the reserve', tests.length, budget.total - budget.reserve);
  limit(`new tests of ${id}`, others - testsAtStart, newTests);
  limit(`new journeys of ${id}`, journeys - journeysAtStart, newJourneys);
  table.push(
    '',
    `${id}: ${String(others - testsAtStart)} of ${String(newTests)} new tests, ${String(journeys - journeysAtStart)} of ${String(newJourneys)} new journeys`,
  );
  return { table, over, slow };
}

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const posix = (path: string): string => path.split(sep).join('/');

function vitestRuns(root: string): TestRun[] {
  const file = join(root, VITEST_REPORT);
  if (!existsSync(file)) {
    throw new Error('test-budget: no Vitest report; run `pnpm check --group unit`');
  }
  // SAFETY: Vitest's JSON reporter writes this shape.
  const report = json(file) as {
    testResults: {
      name: string;
      assertionResults: { title: string; duration?: number | null; tags?: string[] }[];
    }[];
  };
  return report.testResults.flatMap(({ name, assertionResults }) =>
    assertionResults.map(({ title, duration, tags }) => ({
      file: posix(relative(root, name)),
      title,
      ms: duration ?? 0,
      isSlow: tags?.includes('slow') ?? false,
    })),
  );
}

interface Suite {
  readonly suites?: readonly Suite[];
  readonly specs?: readonly {
    readonly title: string;
    readonly file: string;
    readonly tests: readonly { readonly results: readonly { readonly duration: number }[] }[];
  }[];
}

/** The journeys of a Playwright report; of a list, without times. */
function journeyRuns(report: unknown): TestRun[] {
  const walk = ({ suites = [], specs = [] }: Suite): TestRun[] => [
    ...specs.map(({ title, file, tests }): TestRun => {
      const times = tests.flatMap(({ results }) => results.map(({ duration }) => duration));
      const ms = times.length === 0 ? null : times.reduce((sum, time) => sum + time, 0);
      return { file, title, ms, isSlow: false, layer: 'journey' };
    }),
    ...suites.flatMap(walk),
  ];
  // SAFETY: Playwright's JSON reporter writes this shape.
  return walk(report as Suite);
}

function listedJourneys(root: string): TestRun[] {
  const app = join(root, 'packages', 'app');
  const cli = join(app, 'node_modules', '@playwright', 'test', 'cli.js');
  const args = ['--config', join(app, 'e2e', 'playwright.config.ts'), '--project=mouse'];
  const run = spawnSync(process.execPath, [cli, 'test', ...args, '--list', '--reporter=json'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (run.status !== 0) throw new Error(`test-budget: Playwright gave no list: ${run.stderr}`);
  return journeyRuns(JSON.parse(run.stdout));
}

/** One test per local lint rule, which its fixtures stand for (`test-strategy.md` Rule 3). */
const lintRules = (root: string): TestRun[] =>
  readdirSync(join(root, LINT_RULES)).map((file) => ({
    file: `${LINT_RULES}/${file}`,
    title: file,
    ms: null,
    isSlow: false,
    layer: 'lint',
  }));

const USAGE = 'test-budget [--slowest] | --journeys <Playwright JSON report>...';

/**
 * Runs the command.
 *
 * @returns Lines to print and the exit status.
 */
export function runTestBudget(
  root: string,
  args: readonly string[],
): { readonly output: readonly string[]; readonly status: number } {
  const [flag, ...files] = args;
  const budget = readTestBudget(root);
  if (flag === '--journeys' && files.length > 0) {
    const runs = files.flatMap((file) => journeyRuns(json(resolve(file))));
    const seconds = Math.round(runs.reduce((sum, { ms }) => sum + (ms ?? 0), 0) / 1000);
    const ceiling = budget.layers['journey']?.seconds ?? 0;
    const { slow } = judgeSuite(budget, runs);
    const line = `test-budget: ${String(runs.length)} journey runs, ${String(seconds)} s of ${String(ceiling)} s`;
    const isOver = runs.length === 0 || seconds > ceiling;
    return {
      output: [
        ...slow.map((note) => `note: over the time of one test: ${note}`),
        isOver ? `${line}: FAILED` : `${line}: ok`,
      ],
      status: isOver ? 1 : 0,
    };
  }
  if (files.length > 0 || (flag !== undefined && flag !== '--slowest')) throw new Error(USAGE);
  const tests = [...vitestRuns(root), ...lintRules(root), ...listedJourneys(root)];
  const { table, over, slow } = judgeSuite(budget, tests);
  const slowest =
    flag === undefined
      ? []
      : tests
          .toSorted((a, b) => (b.ms ?? 0) - (a.ms ?? 0))
          .slice(0, 20)
          .map(({ file, title, ms }) => `${String(Math.round(ms ?? 0))} ms  ${file}: ${title}`);
  return {
    output: [
      ...table,
      ...slow.map((line) => `note: over the time of one test, and not tagged slow: ${line}`),
      ...slowest,
      ...over.map((line) => `test-budget: FAILED: ${line}`),
      ...(over.length === 0 ? ['test-budget: ok'] : []),
    ],
    status: over.length === 0 ? 0 : 1,
  };
}
