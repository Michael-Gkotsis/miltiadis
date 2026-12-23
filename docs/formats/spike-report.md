# Format: spike report (version 1)

The result of the M0 spikes on one system: for each spike its outcome against the criterion, the numbers it recorded and a short note. A second, hand-written document states the decision taken for every fallback.

| | |
|---|---|
| File | `docs/spikes/M0-spike-report.<system>.json`, where `<system>` is `win32` or `linux` |
| `kind`, `schemaVersion` | `spike-report`, `1` |
| Schema | [`SpikeReport`](../../packages/domain/src/schemas/spike-report.ts) |
| Plan | [M0 plan 3.10](../plans/M00-foundations.md) and 10.4 |
| Written by | `pnpm spike <id>` and the spike suite (M00-T13 onwards), on each system |
| Read by | The people deciding on fallbacks at stop A; the decision records |

## Rules

- Strict objects; a `schemaVersion` other than `1` is refused.
- `spikes[].id` is `S-` and two digits. `outcome` is `pass`, `fail`, `fallback-taken` or `not-run`; a fallback taken is recorded in a decision record.
- `measured` holds numbers, booleans and short strings by name; `note` is at most 400 characters.
- `runtime` has the same shape as the `runtime` of the [hardware profile](hardware-profile.md).
- Text form: UTF-8 without a byte-order mark, LF line ends, keys in sorted order.
- After M0 only the platform canaries ([ADR-0041](../decisions/0041-answers-of-the-spikes-deleted-after-m0.md)) write records. A run replaces the record of its own canary, keeps the others and sets `commit` and `runtime` to its own. The two committed files are the history of M0, so those changes are not committed.

## Fields

See the descriptions in the schema (`z.toJSONSchema(SpikeReport)`).
