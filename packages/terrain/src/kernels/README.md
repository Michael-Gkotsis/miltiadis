# Kernels

The calculations that run millions of times: in Rust as one WebAssembly module, and once more in TypeScript. Both give the same bytes.

| File | Holds |
|---|---|
| `load.ts` | Compiling the module; one worker's block of the shared memory |
| `kernel-set.ts`, `ts/kernel-set.ts` | The two sets behind one interface |
| `fallback.ts` | `attachKernels`: the module while it works, TypeScript when it cannot start, fails its self-test or traps three times |
| `self-test.ts`, `self-test-tiles.ts` | What every worker checks before its first job |
| `regions.ts`, `capture.ts` | What a call reads and writes; [captures](../../../../docs/formats/kernel-capture-v1.md) of calls |
| `ts/` | The TypeScript twins, on plain arrays |

## Adding a kernel

1. Its record of parameters: `packages/domain/src/layout/terrain-regions.layout.ts`, then `pnpm tools layout:gen`.
2. Its vectors: a generator in `crates/kernels-check/gen/` that shares no code with either kernel.
3. Rust: the calculation in `crates/tk-core/src/`, the export in `crates/kernels-wasm/src/exports.rs`, a line in `abi.json`, a counter.
4. TypeScript: the twin in `ts/`, and the call in `ts/kernel-set.ts` with the same refusals.
5. `kernel-set.ts`, `regions.ts`, a case in `self-test-tiles.ts`, then `pnpm tools kernel:captures`, and the replay in `crates/kernels-check/tests/replay.rs`.
6. Its three files in `packages/tools/src/kernels/triplet-check.ts`, and a benchmark in `packages/tools/src/bench/cases/`.

A change of a kernel touches the Rust, the TypeScript and a vector together (`pnpm tools kernel:triplets`, a step of `pnpm check`). When the answers stay the same, such as after a change for speed, one commit of the branch says so on a line of its own: `Kernel-Behaviour: unchanged`.
