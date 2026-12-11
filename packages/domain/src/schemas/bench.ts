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
import { z } from 'zod';
import { EpochMs, Sha256Hex } from './primitives.ts';

/** One budget: what is measured, the limit, and how the gate compares. */
export const PerfBudget = z.strictObject({
  id: z
    .string()
    .regex(/^[a-z0-9]+(\.[a-z0-9-]+)+$/)
    .describe('Dotted id such as app.cold-start.first-map-frame.'),
  fixture: z.string().describe('The input the case runs on, such as empty-map or sha256-64k.'),
  metric: z.string().describe('What the number measures: ms, bytes, blocks, mb_per_s.'),
  stat: z
    .enum(['value', 'p50', 'p95', 'p99', 'max', 'min'])
    .describe('Which statistic of the samples the budget limits.'),
  budget: z
    .number()
    .nullable()
    .describe('The limit; null means recorded only, with no absolute limit yet.'),
  unit: z.string().describe('Unit of the budget and of the result.'),
  gate: z
    .enum(['ref-machine', 'ci-ratio', 'counter'])
    .describe(
      'How the gate checks it: on the reference machine, as a ratio on CI, or as a counter.',
    ),
  compare: z
    .enum(['max', 'min', 'eq'])
    .describe('max: value at most budget; min: value at least budget; eq: counters.'),
  regress: z
    .number()
    .min(0)
    .max(1)
    .default(0.15)
    .describe('Allowed regression against the baseline, as a fraction; 0.15 is 15 percent.'),
  since: z
    .string()
    .regex(/^M\d{1,2}$/)
    .describe('The milestone that added the budget, such as M0.'),
  patterns: z
    .array(z.string())
    .default([])
    .describe('Performance pattern ids the budget protects, such as PERF-BLD-02.'),
  basis: z
    .enum(['fact', 'arithmetic', 'estimate'])
    .describe('Where the number comes from: the [F], [A] or [E] label of the performance plan.'),
});

/** The budget file, version 1. */
export const BudgetFile = z.strictObject({
  kind: z.literal('perf-budgets').describe('File kind; always perf-budgets.'),
  schemaVersion: z.literal(1).describe('Format version; this schema reads only 1.'),
  budgets: z.array(PerfBudget).describe('Every budget, one entry each.'),
});

/** The benchmark result file, version 1. */
export const BenchResult = z.strictObject({
  kind: z.literal('bench-result').describe('File kind; always bench-result.'),
  schemaVersion: z.literal(1).describe('Format version; this schema reads only 1.'),
  runId: z.string().describe('Id of the harness run; also the file name.'),
  commit: z.string().describe('Source commit that was measured.'),
  startedAtMs: EpochMs.describe('When the run started, wall clock.'),
  hardwareProfileId: Sha256Hex.nullable().describe(
    'profileId of the hardware profile of the machine; null on shared CI runners.',
  ),
  runtime: z
    .strictObject({
      name: z
        .enum(['node', 'electron-renderer', 'electron-utility'])
        .describe('The runtime the cases ran in.'),
      node: z.string().describe('Node.js version.'),
      v8: z.string().describe('V8 version.'),
      electron: z.string().nullable().describe('Electron version; null under plain Node.'),
    })
    .describe('The runtime of the run.'),
  kernelSet: z
    .enum(['ts', 'wasm', 'none'])
    .describe('Which kernels the cases used: TypeScript, Wasm, or none.'),
  calibration: z
    .strictObject({
      arithmeticNsPerOp: z.number().describe('Cost of one arithmetic operation, in nanoseconds.'),
      memoryWalkNsPerOp: z.number().describe('Cost of one memory-walk step, in nanoseconds.'),
    })
    .describe('The two calibration loops, measured in the same process as the cases.'),
  results: z
    .array(
      z.strictObject({
        budgetId: z.string().describe('The id of the budget this result is for.'),
        value: z.number().describe('The measured value, in the unit of the result.'),
        unit: z.string().describe('Unit of the value.'),
        samples: z.number().int().describe('Number of samples behind the value.'),
        processRuns: z
          .number()
          .int()
          .describe('Median of medians over this many processes (PERF-MSR-01).'),
        checksum: Sha256Hex.nullable().describe(
          'The output folded into a checksum, asserted by the harness; null when there is none.',
        ),
        counters: z
          .record(z.string(), z.number().int())
          .default({})
          .describe('Exact operation counts by name (PERF-MSR-03).'),
      }),
    )
    .describe('One entry per budget measured.'),
});

/** A parsed budget. */
export type PerfBudget = z.infer<typeof PerfBudget>;
/** A parsed budget file. */
export type BudgetFile = z.infer<typeof BudgetFile>;
/** A parsed benchmark result file. */
export type BenchResult = z.infer<typeof BenchResult>;
