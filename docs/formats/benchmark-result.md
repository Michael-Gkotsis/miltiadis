# Format: benchmark result (version 1)

The outcome of one run of the benchmark harness: the machine and runtime, two calibration numbers, and one result per budget measured.

| | |
|---|---|
| File | `bench-results/<runId>.json` (not committed); a baseline is copied to `packages/tools/src/bench/baselines/<milestone>.<machine>.json` (committed) |
| `kind`, `schemaVersion` | `bench-result`, `1` |
| Schema | [`BenchResult`](../../packages/domain/src/schemas/bench.ts) |
| Plan | [M0 plan 3.3](../plans/M00-foundations.md) |
| Written by | `pnpm bench` (M00-T25) |
| Read by | `pnpm bench:gate`, which compares a run with a baseline |

## Rules

- Strict objects; a `schemaVersion` other than `1` is refused.
- `hardwareProfileId` is the `profileId` of the machine's [hardware profile](hardware-profile.md), or `null` for a run without one.
- Each result names its budget by `budgetId`. `value` is the median of medians over `processRuns` processes (PERF-MSR-01).
- `checksum` is the harness's check that the measured code computed the right output, as a SHA-256, or `null` where a case has none.
- `counters` are exact operation counts (PERF-MSR-03) and default to none; the gate compares them for equality.
- The file is never digested, so the start time is wall clock and values may be fractions.
- A ratio run (`pnpm bench --ratio`) has 10 rows per `ci-ratio` budget, one per pair and in pair order, and writes the base checkout's rows as a second result file, `<runId>.base.json`, which `bench:gate` reads beside it.
- Text form: UTF-8 without a byte-order mark, LF line ends, keys in sorted order.

## Fields

See the descriptions in the schema (`z.toJSONSchema(BenchResult)`).
