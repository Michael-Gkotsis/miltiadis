# Format: budget file (version 1)

The list of performance budgets: what is measured, the limit, and how the gate compares a result with it. It is the single source of budgets (PERF-MSR-09); the tables in the performance document are generated from it from M1.

| | |
|---|---|
| File | `packages/tools/src/bench/budgets.json` (committed; created by M00-T25) |
| `kind`, `schemaVersion` | `perf-budgets`, `1` |
| Schema | [`BudgetFile`](../../packages/domain/src/schemas/bench.ts) with [`PerfBudget`](../../packages/domain/src/schemas/bench.ts) |
| Plan | [M0 plan 3.2](../plans/M00-foundations.md) |
| Written by | People, in a pull request; a change to a budget or a gate threshold is an owner decision |
| Read by | The benchmark harness and `bench:gate`; the comment-tag rule that checks `PERF:` tags |

## Rules

- Strict objects; a `schemaVersion` other than `1` is refused.
- `id` is dotted lower case, for example `app.cold-start.first-map-frame`; `since` is a milestone such as `M0`.
- `budget` is `null` for a number that is recorded and has no absolute limit yet.
- `compare` says which side passes: `max` (value at most budget), `min` (at least), `eq` (counters, which must be exact).
- `regress` defaults to `0.15` (15 percent, the build plan's limit) and `patterns` to an empty list, so a file may omit them.
- `basis` is the `[F]`, `[A]` or `[E]` label of the performance plan: fact, arithmetic or estimate.
- Text form: UTF-8 without a byte-order mark, LF line ends, keys in sorted order.

## Fields

See the descriptions in the schema (`z.toJSONSchema(BudgetFile)`).
