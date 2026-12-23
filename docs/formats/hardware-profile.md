# Format: hardware profile (version 1)

The record of one machine's measured capabilities: processor, memory, shared-memory ceilings, graphics, worker scaling and kernel loop speeds. The hardware probe writes it and the benchmark gate and the diagnostics export read it.

| | |
|---|---|
| File | `<userData>/hardware-profile.json`; copies for reference machines under `packages/tools/src/bench/baselines/` |
| `kind`, `schemaVersion` | `hardware-profile`, `1` |
| Schema | [`HardwareProfile`](../../packages/domain/src/schemas/hardware-profile.ts) (the one definition) |
| Plan | [M0 plan 3.1](../plans/M00-foundations.md) |
| Written by | The hardware probe (M00-T22); the WebGPU part by the GPU probe worker (M00-T24) |
| Read by | `pnpm tools probe:report`, `pnpm bench` and the gate (to name the machine), the diagnostics export |

## Rules

- Every object is strict: an unknown field is refused, and so is any `schemaVersion` other than `1`. A newer version is never read as an older one.
- The profile holds hardware names and no user name, host name or path (STD-LOG-02).
- `profileId` is the SHA-256 of the canonical text of `cpu`, `memory.totalBytes`, `os`, `graphics` and `runtime`, as 64 lower-case hexadecimal characters. That canonical text is the JSON of `{ cpu, graphics, memory: { totalBytes }, os, runtime }` with the keys of every object sorted and no white space. Two probes of the same machine give the same id.
- The file is never digested, so `capturedAtMs` is wall-clock time and measured times may carry fractions of a millisecond. Counts and sizes are integers.
- `webgpu` and `sustained` are unions on `status`. A software WebGPU adapter is `unavailable` with reason `software-adapter`. A finished sustained run has exactly 30 windows of 10 s; its operation is one round of the four kernel loops (`SUSTAINED_ROUND` of `@miltiadis/sim/probe-loops`).
- `cpu.physicalCores` is `null` on Windows at M0; the worker scaling knee stands in for it.
- `startup.coldFirstMapFrameMs` is the time to the first map frame of the start in which the probe ran. `startup.secondMs` and `thirdMs` are `null` at M0: the application does not start itself. Spike S-13 measured three starts with one profile from outside at M0; its medians are in [ADR-0041](../decisions/0041-answers-of-the-spikes-deleted-after-m0.md). No check measures them now.
- Text form (all files of section 3): UTF-8 without a byte-order mark, LF line ends, keys in sorted order.

## Fields

Each field has its meaning and unit in its description inside the schema. Export them with `z.toJSONSchema(HardwareProfile)` from `zod`; the test `formats.test.ts` proves that every field has one.

## Changing the format

Any change to the schema's `schemaVersion` is an owner decision (`packages/domain/AGENTS.md`). A change that keeps version 1 must still accept every file already written.
