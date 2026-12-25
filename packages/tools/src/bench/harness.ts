/**
 * `pnpm bench`: runs the cases of the registry and writes one result file (M0 plan 4.8, 5.5).
 *
 * @remarks
 * Owns: the arguments, the choice of cases, the child processes and their medians, the refusal of a
 * reference run elsewhere, the alternating runs of a base and a head checkout, and the result file.
 * Does not own: what a case measures (`cases/`), the calibration loops (`calibrate.ts`), the verdicts
 * (`gate.ts`) or the files (`files.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * `pnpm bench [filter]` runs, without a filter, every case that needs no reference machine (counters,
 * hash and geodesy rates); a filter runs the cases that have a budget id starting with it, and `m1`
 * or `m2` the cases that this milestone added for the reference machine. `--pack <folder>` names the
 * terrain pack that the application opens in them instead of the fixture pack. `--ref` runs all, on the reference machine only. `--ratio <checkout>` also runs the `ci-ratio` cases in 10 pairs, each
 * half by that checkout's own code (`--half <file>` is that half), and writes the base's runs beside
 * the result file.
 *
 * INVARIANT: a case that fails stops no other case. Its budgets have no row in the result file, so
 * the gate fails them; what went wrong is printed, written beside the result file as
 * `<runId>.failures.txt`, and ends the run with status 1.
 *
 * SECURITY: a result file holds ids, numbers, versions and a commit; no user name, host name or
 * path. A failure's text has the repository's and the user's folder taken out of it.
 *
 * @see docs/plans/M00-foundations.md sections 4.8, 5.5 and 7.9
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BenchResult, HardwareProfile, PerfBudget } from '@miltiadis/domain';
import { Bench } from 'tinybench';
import { packageVersion, readCommit } from '../release/build-manifest.ts';
import { calibrate } from './calibrate.ts';
import {
  baseFileOf,
  loadBudgets,
  loadProfile,
  loadReference,
  readResult,
  RESULTS_DIR,
  writeResult,
} from './files.ts';
import { formatValue } from './gate.ts';
import {
  allCases,
  type AnyCase,
  type MeasureContext,
  type Measurement,
  type TimedCase,
} from './registry.ts';
import { median } from './stats.ts';

type Row = BenchResult['results'][number];

/** The seed that every case builds its inputs from. */
const SEED = 0x6d30;
/** Processes of a timed case (PERF-MSR-01), and pairs of a ratio run (M0 plan 4.8). */
const PROCESSES = 5;
const PAIRS = 10;
/** The time tinybench measures one case for, after its warm-up. */
const MEASURE_MS = 500;
const HARNESS = 'packages/tools/src/bench/harness.ts';

/** Times one case in this process. */
async function timed<State>(found: TimedCase<State>): Promise<Measurement> {
  const state = await found.setup(SEED);
  let sink = 0;
  const bench = new Bench({ time: MEASURE_MS, throws: true });
  bench.add(
    found.id,
    () => {
      sink ^= found.run(state);
    },
    { async: false },
  );
  await bench.run();
  const result = bench.tasks[0]?.result;
  if (result?.state !== 'completed' || !Number.isInteger(sink)) {
    throw new Error(`bench: ${found.id} did not complete`);
  }
  const { p50, samplesCount } = result.latency;
  const checksum = found.checksum?.(state) ?? null;
  const [budgetId = found.id] = found.budgetIds;
  const value = found.toValue(p50);
  return { budgetId, value, unit: found.unit, samples: samplesCount, checksum, counters: {} };
}

/** Runs one case in this process and checks its output. */
export async function runInProcess(
  found: AnyCase,
  context: MeasureContext,
): Promise<readonly Measurement[]> {
  if (found.kind === 'measured') return found.measure(context);
  let measurement: Measurement;
  if (found.kind === 'timed') {
    measurement = await timed(found);
  } else {
    const state = await found.setup(SEED);
    found.run(state);
    const counters = found.counters(state);
    const [value = NaN] = Object.values(counters);
    const [budgetId = found.id] = found.budgetIds;
    const checksum = found.checksum?.(state) ?? null;
    measurement = { budgetId, value, unit: found.unit, samples: 1, checksum, counters };
  }
  if (measurement.checksum !== found.expectedChecksum) {
    throw new Error(`bench: ${found.id} computed the wrong output`);
  }
  return [measurement];
}

/** What one child process printed. */
interface ChildOutput {
  readonly measurements: readonly Measurement[];
  readonly calibration: BenchResult['calibration'];
}

function child(id: string): ChildOutput {
  const entry = fileURLToPath(new URL('./child.ts', import.meta.url));
  const run = spawnSync(process.execPath, [entry, id], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 300_000,
  });
  const line = run.stdout.trim().split('\n').at(-1);
  if (run.status !== 0 || line === undefined) throw new Error(`bench: ${id} failed in its process`);
  // SAFETY: `child.ts` prints this shape as its last line.
  return JSON.parse(line) as ChildOutput;
}

/** The median of the processes' medians, with every process's output asserted to be the same. */
function combine(found: AnyCase, outputs: readonly ChildOutput[]): Row[] {
  const all = outputs.flatMap((output) => output.measurements);
  return [...new Set(all.map((each) => each.budgetId))].map((budgetId): Row => {
    const runs = all.filter((each) => each.budgetId === budgetId);
    const [first] = runs;
    if (first === undefined || runs.some((run) => run.checksum !== first.checksum)) {
      throw new Error(`bench: the processes of ${found.id} disagree`);
    }
    return {
      ...first,
      value: median(runs.map((run) => run.value)),
      samples: runs.reduce((sum, run) => sum + run.samples, 0),
      processRuns: runs.length,
    };
  });
}

function medianCalibration(all: readonly BenchResult['calibration'][]): BenchResult['calibration'] {
  return {
    arithmeticNsPerOp: median(all.map((each) => each.arithmeticNsPerOp)),
    memoryWalkNsPerOp: median(all.map((each) => each.memoryWalkNsPerOp)),
  };
}

/** The message of `error` without the folders of this machine. */
function reasonOf(error: unknown, root: string): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replaceAll(root, '<repository>').replaceAll(homedir(), '~');
}

/** Runs one case, in this process or in its processes. */
async function runCase(
  found: AnyCase,
  context: MeasureContext,
): Promise<{ rows: readonly Row[]; calibrations: readonly BenchResult['calibration'][] }> {
  const processes =
    found.kind === 'timed' ? PROCESSES : found.kind === 'measured' ? found.processes : 1;
  if (processes === 1) {
    const measurements = await runInProcess(found, context);
    return { rows: measurements.map((each) => ({ processRuns: 1, ...each })), calibrations: [] };
  }
  const outputs = Array.from({ length: processes }, () => child(found.id));
  return { rows: combine(found, outputs), calibrations: outputs.map((each) => each.calibration) };
}

/** Runs every case; one that fails is reported to `context.fail` and the next one still runs. */
export async function runEach(
  cases: readonly AnyCase[],
  context: MeasureContext,
): Promise<{ rows: Row[]; calibrations: BenchResult['calibration'][] }> {
  const rows: Row[] = [];
  const calibrations: BenchResult['calibration'][] = [];
  for (const found of cases) {
    console.log(`bench: ${found.id}`);
    try {
      const outcome = await runCase(found, context);
      rows.push(...outcome.rows);
      calibrations.push(...outcome.calibrations);
    } catch (error) {
      const failure = `${found.id}: ${reasonOf(error, context.root)}`;
      console.log(`bench: FAILED ${failure}`);
      context.fail(failure);
    }
  }
  return { rows, calibrations };
}

const USAGE =
  'bench [filter] [--ref] [--pack <folder>] [--profile <file>] [--cloud <file>...] [--ratio <checkout>] [--half <file>]';

interface Arguments {
  readonly filter: string | undefined;
  readonly isReference: boolean;
  readonly profile: string | undefined;
  readonly cloud: readonly string[];
  readonly ratio: string | undefined;
  readonly half: string | undefined;
  readonly pack: string | undefined;
}

function parseArguments(args: readonly string[]): Arguments {
  let isReference = false;
  let flag = '';
  const cloud: string[] = [];
  const single: Record<string, string> = {};
  for (const arg of args) {
    if (arg === '--ref') isReference = true;
    else if (['--profile', '--cloud', '--ratio', '--half', '--pack'].includes(arg)) flag = arg;
    else if (arg.startsWith('--')) throw new Error(USAGE);
    else if (flag === '--cloud') cloud.push(arg);
    else {
      const key = flag === '' ? 'filter' : flag;
      if (single[key] !== undefined) throw new Error(USAGE);
      single[key] = arg;
      flag = '';
    }
  }
  const { filter, '--profile': profile, '--ratio': ratio, '--half': half } = single;
  const { '--pack': pack } = single;
  const modes = [isReference, filter !== undefined, ratio !== undefined, half !== undefined];
  if (modes.filter(Boolean).length > 1) throw new Error(USAGE);
  return { filter, isReference, profile, cloud, ratio, half, pack };
}

/** The cases of a run, after every id of every case was found among the budgets. */
function choose(budgets: readonly PerfBudget[], request: Arguments): readonly AnyCase[] {
  const gates = new Map(budgets.map((budget) => [budget.id, budget.gate]));
  const cases = allCases();
  const unbudgeted = cases.flatMap((each) => each.budgetIds).filter((id) => !gates.has(id));
  if (unbudgeted.length > 0) throw new Error(`bench: no budget for ${unbudgeted.join(', ')}`);
  const only = (kinds: readonly PerfBudget['gate'][]): AnyCase[] =>
    cases.filter((each) =>
      each.budgetIds.every((id) => kinds.includes(gates.get(id) ?? 'counter')),
    );
  if (request.isReference) return cases;
  if (request.half !== undefined) return only(['ci-ratio']);
  const { filter } = request;
  if (filter === undefined) return only(['counter', 'ci-ratio']);
  // The cases that a milestone added for the reference machine.
  const ofMilestone = new Set(
    budgets
      .filter((b) => b.since.toLowerCase() === filter && b.gate === 'ref-machine')
      .map((b) => b.id),
  );
  const chosen = cases.filter((each) =>
    each.budgetIds.some((id) =>
      /^m\d+$/.test(filter) ? ofMilestone.has(id) : id.startsWith(filter),
    ),
  );
  if (chosen.length === 0)
    throw new Error(`bench: no case has a budget id starting with ${filter}`);
  return chosen;
}

/** Refuses a reference run on any machine but the reference machine. */
function assertReference(root: string, profile: HardwareProfile | null): void {
  const reference = loadReference(root);
  const refuse = (why: string): never => {
    throw new Error(`bench --ref: ${why} (docs/runbooks/reference-machine.md)`);
  };
  if (reference === null) refuse('the reference profile is not committed yet');
  else if (profile === null) refuse('this machine has no hardware profile; run the full probe');
  else if (profile.profileId !== reference.profileId) {
    refuse('this is not the reference machine: the profile ids differ');
  } else if ((cpus()[0]?.model.trim() ?? '').slice(0, 120) !== reference.cpu.model) {
    refuse('this is not the reference machine: the processor differs');
  }
}

function commitOf(root: string): string {
  try {
    return readCommit(root);
  } catch {
    return 'unknown';
  }
}

/** The fields of a result file that do not depend on the run's rows. */
function header(
  root: string,
  cases: readonly AnyCase[],
  profile: HardwareProfile | null,
  calibration: BenchResult['calibration'],
): Omit<BenchResult, 'results'> {
  const startedAtMs = Date.now();
  const commit = commitOf(root);
  const kernelSets = new Set(cases.map((each) => each.kernelSet).filter((set) => set !== 'none'));
  const runtimes = new Set(cases.map((each) => each.runtime));
  const hasElectron = cases.some((each) => each.runtime !== 'node');
  const [kernelSet = 'none'] = kernelSets;
  const [runtime = 'node'] = runtimes;
  return {
    kind: 'bench-result',
    schemaVersion: 1,
    runId: `${new Date(startedAtMs).toISOString().replace(/[-:.]/g, '')}-${commit.slice(0, 7)}`,
    commit,
    startedAtMs,
    hardwareProfileId: profile?.profileId ?? null,
    runtime: {
      name: runtimes.size === 1 ? runtime : 'node',
      node: process.versions.node,
      v8: process.versions.v8,
      electron: hasElectron
        ? packageVersion(join(root, 'packages', 'app', 'node_modules', 'electron'))
        : null,
    },
    kernelSet: kernelSets.size === 1 ? kernelSet : 'none',
    calibration,
  };
}

/** One half of a pair: the `ci-ratio` cases, run by the checkout's own command line. */
function half(checkout: string, file: string): BenchResult {
  const cli = join(checkout, 'packages', 'tools', 'src', 'cli.ts');
  const run = spawnSync(process.execPath, [cli, 'bench', '--half', file], {
    cwd: checkout,
    encoding: 'utf8',
    timeout: 900_000,
  });
  if (run.status !== 0)
    throw new Error(`bench --ratio: a half failed:\n${run.stdout}${run.stderr}`);
  return readResult(file);
}

/** The 10 alternating pairs: the rows of each side in the order of the pairs. */
function pairs(root: string, base: string): { head: BenchResult[]; base: BenchResult[] } {
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-ratio-'));
  const found = { head: [] as BenchResult[], base: [] as BenchResult[] };
  try {
    for (let pair = 0; pair < PAIRS; pair += 1) {
      console.log(`bench: pair ${String(pair + 1)} of ${String(PAIRS)}`);
      const sides = [
        ['base', base],
        ['head', root],
      ] as const;
      // The order swaps from pair to pair, so that a machine that slows down favours neither side.
      for (const [side, checkout] of pair % 2 === 0 ? sides : sides.toReversed()) {
        found[side].push(half(checkout, join(temporary, `${side}-${String(pair)}.json`)));
      }
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  return found;
}

/**
 * Runs the command.
 *
 * @returns Lines to print and the exit status.
 */
export async function runBench(
  root: string,
  args: readonly string[],
): Promise<{ readonly output: readonly string[]; readonly status: number }> {
  const request = parseArguments(args);
  const budgets = loadBudgets(root);
  let cases = choose(budgets, request);
  const profile = loadProfile(request.profile);
  if (request.isReference) assertReference(root, profile);

  const pack = request.pack === undefined ? null : resolve(request.pack);
  if (pack !== null && !existsSync(join(pack, 'manifest.json'))) {
    throw new Error(`bench --pack: no manifest.json in ${request.pack ?? ''}`);
  }
  const notes: string[] = [];
  const failures: string[] = [];
  const context: MeasureContext = {
    root,
    isReference: request.isReference,
    profile,
    cloud: request.cloud.flatMap((file) => loadProfile(file) ?? []),
    note: (line) => {
      notes.push(line);
    },
    fail: (what) => {
      failures.push(what.replaceAll(root, '<repository>').replaceAll(homedir(), '~'));
    },
    pack,
  };

  let base: string | undefined;
  if (request.ratio !== undefined) {
    const checkout = resolve(request.ratio);
    if (!existsSync(checkout)) throw new Error('bench --ratio: no such checkout');
    if (existsSync(join(checkout, HARNESS))) {
      base = checkout;
      // Their rows come from the pairs.
      const ratioIds = new Set(budgets.filter((b) => b.gate === 'ci-ratio').map((b) => b.id));
      cases = cases.filter((each) => !each.budgetIds.every((id) => ratioIds.has(id)));
    } else {
      notes.push('ci-ratio: not evaluated: the base has no benchmarks');
    }
  }

  const outcome = await runEach(cases, context);
  if (outcome.calibrations.length === 0) outcome.calibrations.push(calibrate());
  let runs: ReturnType<typeof pairs> | undefined;
  try {
    runs = base === undefined ? undefined : pairs(root, base);
  } catch (error) {
    context.fail(`ci-ratio pairs: ${reasonOf(error, root)}`);
  }
  const rows = [...outcome.rows, ...(runs?.head.flatMap((run) => run.results) ?? [])];
  const result: BenchResult = {
    ...header(root, cases, profile, medianCalibration(outcome.calibrations)),
    results: rows,
  };
  const name = `${RESULTS_DIR}/${result.runId}.json`;
  const file = request.half ?? join(root, name);
  writeResult(file, result);
  if (failures.length > 0) {
    writeFileSync(file.replace(/\.json$/, '.failures.txt'), `${failures.join('\n\n')}\n`);
  }
  const [first] = runs?.base ?? [];
  if (runs !== undefined && first !== undefined) {
    writeResult(baseFileOf(file), { ...first, results: runs.base.flatMap((run) => run.results) });
  }

  const table = rows.map(
    (row) =>
      `| ${row.budgetId} | ${formatValue(row.value, row.unit)} | ${String(row.processRuns)} | ${String(row.samples)} |`,
  );
  const { arithmeticNsPerOp, memoryWalkNsPerOp } = result.calibration;
  return {
    output: [
      '',
      '| id | value | processes | samples |',
      '| --- | ---: | ---: | ---: |',
      ...table,
      '',
      ...notes,
      `calibration: arithmetic ${arithmeticNsPerOp.toFixed(3)} ns, memory walk ${memoryWalkNsPerOp.toFixed(3)} ns`,
      ...(request.half === undefined ? [`bench: written to ${name}`] : []),
      ...(failures.length === 0
        ? []
        : [
            '',
            `bench: FAILED, ${String(failures.length)} recorded beside the result file:`,
            ...failures,
          ]),
    ],
    status: failures.length === 0 ? 0 : 1,
  };
}
