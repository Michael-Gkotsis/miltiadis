/**
 * The budget file and the benchmark result file, version 1 (M0 plan 3.2 and 3.3;
 * `docs/formats/budget-file.md`, `docs/formats/benchmark-result.md`).
 *
 * @remarks
 * Owns: `PerfBudget`, `BudgetFile` (`packages/tools/src/bench/budgets.json`, the single source of
 * budgets, PERF-MSR-09) and `BenchResult` (`bench-results/<runId>.json`, and the committed baselines).
 * Does not own: the harness, the gate or the statistics (`packages/tools`, M00-T25).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Benchmark files are never digested, so measured times may be fractions of a millisecond and the
 * start time is wall clock. Every field carries a description (STD-CMT-21).
 *
 * @see docs/plans/M00-foundations.md sections 3.2, 3.3 and 4.8
 */
import * as z from 'zod/mini';
import { EpochMs, Sha256Hex } from './primitives.ts';

/** One budget: what is measured, the limit, and how the gate compares. */
export const PerfBudget = z.strictObject({
  id: z
    .string()
    .check(
      z.regex(/^[a-z0-9]+(\.[a-z0-9-]+)+$/),
      z.describe('Dotted id such as app.cold-start.first-map-frame.'),
    ),
  fixture: z
    .string()
    .check(z.describe('The input the case runs on, such as empty-map or sha256-64k.')),
  metric: z.string().check(z.describe('What the number measures: ms, bytes, blocks, mb_per_s.')),
  stat: z
    .enum(['value', 'p50', 'p95', 'p99', 'max', 'min'])
    .check(z.describe('Which statistic of the samples the budget limits.')),
  budget: z
    .nullable(z.number())
    .check(z.describe('The limit; null means recorded only, with no absolute limit yet.')),
  unit: z.string().check(z.describe('Unit of the budget and of the result.')),
  gate: z
    .enum(['ref-machine', 'ci-ratio', 'counter'])
    .check(
      z.describe(
        'How the gate checks it: on the reference machine, as a ratio against a base, or as a counter.',
      ),
    ),
  compare: z
    .enum(['max', 'min', 'eq'])
    .check(z.describe('max: value at most budget; min: value at least budget; eq: counters.')),
  regress: z
    ._default(z.number().check(z.gte(0), z.lte(1)), 0.15)
    .check(
      z.describe('Allowed regression against the baseline, as a fraction; 0.15 is 15 percent.'),
    ),
  since: z
    .string()
    .check(z.regex(/^M\d{1,2}$/), z.describe('The milestone that added the budget, such as M0.')),
  patterns: z
    ._default(z.array(z.string()), [])
    .check(z.describe('Performance pattern ids the budget protects, such as PERF-BLD-02.')),
  basis: z
    .enum(['fact', 'arithmetic', 'estimate'])
    .check(
      z.describe('Where the number comes from: the [F], [A] or [E] label of the performance plan.'),
    ),
});

/** The budget file, version 1. */
export const BudgetFile = z.strictObject({
  kind: z.literal('perf-budgets').check(z.describe('File kind; always perf-budgets.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  budgets: z.array(PerfBudget).check(z.describe('Every budget, one entry each.')),
});

/** The benchmark result file, version 1. */
export const BenchResult = z.strictObject({
  kind: z.literal('bench-result').check(z.describe('File kind; always bench-result.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  runId: z.string().check(z.describe('Id of the harness run; also the file name.')),
  commit: z.string().check(z.describe('Source commit that was measured.')),
  startedAtMs: EpochMs.check(z.describe('When the run started, wall clock.')),
  hardwareProfileId: z
    .nullable(Sha256Hex)
    .check(
      z.describe('profileId of the hardware profile of the machine; null for a run without one.'),
    ),
  runtime: z
    .strictObject({
      name: z
        .enum(['node', 'electron-renderer', 'electron-utility'])
        .check(z.describe('The runtime the cases ran in.')),
      node: z.string().check(z.describe('Node.js version.')),
      v8: z.string().check(z.describe('V8 version.')),
      electron: z
        .nullable(z.string())
        .check(z.describe('Electron version; null under plain Node.')),
    })
    .check(z.describe('The runtime of the run.')),
  kernelSet: z
    .enum(['ts', 'wasm', 'none'])
    .check(z.describe('Which kernels the cases used: TypeScript, Wasm, or none.')),
  calibration: z
    .strictObject({
      arithmeticNsPerOp: z
        .number()
        .check(z.describe('Cost of one arithmetic operation, in nanoseconds.')),
      memoryWalkNsPerOp: z
        .number()
        .check(z.describe('Cost of one memory-walk step, in nanoseconds.')),
    })
    .check(z.describe('The two calibration loops, measured in the same process as the cases.')),
  results: z
    .array(
      z.strictObject({
        budgetId: z.string().check(z.describe('The id of the budget this result is for.')),
        value: z.number().check(z.describe('The measured value, in the unit of the result.')),
        unit: z.string().check(z.describe('Unit of the value.')),
        samples: z.number().check(z.int(), z.describe('Number of samples behind the value.')),
        processRuns: z
          .number()
          .check(z.int(), z.describe('Median of medians over this many processes (PERF-MSR-01).')),
        checksum: z
          .nullable(Sha256Hex)
          .check(
            z.describe(
              'The output folded into a checksum, asserted by the harness; null when there is none.',
            ),
          ),
        counters: z
          ._default(z.record(z.string(), z.number().check(z.int())), {})
          .check(z.describe('Exact operation counts by name (PERF-MSR-03).')),
      }),
    )
    .check(z.describe('One entry per budget measured.')),
});

/** A parsed budget. */
export type PerfBudget = z.infer<typeof PerfBudget>;
/** A parsed budget file. */
export type BudgetFile = z.infer<typeof BudgetFile>;
/** A parsed benchmark result file. */
export type BenchResult = z.infer<typeof BenchResult>;
