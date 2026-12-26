/**
 * `pnpm tools mutation`: Stryker on `domain`, the score of each hot path, and the tests that look
 * redundant (`test-strategy.md` Rule 5, section 4 and change C3; STD-TEST-08).
 *
 * @remarks
 * Owns: Stryker's options, reading its report, the gate on hot paths and the redundancy list.
 * Does not own: which folders are a hot path (`hotPaths` of `tests/budget.json`), the tests, or the
 * judgement on a listed test: the reviewer of a milestone close merges it, deletes it or says why it
 * stays.
 * Runs in: Node 24 and 26 only. Stryker works on a copy below `target/`, which it removes.
 *
 * The options are given here and not in a file in the root, because Stryker would read such a file
 * in every run by itself. No reporter sends anything: the `dashboard` reporter, the one that does, is
 * never named.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readTestBudget } from './test-budget.ts';

/** A hot path below this fails; 80 is the target (STD-TEST-08). */
const FAIL_UNDER = 70;
const TARGET = 80;
/** Of one run of Stryker, so that one that hangs ends. */
const TIMEOUT_MS = 600_000;

/** The files of `domain` in parts, because Stryker takes over 10 minutes for all of them at once. */
const PARTS: readonly (readonly string[])[] = [
  // All that no part below names, so a new folder is never left out.
  [
    'packages/domain/src/**/*.ts',
    '!packages/domain/src/{geo,det-math,hash,tiles,exchange,georef,print}/**',
  ],
  ['packages/domain/src/{det-math,hash}/**/*.ts'],
  ['packages/domain/src/{tiles,exchange,georef,print}/**/*.ts'],
  ['packages/domain/src/geo/**/*.ts', '!packages/domain/src/geo/magnetic/**'],
  ['packages/domain/src/geo/magnetic/**/*.ts'],
];

interface Mutant {
  readonly mutatorName: string;
  readonly status: string;
  readonly coveredBy?: readonly string[];
  readonly location: { readonly start: { readonly line: number } };
}

/** The part of a mutation-testing report (schema 1) that is read here. */
export interface MutationReport {
  readonly files: Readonly<Record<string, { readonly mutants: readonly Mutant[] }>>;
  readonly testFiles?: Readonly<
    Record<string, { readonly tests: readonly { readonly id: string; readonly name: string }[] }>
  >;
}

/** What one Stryker run is given. */
interface MutationRun {
  /** The files to mutate, as Stryker's patterns. */
  readonly mutate: readonly string[];
  readonly vitestConfig: string;
  /** The folder whose tests run. */
  readonly testFolder: string;
}

/** Runs Stryker from the repository root and returns its report. */
function runStryker(root: string, run: MutationRun): MutationReport {
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-mutation-'));
  try {
    const report = join(temporary, 'report.json');
    const config = join(temporary, 'stryker.config.json');
    const options = {
      testRunner: 'vitest',
      plugins: ['@stryker-mutator/vitest-runner'],
      vitest: { configFile: run.vitestConfig, dir: run.testFolder },
      mutate: run.mutate,
      // A test of `domain` reads the format page; without it a run under CI fails.
      ignorePatterns: [
        '/.git',
        '/target',
        '/vendor',
        '/docs/*',
        '!/docs/formats',
        '/packages/app/out',
      ],
      reporters: ['json'],
      jsonReporter: { fileName: report },
      tempDirName: 'target/stryker',
      fileLogLevel: 'off',
      logLevel: 'warn',
    };
    writeFileSync(config, JSON.stringify(options));
    const found = createRequire(join(root, 'package.json')).resolve(
      '@stryker-mutator/core/package.json',
    );
    const cli = join(dirname(found), 'bin', 'stryker.js');
    const { status } = spawnSync(process.execPath, [cli, 'run', config], {
      cwd: root,
      env: { ...process.env, MILTIADIS_MUTATION: 'true' }, // `vitest.config.ts` then leaves the digests out
      stdio: ['ignore', 'inherit', 'inherit'],
      timeout: TIMEOUT_MS,
    });
    if (status !== 0) throw new Error('mutation: Stryker failed or took over 10 minutes');
    // SAFETY: Stryker's JSON reporter writes this shape.
    return JSON.parse(readFileSync(report, 'utf8')) as MutationReport;
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const isDetected = ({ status }: Mutant): boolean => status === 'Killed' || status === 'Timeout';
const isCounted = ({ status }: Mutant): boolean =>
  isDetected({ status } as Mutant) || status === 'Survived' || status === 'NoCoverage';

/** One report of several runs over different files. Each run numbers the tests anew, so names replace the ids. */
export function mergeReports(reports: readonly MutationReport[]): MutationReport {
  const files: Record<string, { mutants: Mutant[] }> = {};
  const testFiles: Record<string, { tests: { id: string; name: string }[] }> = {};
  for (const report of reports) {
    const names = new Map<string, string>();
    for (const [file, { tests }] of Object.entries(report.testFiles ?? {})) {
      const named = tests.map(({ id, name }) => {
        names.set(id, `${file} ${name}`);
        return { id: `${file} ${name}`, name };
      });
      testFiles[file] ??= { tests: named }; // every run has the same tests
    }
    for (const [file, { mutants }] of Object.entries(report.files)) {
      files[file] = {
        mutants: mutants.map((mutant) => ({
          ...mutant,
          coveredBy: (mutant.coveredBy ?? []).map((id) => names.get(id) ?? id),
        })),
      };
    }
  }
  return { files, testFiles };
}

/** The share of the valid mutants below the folders that a test detected, in percent. */
export function scoreOf(report: MutationReport, folders: readonly string[]): number {
  const mutants = Object.entries(report.files)
    .filter(([file]) => folders.some((folder) => file.startsWith(folder)))
    .flatMap(([, file]) => file.mutants)
    .filter(isCounted);
  return (100 * mutants.filter(isDetected).length) / mutants.length;
}

/** Of the tests in `folder`: those that reach no mutant, and groups that reach the same mutants. */
export function redundantTests(
  report: MutationReport,
  folder: string,
): {
  readonly reachNothing: readonly string[];
  readonly alike: readonly (readonly string[])[];
} {
  const reached = new Map<string, string[]>();
  for (const [file, { mutants }] of Object.entries(report.files)) {
    mutants.forEach(({ coveredBy = [] }, index) => {
      for (const id of coveredBy)
        reached.set(id, [...(reached.get(id) ?? []), `${file}#${String(index)}`]);
    });
  }
  const reachNothing: string[] = [];
  const groups = new Map<string, string[]>();
  const own = Object.entries(report.testFiles ?? {})
    // A type test runs in the compiler and never meets a mutant.
    .filter(([file]) => file.startsWith(folder) && !file.endsWith('.type.test.ts'))
    .flatMap(([, { tests }]) => tests);
  for (const { id, name } of own) {
    const key = reached.get(id)?.join('\n');
    if (key === undefined) reachNothing.push(name);
    else groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  return { reachNothing, alike: [...groups.values()].filter((names) => names.length > 1) };
}

/**
 * Runs the command.
 *
 * @returns Lines to print and the exit status.
 */
export function runMutation(root: string): {
  readonly output: readonly string[];
  readonly status: number;
} {
  const started = performance.now();
  const reports = PARTS.map((part) =>
    runStryker(root, {
      mutate: [
        ...part,
        '!packages/domain/src/**/*.test.ts',
        // Descriptions and limits of file formats, which their own format tests hold.
        '!packages/domain/src/schemas/**',
        '!packages/domain/src/testing/**',
      ],
      vitestConfig: 'vitest.config.ts',
      testFolder: 'packages/domain',
    }),
  );
  const report = mergeReports(reports);
  const seconds = Math.round((performance.now() - started) / 1000);
  const output = ['| file | mutants | not detected | score |', '| --- | ---: | ---: | ---: |'];
  for (const [file, { mutants }] of Object.entries(report.files)) {
    const counted = mutants.filter(isCounted);
    const missed = counted.filter((mutant) => !isDetected(mutant)).length;
    if (counted.length > 0) {
      output.push(
        `| ${file} | ${String(counted.length)} | ${String(missed)} | ${scoreOf(report, [file]).toFixed(0)} % |`,
      );
    }
  }
  let status = 0;
  output.push('');
  for (const [name, folders] of Object.entries(readTestBudget(root).hotPaths)) {
    const score = scoreOf(report, folders);
    // A path without a mutant has no score, which is not a pass.
    const isLow = !(score >= FAIL_UNDER);
    if (isLow) status = 1;
    output.push(
      `mutation: hot:${name} ${score.toFixed(1)} %, target ${String(TARGET)} %: ${isLow ? `FAILED, under ${String(FAIL_UNDER)} %` : 'ok'}`,
    );
  }
  const { reachNothing, alike } = redundantTests(report, 'packages/domain/');
  output.push(
    ...reachNothing.map(
      (name) =>
        `note: reaches no mutated file (the schemas and the test helpers are not mutated): ${name}`,
    ),
    ...alike.map((names) => `note: reach the same mutants: ${names.join(' = ')}`),
    `mutation: ${String(seconds)} s`,
  );
  return { output, status };
}
