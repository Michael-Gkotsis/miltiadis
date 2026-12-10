# R4: Rust and WebAssembly kernels, the optional GPU path, and the improvement hunt

Second-round research for the per-milestone technical plans. Written 9 December 2026. It builds on `build-plan/00-overview.md`, `01-milestones.md`, `03-performance.md`, `R2-performance-patterns.md` and `R3-simulation-architecture.md`, and cites their ids instead of repeating them. No repository exists and none was created; probes were throwaway files in `/tmp`.

## 0. How to read this file

**Decisions this file takes as requirements** (owner, after round 1): hot kernels are written in Rust and compiled to WebAssembly from their first milestone, with a TypeScript reference for parity; the CPU must meet every budget alone and the GPU (WebGPU) is an optional, user-toggled bonus for display-only analysis; flyweight where optimal; find more choices that only improve the outcome.

**Evidence labels.**

- **[F]** Read today from a primary source (section 16). Some pages were stored copies a few days to weeks old.
- **[P]** Probe run today: 4-core cloud VM, Linux, Node 22.23.5 (V8 12.4), Rust 1.97.0 stable (the toolchain installed on the VM, not the current 1.100.1), target `wasm32-unknown-unknown`, `opt-level=3`, fat LTO, no `wasm-opt`. Not Electron 45, not Node 24, not Windows, not the owner's hardware. Ratios are more trustworthy than absolute times.
- **[A]** My arithmetic, shown.
- **[E]** Estimate or engineering judgement, to be confirmed by benchmark.
- **[U]** Prior knowledge I could not re-check today.

**Ids.** `WASM-xx` toolchain, integration, determinism, kernel choice, effort, executable. `GPU-xx` the optional WebGPU path. `IMP-xx` improvement candidates with a verdict: ADOPT, ADOPT LATER (with milestone) or REJECT.

---

## 1. The owner's two questions, answered plainly

### "If WebAssembly with Rust can help, how hard will it be to use where it matters?"

**It helps, by a useful but not dramatic amount, and it is moderately hard once and easy afterwards.**

- **How much it helps.** In today's probe the same algorithm in Rust/WebAssembly against well-tuned JavaScript was 1.2 to 1.4 times faster on sight lines, viewsheds and route search, and 2.4 to 3 times faster on per-cell layers (slope bands, cost tiles) [P]. Every result was byte-identical to the TypeScript version on the first attempt [P]. The second gain is steadiness: WebAssembly does not fall off a fast path the way JavaScript can. Rust does **not** close the large gap in dense visibility (140 to 440 times over budget in `03-performance.md` section 2.2). That gap still closes by checking fewer pairs (R2, PERF-SPA-03 to 05). Rust makes each remaining check about a third cheaper.
- **What is hard, once.** About one working week of set-up [E]: the Rust toolchain in the build and in CI on Windows and Linux; a small memory layout shared by both languages; loading one `.wasm` file in the app, in Node and in tests; and a parity test harness. Today's probe found one real trap (each worker needs its own stack inside the shared memory, section 6, WASM-13) and one toolchain wrinkle (a build flag that stable Rust accepts with a warning, WASM-05). Both have known answers.
- **What it costs afterwards.** Each kernel exists twice: a fast one in Rust and a simple, slow one in TypeScript that acts as the referee. Three of those simple versions were already in the plan as test oracles. Extra effort: roughly 20 to 25 % on M2, 10 to 15 % on M5 and M8, and 3 to 5 % of the whole project [E]. A contributor without Rust installed can still run the whole app on the TypeScript kernels, only slower.
- **Where it matters, and where it does not.** Rust for the terrain walks, the per-cell layers, route search and the per-tick visibility service. TypeScript for the simulation's orchestration, the model modules, movement, statistics and the user interface. Section 2 has the table.

### "Will this affect the executable?"

**Barely.** The kernels ship as one data file of about 0.1 to 0.3 MB [E] next to an Electron runtime that is 124 MB (Linux) to 159 MB (Windows) zipped before any of our code [F]. It is the same file on Windows and Linux. It is not a native module: nothing is compiled per platform, nothing new has to be code-signed, nothing has to be rebuilt when Electron is upgraded, and the installed machine needs no Rust. Start-up cost is a few milliseconds [P, E]. Memory use does not change, because the kernels work inside the terrain and entity buffers the plan already allocates. The optional GPU path adds nothing to the installer either: WebGPU is already inside Chromium, and our shaders are a few kilobytes of text. Only the **build machine** changes: it needs the pinned Rust toolchain.

---

## 2. Kernel language at first release (recommendation)

Speed-up ranges are against tuned TypeScript on one thread. [P] rows come from today's probe; [E] rows are estimates.

| Kernel | Language at first release | Milestone | Speed-up | Reason | What the TypeScript reference is used for |
|---|---|---|---|---|---|
| Point line of sight, single and batch | Rust/Wasm | M2 | 1.1 to 1.4 [P] | Shares its ray walker with viewshed and the visibility service; steady timing | Oracle in unit and property tests; parity fuzz; fallback kernel |
| Viewshed R2 by sectors | Rust/Wasm | M2 | 1.2 to 1.4 scalar [P]; up to 2 with SIMD across rays [E] | Largest interactive kernel | Parity on small radii; fallback |
| Viewshed R3 (reference quality, products) | Rust/Wasm for products; TypeScript as oracle | M2 | 1.2 to 1.4 [E from P] | Same ray walker, so nearly free | The accuracy oracle the plan already requires (M2 work package 6) |
| Slope and slope band | Rust/Wasm, integer SIMD | M2 | 1.1 to 1.2 scalar, 2.4 with `simd128` [P] | Regular per-cell loop; auto-vectorises | Parity; fallback |
| Tile decode: undo predictor, inflate into the arena slot | Rust/Wasm | M2 | not measured [E: 1.5 to 3 on the predictor] | Writes straight into shared memory; same code in the pack builder | Parity on encode and decode round trip |
| Max pyramid build | Rust/Wasm (also run by `tools` in Node) | M2 | 2 to 3 [E] | Per-cell loop; builder and app share one implementation | Parity |
| Cost-tile derivation | Rust/Wasm | M5 | 3.0 [P] | Table lookups over bytes | Parity; fallback |
| A* route search (two-pass, 16 neighbours) | Rust/Wasm | M5 | 1.25 to 1.3 [P] | Modest gain; the toolchain exists by then and search state lives in the arena | A plain full-resolution search: the oracle M5 already needs for "two-pass stays near full search" |
| Exposure from N observers | Rust/Wasm | M5 | as viewshed | It is viewshed plus an integer accumulate | Parity |
| Visibility service per tick: grids, team cull, pair table, batch sight lines | Rust/Wasm, one call per tick | M8 | 1.2 to 1.5 [E] | Highest risk in the plan (risk 1); one boundary crossing per tick | The every-tick, every-pair reference that PA-6 already requires for measuring the schedule's loss |
| Counter-based random numbers (Threefry-4x32-20) | Both, each used by callers in its own language | M8 | 1.8 to 2.0 batch fill [P] | Scattered single draws stay in TypeScript; batch fills run in Rust | Both are checked against the same known answers (R3, SIM-RNG-01) |
| Sim tick orchestration, schedule, commands, effects | TypeScript | M7, M8 | about 1.0 [E] | Small data; owner-supplied model modules; easiest to debug | It is the implementation |
| Movement integration | TypeScript | M7, M8 | about 1.0 [E] | 1,000 entities cost microseconds (R2, PERF-DOD-01) | It is the implementation |
| Perception, rules, adjudication modules | TypeScript | M8 to M11 | none | Model content and auditability matter more than speed | It is the implementation |
| Track encode and decode | TypeScript plus native zlib in Node | M8, M12 | none | 63 x 1,000 additions per scrub [A, plan]; compression is native already | It is the implementation |
| Statistics | TypeScript | M13 | none | 500 runs is small; exact integer aggregation matters more (R3, SIM-MC-01) | It is the implementation |
| Run digest hash (XXH3 or XXH64) | Vendored WebAssembly, as R2 PERF-IO-07 | M0 | as R2 measured | Unchanged from round 1 | Known-answer vector |

**Shape of the split (WASM-30):** leaf kernels and one coarse kernel (the visibility service) in Rust; a TypeScript shell and TypeScript models. The alternative, whole `terrain` and `sim` cores in Rust, is rejected for the first release; section 8 gives the trade-offs.

---

## 3. Adopted improvements

Verdicts and reasons for every candidate, including the rejected ones, are in section 12.

| Id | Improvement | Where it applies | Milestone | Gain | Verdict |
|---|---|---|---|---|---|
| WASM-30 | Rust/Wasm leaf kernels with TypeScript references | `terrain`, `sim` | M0 set-up, M2, M5, M8 | 1.2 to 3.0 per kernel [P] | ADOPT |
| IMP-01 | Runtime kernel fallback: TypeScript kernels if the module fails its start-up self-test | `terrain`, `sim`, `app` | M2 | App always runs; identical results | ADOPT |
| IMP-02 | Permanent parity fuzz job (TypeScript against Wasm), failing cases become golden vectors | `tools`, CI | M2 on | Catches bugs in either implementation | ADOPT |
| IMP-03 | One layout schema generating TypeScript and Rust offsets, plus shared constant tables | `terrain`, `sim`, `tools` | M2 | Removes a whole class of mismatch bugs | ADOPT |
| IMP-04 | Capture and replay of a kernel call (arena image plus parameters) | `tools` | M2 | Any field failure becomes a native unit test | ADOPT |
| IMP-05 | Integer SIMD through `simd128` auto-vectorisation; relaxed SIMD banned | Rust kernels | M2 | 2.4 on slope band [P] | ADOPT |
| IMP-06 | Decode tiles into place; constant tiles as flyweights | `terrain`, `tools` | M2 | One write per tile; no decode for flat tiles | ADOPT |
| IMP-07 | Content-addressed cache of computed layers, in memory | `terrain` | M2 | Repeat viewshed 0 ms instead of 25 to 400 ms | ADOPT |
| IMP-08 | Dirty-tile recompute of derived tiles; sector-level viewshed invalidation | `terrain`, `sim` | M2, M5, M10 | Work proportional to the edit | ADOPT |
| IMP-09 | Two uniform grids plus team cull inside the visibility kernel | `sim` | M8 | As R2 PERF-SPA-02, 03 | ADOPT |
| IMP-10 | Zero-allocation tick; Rust kernels have no allocator at all | `sim`, `terrain` | M7, M8 | No collections in a tick (R2: 3.47 ms to 0.80 ms [P]) | ADOPT |
| IMP-11 | Bit-packed visibility matrices | `sim` | M8 | 31 KB per direction [A, R2] | ADOPT |
| IMP-12 | Sight-line batches sorted by observer cell, results in fixed slots | `sim` | M8 | 1.1 to 1.5 in dense scenes [E] | ADOPT |
| IMP-13 | Snapshots plus deltas, with a snapshot cadence sized for branching | `sim` | M8, M12 | Branch re-simulates at most one cadence interval | ADOPT |
| IMP-14 | Route result cache and shared-destination cost fields | `terrain`, `sim` | M5, M8 | One search instead of one per entity | ADOPT |
| IMP-15 | Cached coarse tier for the two-pass search | `terrain` | M5 | First pass becomes a lookup after the first route | ADOPT |
| IMP-16 | Background precompute in idle time, one worker, cancellable | `terrain`, `app` | M5, M6 | Results ready before they are asked for | ADOPT |
| IMP-17 | Persistent on-disk cache for expensive layers only | `terrain`, `app` | M6 | Reopen a scenario without recomputing reference viewsheds | ADOPT |
| IMP-18 | In-app performance overlay | `app` | M0, grows each milestone | Budgets visible on the owner's hardware | ADOPT |
| IMP-19 | Crash-safe autosave: command journal, atomic save | `app`, `domain` | M3 | No lost planning work | ADOPT |
| IMP-20 | Local structured diagnostics, with an export button | `app`, `tools` | M0 | Field problems can be diagnosed offline | ADOPT |
| IMP-21 | Reproducible kernel builds; kernel hash in `run.json` and the About box | `tools`, `sim` | M0, M8 | Every result names the exact kernel that produced it | ADOPT |
| IMP-22 | Lazy loading of the kernel module, GPU pipelines and the symbology worker | `app` | M0, M2 | Nothing unused at start-up | ADOPT |
| IMP-23 | OffscreenCanvas for icon rendering in the symbology worker | `symbology` | M3 | Keeps 10 MB of symbol code off the main thread (R2 PERF-REN-04) | ADOPT |
| IMP-24 | Columnar batch results in typed arrays; plain self-describing file | `sim`, `domain` | M13 | No per-run objects; exact aggregation | ADOPT |
| GPU-01 to 12 | Optional WebGPU for display-only viewshed and exposure layers, exact-integer shaders, self-test, toggle, fallback | `app` | M0 probe, M5 | Reference-quality layers at interactive rates on capable GPUs [E] | ADOPT |
| IMP-25 | Visibility raster as an exact memo for stationary observers | `sim` | M10, only if the dense budget is missed | O(1) per pair for fixed observers [E] | ADOPT LATER |
| IMP-26 | Zstandard tile decode in the Rust module | `terrain` | M2 benchmark, decide then | Better ratio than deflate in renderer workers | ADOPT LATER |
| IMP-27 | Arrow IPC export for outside analysis | `tools` | after M14 | Interchange with Python and R | ADOPT LATER |
| IMP-28 | Miri and native property tests as a nightly job | CI | M5 | Finds undefined behaviour in `unsafe` edges | ADOPT LATER |

---

## 4. Probe results (evidence base)

All [P]. Synthetic 4,096 x 4,096 terrain of `uint16` centimetres from an integer hash. The JavaScript versions use the same typed-array, integer style as the Rust versions and write to an identical buffer layout, so "identical" means a byte compare of the whole output. Medians of 5 to 9 runs; ranges are across three to four process runs.

| Kernel | Wasm | JavaScript | JS / Wasm | Output identical |
|---|---|---|---|---|
| 250,000 sight lines of 250 to 500 cells, early exit | 244 to 294 ms (about 1.0 to 1.2 microseconds each) | 327 to 356 ms | 1.11 to 1.39 | yes |
| Viewshed R2, radius 800 cells | 21 to 26 ms (4.1 to 5.1 ns per sample) | 30 to 35 ms | 1.23 to 1.43 | yes |
| Viewshed R2, radius 2,000 cells | 153 to 165 ms | 203 to 212 ms | 1.29 to 1.36 | yes |
| Slope band, 16.8 million cells, scalar build | 93 to 97 ms | 107 to 114 ms | 1.10 to 1.22 | yes |
| Slope band, built with `+simd128` (auto-vectorised) | 44 ms | 107 ms | 2.42 | yes |
| Cost tile lookup, 16.8 million cells | 14.7 to 15.4 ms (0.9 ns per cell) | 44 to 48 ms | 2.96 to 3.08 | yes |
| Threefry-4x32-20, 1 million blocks | 54 to 63 ms | 103 to 112 ms (loop not hand-unrolled) | 1.79 to 1.97 | yes |
| A*, 8 neighbours, 6.05 million expansions | 1.81 to 1.86 s (300 ns per expansion) | 2.27 to 2.38 s | 1.25 to 1.30 | yes, including the whole cost array |
| Call across the boundary, trivial function | 3.6 to 3.8 ns per call | 0.8 ns (inlined) | 0.21 | n/a |

Other measurements [P]:

- **Size.** Five kernels with no library code: 4,111 bytes; with `simd128`: 4,973 bytes; with a `core` sort and a stack test added: 8,718 bytes.
- **Start-up.** Compile 0.2 to 0.4 ms; instantiate 0.06 to 2.1 ms.
- **Shared memory.** One compiled `WebAssembly.Module` was posted to three `worker_threads` and instantiated in each against one shared `WebAssembly.Memory`. With the default stack pointer, a function using 8 KB of stack saw about 300 million corrupted reads. After setting the exported `__stack_pointer` to a private region per worker: zero.
- **Floats.** Over 1,000,000 inputs: `f64` add, multiply, divide and square root gave the same bits in Rust/Wasm and JavaScript; `f32` arithmetic matched JavaScript with `Math.fround` after every operation; the Rust `libm` crate's `sin` differed from Node's `Math.sin` by one unit in the last place in 9,427 cases; `exp` and `atan2` happened to match. A float-to-integer cast of 1e300 gives 2,147,483,647 in Rust (saturating) and 0 in JavaScript (`| 0`).
- **Reproducibility.** The same source built in two different directories gave the same SHA-256, and the binary contained no file paths.
- **File reads.** `fs.readSync`, `fs.read` and `FileHandle.read` all filled a view over a shared `WebAssembly.Memory` directly on Node 22. This closes an open item in R2 (PERF-IO-04) for Node 22; repeat on Node 24 at M0.

**Reading.** R2's estimates (PERF-WASM-01) hold for sight lines and route search. Two differ: scalar viewshed is 1.2 to 1.4, under the old 1.5 adoption bar; cost-tile derivation reaches 3.0 with no SIMD at all. The old bar no longer applies (section 13, D1), but the plan should not promise more than these ratios.

---

## 5. A: the Rust to WebAssembly toolchain today

### WASM-01 Compiler and target

- **Rust stable is 1.100.1**, released 27 November 2026 (1.100.0 on 12 November) [F]. Pin it exactly in `rust-toolchain.toml` with the `wasm32-unknown-unknown` target and the `clippy` and `rustfmt` components. Use edition 2024, where exports are written `#[unsafe(no_mangle)]` [U].
- **Target: `wasm32-unknown-unknown`.** It is tier 2, imports nothing from the host for the standard library, and cross-compiles from any host with the linker that ships in the toolchain [F]. `core` and `alloc` are fully supported; `std` exists but most of it returns errors [F]. That suits kernels, which are `#![no_std]`.
- **Not `wasm32-wasip1`.** That target assumes a WASI host and would add system-call imports that the app, Node and the tests would each have to supply. Kernels import nothing (R2, PERF-WASM-03, item 7).
- **Not `wasm32v1-none`.** It is the right choice for a strict WebAssembly 1.0 binary [F], but we want bulk memory and SIMD.
- The target is **not tested in the Rust project's CI** [F]. Our own parity suite is the safety net, which is one more reason to keep it permanent (IMP-02).

### WASM-02 wasm-bindgen and wasm-pack: status, and why neither is used

- The `rustwasm` GitHub organisation was archived in September 2025. `wasm-bindgen` moved to its own organisation with new maintainers [F].
- `wasm-pack` was **not** left archived: it was transferred, now lives at `github.com/wasm-bindgen/wasm-pack`, and published 0.15.1 on 30 October 2026; `wasm-bindgen` published 0.2.130 the same day [F: crates.io]. A 2025 write-up shows the manual path many projects moved to: `cargo build`, then the `wasm-bindgen` command-line tool, then `wasm-opt`, with the tool version matching the library version exactly [F].
- **Recommended path for this product: none of them.** Kernels take byte offsets and counts and return integers (R2, PERF-WASM-02). A plain `extern "C"` export needs no generated glue, no JavaScript shim, and no second tool to version-match. `wasm-bindgen` earns its place when strings, objects, closures or DOM calls cross the boundary; none do here. Its thread support also expects to own the memory and the allocator [U], which conflicts with our arena (WASM-12).

### WASM-03 Target features

Enabled by default on the target: `multivalue`, `mutable-globals`, `reference-types`, `sign-ext`, and, since Rust 1.87, `nontrapping-fptoint` and `bulk-memory` [F]. All are far older than Chromium 156 and Node 24.

| Feature | Decision | Reason |
|---|---|---|
| `simd128` | On, by `-C target-feature=+simd128` | Standard since Chrome 91 and Node 16.4 (R2). One build for every runtime in the matrix, so no feature detection. Integer lanes only by policy (R2, PERF-WASM-05) |
| `bulk-memory`, `nontrapping-fptoint` | On (default) | `memory.copy` and `memory.fill`; float-to-int casts that saturate without a branch |
| `atomics` | On, only so the module may import a shared memory | See WASM-05. Kernels use no atomic instructions themselves |
| `relaxed-simd` | **Banned** | Its operations may return different results on different hardware: a relaxed multiply-add may or may not fuse, relaxed min, max, truncation and lane-select differ between x86 and Arm [U; WebAssembly 3.0 lists relaxed SIMD outside its deterministic profile, R3]. It is a stable Rust target feature [F], so it must be banned by a check, not by hope (WASM-22) |
| Memory64 | Off | Standard in Chrome 133 and Node 24 (R2), but 10 % to over 100 % slower (plan, section 4) and not needed: section 6, WASM-15 |
| Exception handling, tail calls, multiple memories, GC | Off | Panics abort; Rust cannot address a second memory; nothing needs the others |

### WASM-04 `no_std`, allocator, panics, size

- **`#![no_std]`, and no `alloc` crate in kernels.** Scratch space is passed in by offset (R2, PERF-DOD-06). This is a determinism and safety rule as much as a size rule: the target's default allocator is `dlmalloc` [F], whose state is a static variable; on a shared memory every worker's instance would share that state without a lock. If an allocator is ever needed, use a per-worker bump arena whose base is passed in the call. (`wee_alloc` is dead: last release 2019 [F].)
- **Panics abort.** The target is built with `-C panic=abort` by default [F]. The panic handler executes `unreachable`, which surfaces in JavaScript as a `WebAssembly.RuntimeError`. The worker reports a kernel fault, the job is retried on the TypeScript kernel (IMP-01), and the arena image is captured (IMP-04). Unwinding exists only on nightly with a rebuilt standard library [F]; not used.
- **Integer overflow.** Set `overflow-checks = true` in the release profile so an out-of-range product traps instead of wrapping silently; write `wrapping_add` where wrap is intended (the random generator). Cost a few per cent [E]; drop it per kernel only on benchmark evidence.
- **Size.** `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip = "debuginfo"` (keep the name section so profilers show function names). Avoid formatted panic messages so `core::fmt` is not linked. Expect 60 to 200 KB for the full kernel set [E, from 4 to 9 KB for five kernels, P].
- **`wasm-opt` (Binaryen 132 [F]): skip at first.** Link-time optimised `no_std` output is already small and fast; `wasm-opt` is one more tool to pin for an expected 5 to 15 % size gain [U]. Revisit only on evidence. If used, never with fast-math options.
- **Rust 1.96 change.** Undefined symbols no longer become imports silently; an intended import needs `#[link(wasm_import_module = "env")]` [F]. This only touches the optional debug trace import; the memory import is a linker flag.

### WASM-05 Shared memory: what it asks of the toolchain

The arena must be one shared `WebAssembly.Memory` so every worker reads terrain without copies. A module that declares a non-shared memory import cannot be instantiated on a shared one: the probe failed with "mismatch in shared state of memory" [P]. Three ways to make the module declare a shared import:

| Option | Result today | Risk |
|---|---|---|
| A. Stable Rust, `-C target-feature=+atomics` and link arguments `--import-memory --shared-memory --max-memory=N` | Built and ran correctly on 1.97, including code pulled from `core` [P]. The compiler warns that `atomics` is "not stably supported" [P]; it is absent from the Reference's list of stable WebAssembly features [F]. Without `+atomics` the linker refuses: "'atomics' feature must be used in order to use shared memory" [P] | A future compiler could change the flag. Low: we use no atomic instruction, only the import declaration |
| B. Target `wasm32-wasip1-threads` | Built and ran on stable with no warning; `no_std` code produced no WASI imports [P]. Tier 2; atomics and bulk memory on by default; but its page still calls it experimental and tied to the wasi-threads proposal [F] | The target could be retired |
| C. Nightly with `-Zbuild-std` | The route `wasm-bindgen` thread users take [U] | Nightly compiler in the product build. Avoid |

**Recommendation: A, with B as the documented fallback,** confirmed by an M0 spike on Rust 1.100.1, on Windows and Linux. In both, export `__stack_pointer` (`--export=__stack_pointer`) for WASM-13.

### WASM-06 Debugging and profiling

- **Debug natively first.** The kernel logic lives in a pure `no_std` library crate over slices, so it also compiles for the host. `cargo test` and a normal debugger work on it, and a captured arena image (IMP-04) replays any failure there. Expect most debugging to happen this way [E].
- **In the app.** Chrome DevTools steps through WebAssembly with source when the module carries DWARF and the "C/C++ DevTools Support (DWARF)" extension is installed. The documentation covers C and C++ only and was last updated in June 2023 [F]; Rust's DWARF works with it in practice [U]. Whether that extension loads in Electron 45's DevTools is not verified. Keep a separate `kernels.debug.wasm` with DWARF; never ship it.
- **Profiling.** With the name section kept, `node --cpu-prof` and the DevTools Performance panel attribute time to named WebAssembly functions [U]. Opening DevTools tiers WebAssembly code down, so timings taken with it open are wrong [F]; measure with DevTools closed, through `contentTracing` or the harness (R2, PERF-MSR-04).
- **Tiers.** V8 compiles with a baseline compiler and optimises hot functions later (R2, PERF-WASM-07). Run one warm-up batch per worker before timing.

---

## 6. B: integration design

### WASM-10 One module

One `kernels.wasm` for terrain and sim kernels. They share the ray walker, the layout and one ABI version, and a single file means a single hash to record (IMP-21). The run digest hash stays a separate vendored module (R2, PERF-IO-07). There is no second "SIMD" build: every runtime in the matrix supports `simd128`.

### WASM-11 Raw C-style interface over shared memory

```rust
// crates/kernels-wasm/src/lib.rs: thin exports only; logic lives in the core crates.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tk_los_batch(ctx: u32, pairs: u32, n: u32, out: u32) -> u32 { /* ... */ }
#[unsafe(no_mangle)] pub extern "C" fn abi_version() -> u32 { 3 }
#[unsafe(no_mangle)] pub extern "C" fn layout_hash() -> u32 { LAYOUT_HASH }
```

- Arguments are byte offsets and counts as `u32`; the return value is a status or a count. No strings, objects or callbacks.
- **Cost per call: 3.6 to 3.8 ns** [P]. So: one call per batch, never per cell or per pair (R2, PERF-WASM-02). A call per tick or per sector is free at this price.
- `ctx` points to a per-worker context block: scratch base and size, counters (R2, PERF-MSR-03), and a last-error code.
- The TypeScript reference kernels have the **same signatures over the same offsets**. Both sit behind one `KernelSet` interface; a start-up option and a command-line flag (`--kernels=ts|wasm`) choose between them.
- At attach, TypeScript checks `abi_version()` and `layout_hash()` and refuses a mismatch (extends R2, PERF-MEM-01).

### WASM-12 One shared `WebAssembly.Memory` per process holds everything the kernels touch

Under the owner's decision, the arena factory of R2 PERF-WASM-03 returns a `WebAssembly.Memory` **from M2 on day one**, not "later". JavaScript cannot hand a plain `SharedArrayBuffer` to WebAssembly; the module can only see its own memory. So the tile arenas, the entity structure-of-arrays buffers, the pair table and the display slots all live inside one memory, and TypeScript reads them through ordinary typed-array views of `memory.buffer`, which is a `SharedArrayBuffer`.

| Region | Content | Writer |
|---|---|---|
| 0 to 1 MiB | The module's own static data and default stack. Assert `__heap_base` is below 1 MiB at load | Linker |
| Per-worker blocks | Private stack (256 KB), context block, scratch arena | That worker only |
| Control | Layout header, schema hash, page table, cancel epoch (R2, PERF-TER-01, PERF-MEM-09) | `Atomics` from TypeScript |
| Entity state | Structure-of-arrays columns, three display slots (R2, PERF-MEM-02), pair table, visibility bitsets | Sim worker |
| Terrain | Tile slots per layer and level | Terrain workers, one claim per tile |

- **Size is fixed: `initial` equals `maximum`.** A shared memory must declare a maximum, and growth is the one thing that invalidates views (WASM-14). The app sizes it from the hardware profile: about 1.2 to 1.5 GiB on the 8 GB target (R2, section 13, C1); the batch process about 0.5 GiB with one entity block per run worker.
- In the batch process each run worker gets its own entity block inside the same memory; terrain is shared and read-only (R2, PERF-BAT-04).

### WASM-13 One instance per worker, and the stack trap

Compile once; post the `WebAssembly.Module` and the `WebAssembly.Memory` to each worker; instantiate there. A compiled module is structured-cloneable to workers of the same process; this worked with Node `worker_threads` [P] and is the documented browser behaviour [U]. It cannot cross to the utility process, which compiles its own copy from the file.

**The trap [P].** Rust keeps part of its call stack in linear memory, at an address held in the module global `__stack_pointer`. Every instance starts with the same address. Three workers running a function with an 8 KB local array corrupted each other about 300 million times in the probe. Fix: after instantiation, each worker sets `instance.exports.__stack_pointer.value` to the top of its private stack block. Then: zero corruption.

Rules that follow, enforced by Clippy configuration and review:

1. No `static mut`, no interior-mutable statics, no thread-local storage. WebAssembly globals are per instance, but statics live in the shared memory.
2. No global allocator (WASM-04).
3. Read-only data is fine: with `--shared-memory` the linker emits passive data segments that are initialised once [U].
4. A stress test at M0 repeats the probe: N workers, deep stack use, zero corruption.

### WASM-14 Typed-array views and growth

Growing a non-shared memory detaches its `ArrayBuffer`, and every view becomes length zero [U]. Growing a shared memory leaves old views valid but short, and other threads must re-read `memory.buffer` [U]. `Memory.toResizableBuffer()` is missing in Node 24 (R2, PERF-WASM-03). **Never grow.** Not verified: on Windows, whether a 1.2 GiB shared memory with `initial` equal to `maximum` is charged against the commit limit before it is touched. Measure in the M0 hardware probe; if it is, allocate at the cap the probe chooses, which is already the plan.

### WASM-15 The 4 GB limit against 1.6 GB and more of terrain

A 32-bit memory holds at most 4 GiB [F, plan]. It never binds here. The memory budget on 8 GB gives the terrain cache 1.0 to 1.2 GB (R2, C1), so the whole pack is never resident. The tile cache **is** the window: tiles are decoded into slots inside the memory on demand, pinned for the duration of a kernel call, and evicted by the clock hand (R2, PERF-TER-01). A kernel sees only offsets of pinned slots, or a materialised window (R2, PERF-TER-02). Memory64 would remove a limit we do not reach and cost speed.

### WASM-16 Loading in each host

| Host | How | Notes |
|---|---|---|
| Renderer (Vite 8, electron-vite) | `import url from './kernels.wasm?url'`, then `WebAssembly.compileStreaming(fetch(url))` | The `?url` form is Vite's documented way to get a `Module` for several instantiations; files under `assetsInlineLimit` are inlined as base64, so exclude `.wasm` from inlining [F] |
| `app://` | The protocol handler must answer `Content-Type: application/wasm`, or streaming compilation rejects [U] | Add to the M0 `app://` spike |
| Content security policy | `script-src 'self' 'wasm-unsafe-eval'` | Allows WebAssembly compilation without allowing JavaScript `eval` [U]. Zod stays `jitless` (R2, PERF-IO-09) |
| Workers | Receive the compiled `Module` by `postMessage`; `WebAssembly.instantiate(module, { env: { memory } })` | No second fetch or compile |
| Utility process, command-line runner, Vitest | `readFileSync` the file, `new WebAssembly.Module(bytes)` | Synchronous compile is fine in Node; 0.2 to 0.4 ms [P] |
| Later | Source-phase imports (`import source m from './kernels.wasm'`) | Unflagged in Node since 24.5, stability "release candidate" [F]; Vite's documentation says it becomes the recommended form once TypeScript 7.1 is stable [F]. Not for the first release |

**Code cache.** V8 caches compiled WebAssembly only for the streaming calls, only for modules of about 128 KB or more, keyed by URL, written after the optimising compiler finishes [F]. Whether that works for a custom scheme registered with `codeCache: true` is unverified (same open item as R2, PERF-BLD-02). It does not matter: the module compiles in milliseconds.

**File reads into the arena.** In Node, positional reads fill a view over the shared memory directly [P, Node 22]. In renderer workers, a fetched range arrives in a non-shared buffer; the Rust decoder reads the compressed bytes from the worker's scratch and writes the tile into its slot, so the only copy is of compressed bytes (IMP-06).

---

## 7. C: determinism of Rust/Wasm against TypeScript

### WASM-20 What the platforms guarantee

- **WebAssembly integers** are fully specified. **Floats** are IEEE 754 for `+ - * /` and `sqrt`, with no fused multiply-add outside relaxed SIMD; the only freedom is NaN bit patterns (R2, PERF-WASM-06; R3, SIM-DET-10).
- **Rust** specifies the same operations, casts and comparisons as IEEE-exact and never contracts to fused multiply-add unless `mul_add` is called (R3: RFC 3514).
- **Probe [P]:** `f64` and `f32` arithmetic and square root gave identical bits in Rust/Wasm and JavaScript over a million inputs. Transcendental functions did not: `libm::sin` and V8's `Math.sin` disagreed in 0.94 % of cases.

### WASM-21 Rules for kernels

1. **Integer-only kernels.** No `f32` or `f64` in any kernel output, state or hashed buffer. This already holds for the plan's kernels (R2, PERF-TER-03).
2. **No transcendental functions.** In `no_std` they do not exist without a crate; ban the `libm` crate in kernel crates with `cargo-deny`. Angles use the committed integer tables and CORDIC of R3 (SIM-DET-05, 06), generated once into both a `.ts` and a `.rs` file from one source (IMP-03). If a float function is ever needed on both sides, it must be one Rust implementation called from TypeScript too, never two implementations (R3, SIM-OWN-01).
3. **No `HashMap` or `HashSet`.** On this target hash maps are not randomised [F], so the bug would hide in the app and appear only in native tests. Order would still follow hashes, not keys. Clippy `disallowed_types`; use sorted arrays or `BTreeMap`.
4. **No `mul_add`, no relaxed SIMD, no imports, no reads of uninitialised scratch.** Clippy `disallowed_methods` for the first; WASM-22 for the second and third.
5. **Sorts use a total-order comparator ending in the stable id** (R3, SIM-DET-03), so Rust's unstable sort and JavaScript's stable sort give one order.

### WASM-22 Mechanical checks on the built module

A build step fails unless: the import list is exactly `env.memory`; the module validates with only the allowed feature set (a validator such as `wasm-tools` with features restricted [U], which rejects any relaxed-SIMD instruction); the export list matches the generated ABI file; and the SHA-256 is recorded.

### WASM-23 Where the two languages silently differ

These are the traps for anyone writing the same kernel twice. Each gets a shared test vector.

| Topic | Rust | JavaScript | Rule |
|---|---|---|---|
| Wide products | `i32` wraps (or traps with overflow checks); `i64` is exact | Doubles are exact up to 2^53, then lose low bits | Use `i64` in Rust wherever the TypeScript relies on 2^53; assert ranges in both |
| Shifts and masks | Operate on the declared width | `>>` and `\|` first reduce to 32 bits | Keep every shifted value inside 32 bits, or use `Math.floor(x / 2^k)` against an `i64` shift |
| Division | `/` truncates toward zero | `/` gives a fraction | `Math.trunc(a / b)`; floor division is `div_euclid` against `Math.floor` |
| Float to integer | `as i32` saturates; NaN becomes 0 [P] | `\| 0` wraps; NaN becomes 0 [P] | No float casts in kernels |
| `usize` | 32 bits on this target | n/a | Native tests run with 64 bits: use `u32` in formats |
| Sort | `sort_unstable` | Stable | Rule 5 above |
| Overflow in debug and release | Panics in debug, wraps in release by default | Never wraps | `overflow-checks = true` in both profiles |

### WASM-24 Parity test design

1. **Shared golden vectors.** Binary files (input arena image, call, expected output hash), read by Vitest for the TypeScript and WebAssembly kernels and by `cargo test` for the native build. Three implementations, one answer.
2. **Property tests on every pull request.** fast-check generates terrain, observers and pairs from integer seeds, runs both kernels over two copies of the same arena image and compares output bytes and counters. About 1,000 cases per kernel.
3. **Permanent fuzz job (IMP-02).** Nightly, time-boxed (30 to 60 minutes), fresh seeds, on Windows and Linux. A failure stores the seed and the shrunk case as a new golden vector.
4. **Digest matrix gains a dimension.** From M8 the run digest must be equal with `--kernels=ts` and `--kernels=wasm` on every runtime (R3, SIM-OWN-01).
5. **Start-up self-test (IMP-01).** Known answers and a small sight-line and viewshed digest, about 50 ms [E], run in the shipped app.

### WASM-25 Compiler upgrades

A Rust or LLVM upgrade changes the bytes of the `.wasm` file. It cannot change integer results unless our code has undefined behaviour or the compiler has a bug; it cannot change `+ - * / sqrt` float results; it can change NaN payloads and anything from a maths crate. So: pin the toolchain; upgrade deliberately, about twice a year; the gate for an upgrade is the parity suite plus the digest matrix. Keep `unsafe` in the thin export layer and one memory-access module, so undefined behaviour has few places to hide (IMP-28).

---

## 8. D: which kernels, and how much of the engine

The table is in section 2. Notes on the choices that need a reason:

- **WASM-31 Sight lines and viewsheds.** A 1.2 to 1.4 gain alone would not have passed the old 1.5 bar. They go to Rust anyway because they are the base of everything else in Rust (visibility service, exposure, range cards), because the timing is steady, and because the probe's Rust viewshed at 800 cells took 21 to 26 ms on one thread against the 100 ms budget [P; simpler sampling than the product, so not directly comparable].
- **WASM-32 Route search.** The gain is 1.25 to 1.3 [P], as R2 predicted for a memory-bound search. It is worth having only because the set-up is already paid. The TypeScript reference is deliberately not a copy: it is the plain full-resolution search the M5 property test already needs.
- **WASM-33 Visibility service.** Written as one kernel call per tick that reads entity columns and terrain and writes the pair table and bitsets. Putting the cull, the dirty-row logic and the batch walk on one side of the boundary avoids both call overhead and JavaScript allocation in the hottest loop of the product. Its TypeScript reference is the naive every-pair, every-tick version, which PA-6 already requires as the measure of the schedule's fidelity loss.
- **WASM-34 Random numbers.** Model code in TypeScript draws one decision at a time, so it calls the TypeScript generator (R3 measured 13.5 ns for the unrolled two-word version). Rust kernels that need many draws call the Rust one. Both must reproduce the same known answers on every runtime.
- **WASM-35 The tick itself stays TypeScript.** R2 put the gain near 1.0 because the data is small and the time goes to sight lines. The stronger reasons are that the owner supplies model modules and test vectors (M10), that the kernel's schedule, command queue and log are the parts people will read and audit, and that DR-1's "same code in the app and in Node" is simplest when the orchestrator is ordinary TypeScript.

### WASM-36 Whole cores in Rust, or leaf kernels only

| | Leaf kernels plus one coarse kernel (recommended) | Whole `terrain` and `sim` cores in Rust |
|---|---|---|
| Speed | Captures the measured gains; the tick's own cost is already small | A little more: no boundary at all, tighter data layout [E: under 10 % of tick time] |
| Build complexity | One small crate set, zero third-party crates in shipped code | Large crates; allocator, collections, serialisation and logging in Rust; more of the supply chain to vet |
| Debugging | Models and orchestration debug in DevTools as TypeScript | Most debugging moves to native Rust or DWARF in DevTools (WASM-06) |
| Contributor skill | Kernel authors need Rust; everyone else does not | Every engine change needs Rust |
| Owner's model modules | TypeScript modules against a TypeScript contract (R3, section 5) | Modules in Rust, or a slow callback boundary per module call |
| Test duplication | Kernels only; three references are already planned oracles | A full second engine in TypeScript would be needed to keep "reference for parity", which is not affordable; in practice the reference would be dropped |
| AI-agent maintenance | Small, pure functions with an objective parity check: well suited | Larger surface; agents handle Rust well, but there is no referee |
| Reversibility | A kernel can move either way behind `KernelSet` | One-way |

**Recommendation: leaf kernels plus the visibility service.** A whole-Rust core gives up the reference implementation, which is the owner's own requirement, for a gain the measurements do not support. Revisit only if M8 profiling shows tick orchestration, not sight lines, above 30 % of a tick [E].

---

## 9. E: how hard, honestly

### WASM-40 Build pipeline

1. **Layout.** A cargo workspace `crates/` at the repository root, outside the six pnpm packages (so the package rule in `01-milestones.md` stands): `tk-core` (terrain kernels), `sk-core` (sim kernels), `kernels-wasm` (the exports), `kernels-check` (native tests, dev-dependencies only).
2. **Pinning.** `rust-toolchain.toml` (1.100.1, target, components); `Cargo.lock` committed; `.cargo/config.toml` holds the target flags of WASM-03 and WASM-05.
3. **Build script** in `tools`: `cargo build --release --locked --offline --target wasm32-unknown-unknown`, then the checks of WASM-22, then copy `kernels.wasm` and its hash into the `terrain` package's output. `pnpm check` adds `cargo fmt --check`, `cargo clippy -- -D warnings`, native `cargo test`, `cargo deny check`, and the Vitest parity suite.
4. **CI on Windows and Linux.** Install the pinned toolchain; cache `~/.cargo` and `target/` keyed on `Cargo.lock` and the toolchain file. A cold build of this size is seconds [P: 6.6 s for the probe crate]. Building the WebAssembly target needs no C compiler on either system because the linker ships with Rust [F]. Native `cargo test` on Windows needs the MSVC build tools or the GNU host toolchain [U]; if that is unwelcome, run native tests on Linux only and rely on the WebAssembly parity tests on Windows.
5. **Offline and vendored.** Shipped kernel crates have zero third-party dependencies, so there is nothing to vendor for them. Dev-dependencies (a property-test crate) are vendored with `cargo vendor` and a source replacement in `.cargo/config.toml`, and built with `--offline`.
6. **Licences and advisories.** `cargo-deny` 0.22.3 [F] checks licences, banned crates (for example `libm`, any allocator), sources and advisories; the advisory database must be a vendored clone for offline runs [U]. `cargo-about` 0.9.3 [F] can feed the existing licence report. **`cargo-auditable` (0.7.8 [F]): not needed.** It embeds a dependency list in a binary; with no dependencies, record the toolchain version, `Cargo.lock` hash and module hash in the build manifest instead (IMP-21).
7. **Reproducibility.** Same source, two directories, same hash [P]. Add `--remap-path-prefix` as a guard. Outputs can differ between host operating systems and CPU architectures in general [F: a reproducible-build guide for Rust-to-WebAssembly]. Policy: the Linux CI build is canonical and is the file that ships in both installers; the Windows job builds too, must pass parity, and reports whether its hash matches (reported, not required, the same rule M1 uses for packs).

### WASM-41 Developer workflow

- Edit Rust, run `pnpm kernels:build` (seconds), Vitest reruns the parity tests. A watch task is optional.
- A contributor without Rust runs `--kernels=ts`. Everything works; only speed differs. CI still builds and tests both.
- A failing parity case is a file (IMP-04) that replays in `cargo test` under a native debugger.
- Review rule: a change to a kernel's behaviour must touch the Rust kernel, the TypeScript reference and a vector in the same pull request.

### WASM-42 Effort against TypeScript only [E]

| Item | Extra effort |
|---|---|
| One-time: toolchain, CI on two systems, layout generator, ABI, loader in three hosts, parity harness, stack and shared-memory spikes | 4 to 6 working days, at M0 |
| Each kernel: Rust version plus a clear, untuned TypeScript reference, instead of one tuned TypeScript kernel | 40 to 60 % more for that kernel. Tuning effort moves to Rust; the reference is written for clarity, not speed |
| M2 as a whole | 20 to 25 % more |
| M5 and M8 | 10 to 15 % more each |
| Whole project | 3 to 5 % more |
| Upkeep: toolchain upgrade twice a year | Half a day each, gated by the parity suite |

What makes it easier than it sounds: the kernels are integer loops over flat arrays, which is the easy part of Rust (no lifetimes to fight, no async, no traits needed); the probe's five kernels matched TypeScript byte for byte at the first run [P]. What makes it harder: pointer arithmetic at the boundary is `unsafe`, and the shared-memory rules of WASM-13 are easy to break without the lints.

---

## 10. F: effect on the executable

- **WASM-50 Size.** 60 to 200 KB [E] against an Electron 45.7.0 runtime of 158.5 MB (Windows x64 zip) or 124.0 MB (Linux x64 zip) [F: download sizes read today]. Under 0.2 % [A].
- **WASM-51 Start-up.** Compile 0.2 to 0.4 ms for the probe module [P]; allow 5 to 10 ms for the full set [E]. Instantiation per worker under 2 ms [P]. Loaded lazily with the first terrain worker (IMP-22), so the cold-start budget of 3 s is untouched.
- **WASM-52 Memory.** Compiled code is typically 5 to 7 times the file size [F: V8, 2019], about 1 MB. Linear memory is the arena the plan already budgets. V8 reserves a large span of virtual address space around a WebAssembly memory for its guard pages [U]; that is address space, not RAM, and is why the `wasmTrapHandlers` fuse stays on (R2, PERF-WASM-03).
- **WASM-53 Packaging.** Put `kernels.wasm` **inside** the ASAR archive. It is read whole, once, and inside the archive it is covered by ASAR integrity. This reverses one line of R2 PERF-BLD-04, which listed WebAssembly modules among files to unpack; unpacking is for files that are memory-mapped or read by range. The command-line runner reads the same file from the package directory.
- **WASM-54 Signing and antivirus.** A `.wasm` file is data to the operating system: no Authenticode signature of its own, no loader involvement, no new executable for a scanner to judge [U]. A native addon is a DLL that must be unpacked from the archive, signed, and trusted.
- **WASM-55 No native Node modules, and why a native addon is still not recommended.** A Rust addon built with napi-rs would run the same kernels as native code with wider SIMD and no sandbox checks: perhaps 1.1 to 1.5 times faster than WebAssembly on these loops [E]. It is rejected for the first release because:
  1. Electron's own documentation says loading native modules in Web Workers is "strongly recommended" against, and that `process.dlopen` is not thread-safe [F]. The terrain and sim workers live in the renderer. Kernels would have to move to a utility process, and a `SharedArrayBuffer` cannot cross processes (R2, PERF-MEM-12), so every interactive result would cross IPC.
  2. One binary per operating system and CPU, rebuilt for each Electron major, each signed.
  3. Two different native binaries produce the "identical in the app and in Node" claim instead of one portable file.
- **WASM-56 Windows and Linux parity.** Both installers carry the same bytes, executed by the same V8 inside the same Electron version. The command-line runner on Node 24 and 26 runs the same bytes on older V8 versions, which the digest matrix covers.

---

## 11. G: the optional WebGPU path

### GPU-01 Status in Chromium 156 [F]

| Platform | WebGPU by default |
|---|---|
| Windows x64 | Yes, since Chromium 113 |
| Windows on Arm | Behind a flag |
| Linux, Intel Gen12 and newer | Yes, since 144 (WebGPU uses Vulkan while the rest of Chromium stays on OpenGL) |
| Linux, NVIDIA on Wayland, driver 535.183.01 or newer | Yes, since 147. `shader-f16` for NVIDIA on Linux arrived in 155/156 |
| Linux, anything else (AMD, NVIDIA on X11, older Intel) | Behind `--enable-unsafe-webgpu` and Vulkan switches |

So `03-performance.md` and R2 PERF-REN-11 are still right that Linux support is partial. Electron ships Chromium's implementation; I did not test Electron 45 on real hardware. The API is available in Web Workers [F: MDN]. A compatibility mode (`featureLevel: "compatibility"`, OpenGL ES 3.1 or Direct3D 11) has shipped since 146 [F] and could widen coverage later; start with core only.

**Rule: never append unsafe switches to make the GPU path available.** If default flags give no adapter, the feature is "Unavailable" and the CPU path is the product.

### GPU-02 Policy (owner's decision, made exact)

- The CPU meets every budget alone. The GPU path is off unless the user turns it on.
- It may produce only **display layers**: viewshed and dead-ground overlays, multi-observer exposure maps, and other analysis overlays that are looked at and never stored.
- **It must never be used for:** anything that enters simulation state, the event log, the track or a digest; detection or sight-line checks in a tick; adjudication; a stored route or its exposure seconds (M5 hashes routes); printed or exported products (range cards, sector sketches, M6); batch statistics; pack building; test oracles; anything in the command-line runner (Node has no WebGPU, so this also keeps "identical in the app and in Node" untouched).
- Any action that stores, prints, exports or feeds a result recomputes on the CPU, even when a GPU layer is on screen.

### GPU-03 Detection

Run after the first map frame, in a dedicated worker, never blocking start-up:

1. `navigator.gpu` missing: Unavailable.
2. `requestAdapter({ powerPreference: 'high-performance' })` returns `null` (no adapter, blocklisted driver, hardware acceleration off) [F]: Unavailable, with the reason.
3. **Reject software adapters.** `adapter.info.isFallbackAdapter` (on `GPUAdapterInfo` since Chromium 136 [F]) is true, or the vendor, architecture or description names SwiftShader, llvmpipe, lavapipe or the Microsoft Basic Render Driver. Chrome's 2025 post said no fallback adapter had shipped [F], but an Electron fix of August 2026 states that WebGPU's fallback adapter on Windows is SwiftShader over Vulkan [F]. A software adapter would be slower than our own CPU kernels.
4. Check limits needed by the shaders (texture size, storage buffer size); `requestDevice()`; build pipelines with the asynchronous creation calls.
5. Run the parity self-test (GPU-06) and a benefit test: the GPU must be at least 1.5 times faster than the CPU kernels on a fixed fixture, or the status is "Available, no benefit on this machine" and it stays off [E for the threshold]. This step also catches any software adapter the names missed.

The M0 hardware probe records adapter availability and name in the hardware profile. `forceFallbackAdapter` is not supported by any browser [F: MDN] and is not used.

### GPU-04 Viewshed and exposure in compute shaders

- **Per-cell ray march (reference-style).** One invocation per output cell walks the ray from the observer to that cell and keeps the steepest slope, exactly as the CPU reference viewshed does. Cells are independent, which is what a GPU wants. The CPU avoids this method interactively because it costs O(n x radius): about 1.1 billion samples at 800 cells [A: 2.0 million cells x about 530 steps], estimated at 3.4 s on one thread in the plan. A discrete GPU does this in tens of milliseconds and an integrated GPU in a few hundred [E; unmeasured]. The gain is therefore **reference-quality layers at interactive rates**, not a faster version of the CPU's R2 preview, which already takes 21 to 26 ms [P].
- **Exact integers, not floats.** WGSL has 32-bit integers and no 64-bit floats or integers. Elevation is uploaded as an integer texture (the materialised window of R2 PERF-TER-02, re-based to the observer). With heights within about plus or minus 1,310 m of the observer in centimetres (2^17) and at most 8,191 steps (2^13), every cross-multiplied slope product stays under 2^30 and fits `i32` [A]. Integer arithmetic in WGSL is exact, so the shader can be written to give **the same bits as the CPU reference on any GPU** [E: by construction; to be proven by GPU-06]. Outside those ranges the request goes to the CPU.
- **Multi-observer exposure.** The same march repeated for N observers, adding into an integer count. Cost is N viewsheds. This is where a capable GPU helps most, because the CPU plan runs one viewshed per worker (M5).
- **Prior work.** GPU total-viewshed research reports speed-ups in the hundreds over a CPU baseline, in single-precision floats, on four discrete GPUs [F: arXiv 2003.02200]. Different scale and method; it shows the problem suits GPUs, not what an integrated GPU will do here.
- **Rejected for the first release:** polar resampling with a parallel prefix maximum (faster, but resampling makes results differ from the CPU), and an R2-style shader with one thread per ray (needs atomic writes; little to gain over the CPU's R2).

### GPU-05 Heatmaps and results back to the map

- **Heatmaps (M13) do not need WebGPU.** Counts are accumulated on the CPU into an integer grid, uploaded as a single-channel texture and coloured in a WebGL2 fragment shader with a lookup texture (R2, PERF-REN-10). A blur is two more WebGL2 passes. This is ordinary rendering, always on, and outside the toggle.
- **MapLibre stays on WebGL2** (R2, PERF-REN-11). A WebGPU texture cannot be sampled by a WebGL2 context, so a GPU result is read back and uploaded as a WebGL texture.
- **Read-back.** Copy the result to a staging buffer, `mapAsync` it, copy into the arena, unmap; reuse a small ring of staging buffers. Row lengths must be padded to 256 bytes [U]. Expect one to three frames of latency [E]. A 1,601 x 1,601 single-byte layer is 2.6 MB [A].

### GPU-06 Parity check against the CPU

| When | What | Pass rule | On failure |
|---|---|---|---|
| On enabling, and at every start with the toggle on | Analytic fixtures (plane, cone, ridge, wall) plus two seeded synthetic windows of 257 x 257, three observers each: about 400,000 cells [A]. GPU result against the CPU reference viewshed | **Zero mismatched cells** for integer layers. For any float layer added later: every cell within one display level (1/255 of range) | Disable the GPU path, store the reason with adapter name and driver, tell the user once, continue on CPU |
| While running | Every 20th GPU result: 256 cells chosen by a seeded draw are re-checked with CPU sight lines in idle time (about 0.3 ms [A on P]) | Zero mismatches | Discard the layer, recompute on CPU, disable for the session |
| In CI | The same shaders on a software adapter (GPU-10) | Zero mismatches | Fails the pull request |

The self-test takes well under a second [E]. Its result goes into the diagnostics log (IMP-20).

### GPU-07 Device loss and crashes

- Register `device.lost` and `uncapturederror`; wrap pipeline creation in error scopes. On loss: mark the path down, re-issue in-flight jobs to the CPU (jobs are keyed and idempotent), try one re-initialisation; a second loss disables it for the session.
- A driver fault can kill Chromium's GPU process, which also hosts MapLibre's WebGL context. So: handle `webglcontextlost` and restore on the map regardless of this feature, and keep a crash sentinel, a persisted "GPU job in flight" flag set before the first GPU job of a session and cleared on clean exit. If the app starts and finds it set, the toggle is turned off and the user is told.

### GPU-08 Toggle and persisted setting

- Settings, Performance: "Use the graphics processor for analysis layers (optional)". States: Unavailable (reason); Available, off; On, verified (adapter name, time of last self-test); Available, no benefit on this machine; Disabled after an error (reason, Retry).
- Default: **off**. Stored per machine in application settings, never in a scenario, so scenarios stay portable and byte-stable.
- A layer drawn from a GPU result carries a small "GPU" mark in its legend, as `03-performance.md` required for any GPU preview. A command-line switch disables the feature for support.

### GPU-09 Where and when

Package `app:shared/gpu-analysis` (a worker, WGSL sources, the self-test), behind the same display-layer port the CPU overlay uses. Not in `terrain`, which must stay headless. **M0:** adapter probe in the hardware profile. **M5:** viewshed and exposure shaders, toggle, parity, fallback; M5 is when multi-observer exposure arrives and the CPU reference viewshed from M2 exists to check against. M2 is already XL and must first prove the CPU budgets. Effort 5 to 8 working days [E].

### GPU-10 Testing without a GPU

CI runners have no GPU. Options: Chromium's bundled SwiftShader Vulkan driver (`--use-vulkan=swiftshader` appears in Chromium's SwiftShader notes [F]; the exact switches that expose it to WebGPU in Electron 45 are not verified), or Mesa's lavapipe as the system Vulkan driver on Linux [U]. In tests a build-time override accepts the software adapter that GPU-03 rejects in production. Real-GPU checks are manual on the reference machine, plus the self-test record every user machine produces.

**Related finding for the build plan.** Chromium removed the automatic software fallback for WebGL (complete by Chrome 141); Windows falls back to WARP, and Linux has no default software WebGL [F: blink-dev]. MapLibre needs WebGL2. So the Playwright end-to-end tests on GPU-less Linux runners will need `--enable-unsafe-swiftshader` (documented for testing [F]), and a Linux user machine with no working GPU driver would show no map. This is independent of WebGPU; see section 13, D9.

### GPU-11 Precision note

WGSL has `f32` and optional `f16`, no `f64`. A float formulation of the viewshed would differ from the CPU near ties, and the difference would vary by GPU, which is R2's objection in PERF-TER-06. The integer formulation of GPU-04 removes that objection; the parity rule of GPU-06 enforces it.

### GPU-12 Honest expectation

On the stated target (4 to 6 cores, 8 GB) many machines will have integrated graphics, and on Linux some will have no WebGPU at all. Expect the toggle to help clearly on discrete GPUs, modestly on recent integrated ones, and to stay off elsewhere [E]. That is acceptable because nothing depends on it.

---

## 12. H: the improvement hunt

"Only improve the final outcome" is read strictly: a candidate is adopted when its gain is clear and its cost and risk are small for a first release. Several attractive ideas fail that test and are rejected below with the reason. Database touchpoints are named but not designed here.

### 12.1 Adopted

Where each applies, its milestone and its gain are in the table of section 3; this table adds what it is, its cost and its risk.

| Id | What it is | Cost and risk |
|---|---|---|
| IMP-01 | **Kernel fallback.** At start, run known answers and a small digest on the WebAssembly kernels; on any failure use the TypeScript kernels and say so | Almost free: the reference exists. Risk: a silent slow mode; show the active kernel set in the overlay (IMP-18) and in `run.json` |
| IMP-02 | **Permanent parity fuzz** (WASM-24) | A nightly job; failing seeds become vectors |
| IMP-03 | **One schema, two languages.** The layout descriptor of R2 PERF-MEM-01 generates TypeScript views, Rust offsets and the hash both check. The integer sine and arctangent tables of R3 are generated once into both languages | A small generator; a CI check that generated files are current |
| IMP-04 | **Capture and replay.** On a kernel fault or parity miss, dump the arena regions the call touched plus its parameters to a file; a tool replays it in TypeScript, in WebAssembly and natively | Files can be large (tens of MB); never automatic in a release build without consent |
| IMP-05 | **Integer SIMD by auto-vectorisation** with `+simd128` | None found; explicit intrinsics only where a benchmark asks |
| IMP-06 | **Decode into place.** A tile's stored payload, after inflate and predictor undo, is exactly the arena slot layout; the Rust decoder writes it straight into the slot. Constant tiles are a flag in the page table (R2, PERF-FLY-07) | Format must be fixed at M2 with a codec id for later change (IMP-26) |
| IMP-07 | **Content-addressed layer cache.** Key: hash of kernel id and version, parameters, the content hashes of the tiles read, overlay revision. Never the target height (R2, PERF-TER-09) | Stale results if a key misses an input: one test per key field that flips it and expects a miss. Index could live in the database |
| IMP-08 | **Dirty regions.** Derived slope and cost tiles rebuild only where an edit touches (planned). Add: a cached viewshed is invalidated by sector when an edit falls inside its wedge; during a run, smoke and breaches dirty only the pair-table rows whose rays cross the changed tiles (R2, PERF-SPA-04 pitfall) | The ray-crosses-tile test must be conservative; property test against full recompute |
| IMP-09 | **Uniform grids, two sizes, plus team cull,** inside the Rust visibility kernel | None beyond R2's |
| IMP-10 | **Zero-allocation tick.** TypeScript side by R2 PERF-DOD-05 and 06 with the zero-collection gate; Rust side by having no allocator | Discipline; the gate enforces it |
| IMP-11 | **Bit-packed visibility matrices** (R2, PERF-DOD-08) | None |
| IMP-12 | **Sorted sight-line batches.** Order each tick's pairs by observer cell before the walk; results go to fixed slots, so order cannot change any result | A counting sort per tick; measure before keeping |
| IMP-13 | **Snapshots plus deltas.** Track keyframes every 64 ticks with deltas (plan), and state snapshots on the cadence R3 defines (SIM-LOG-06; about 28 MB per run in R3's figure) | Memory already budgeted in R3 |
| IMP-14 | **Route cache and cost fields.** Memoise routes by start cell, goal cell, movement class, cost revision and options; one backward field per shared destination (R2, PERF-TER-13) | Cache keyed on cost revision; bounded size; never changes a result |
| IMP-15 | **Cached coarse tier.** Keep the coarse-level cost grid of the two-pass search per movement class and cost revision | Small memory; invalidation by IMP-08 |
| IMP-16 | **Idle precompute.** After 500 ms without input, one background-class worker (R2, PERF-MEM-09) prepares cost tiles for the working window, reference viewsheds for placed positions, and coarse route tiers | Heat and battery on laptops: one worker, cancelled on input, a setting to turn it off. Display and cache only, so it cannot affect a result |
| IMP-17 | **Persistent cache, for expensive layers only:** reference viewsheds, exposure maps, cost fields. Content-addressed files under the user data folder with a size cap | Disk use; cache must be safe to delete; index is a database touchpoint. Slope and cost tiles are excluded (12.3) |
| IMP-18 | **Performance overlay.** A developer panel fed by shared counters (R2, PERF-MSR-05): frame p95, tick time, sight lines per tick, cache hit rates, memory ledger (R2, PERF-BLD-05), active kernel set, GPU state | A day or two; hidden by default |
| IMP-19 | **Crash-safe autosave.** Every editing command (M3 command store) is appended to a journal, flushed at most a second later; saving writes a temporary file, syncs and renames; start-up replays a journal newer than the last save. Run logs are already append-only segments (R3, SIM-LOG-04) | Two to three days [E]. If the scenario store moves into the database, its write-ahead log provides the same; database touchpoint |
| IMP-20 | **Local diagnostics.** A rotating JSON-lines file: start-up probe, kernel self-test, GPU self-test, gate results, faults. Never transmitted; an "Export diagnostics" button builds a zip | Must hold no scenario content; a test asserts that |
| IMP-21 | **Reproducible, named kernels.** Pinned toolchains, `--locked --offline`, the Linux-built module canonical (WASM-40). The module's SHA-256 and the kernel set name are part of the engine version in `run.json` and shown in About | Installer-level bit reproducibility is not claimed (12.3) |
| IMP-22 | **Lazy loading.** The kernel module loads with the first terrain worker; GPU pipelines on first enable; the symbology worker on first symbol (R2, PERF-BLD-01) | None |
| IMP-23 | **OffscreenCanvas for icons** in the symbology worker (R2, PERF-REN-04) | R2's open question stands: mil-sym-ts-web in a worker is the first M3 spike |
| IMP-24 | **Columnar batch results.** One typed-array column per metric in fixed slots by run index (R2, PERF-BAT-05), written as a small self-describing file: a JSON header plus raw little-endian columns | A format to version; queryable copies are the database's job |

### 12.2 Adopt later

| Id | What it is | When | Why not now |
|---|---|---|---|
| IMP-25 | **Visibility raster as an exact memo.** For an observer that does not move, a reference-style raster of "height needed to be seen" answers every later sight-line question to any cell in one lookup. If the raster uses the same ray walk as the point kernel, results are identical by construction | M10, only if the dense tick budget is still missed | Memory: 5.1 MB per observer at 800 m, 18 MB at 1.5 km [A]. Good for a handful of observation posts, not for 500 defenders. The pair table (R2, PERF-SPA-04) already makes stationary pairs free |
| IMP-26 | **Zstandard decode in the Rust module.** Renderer workers have no native Zstandard (R2, PERF-IO-03); a pure-Rust decoder compiled into the module would give it | Benchmark at M2 against native `deflate-raw`; adopt only if it wins | Adds a third-party crate to the shipped module; the tile format's codec id keeps the door open |
| IMP-27 | **Arrow IPC export** of batch results | After M14, on request | CSV export covers the first release |
| IMP-28 | **Miri and native property tests nightly.** Runs the core crates under Rust's undefined-behaviour checker | M5 | Needs a nightly compiler in one CI job (never in the product build) |

### 12.3 Rejected

| Candidate | Reason |
|---|---|
| Native addon (napi-rs) for kernels | WASM-55: cannot live in renderer workers, per-platform binaries and signing, weaker parity story |
| `wasm-bindgen` or `wasm-pack` in the kernel build | WASM-02: nothing crosses the boundary that needs glue |
| Whole `terrain` and `sim` in Rust | WASM-36: loses the reference implementation for under 10 % [E] |
| Memory64, multiple memories, relaxed SIMD, toolchain thread runtimes | WASM-03: slower, unsupported by Rust, non-deterministic, or needs nightly |
| `wasm-opt` in the first build | WASM-04: one more pinned tool for a small gain; revisit on evidence |
| Special work on precompiling or caching the module | It compiles in milliseconds [P]; V8 does not cache modules under 128 KB anyway [F] |
| Memory-mapped pack files | Node has no memory mapping without a native module (R2, PERF-IO-04). Positional reads straight into the arena work [P] and the operating system's page cache does the rest |
| Per-cell horizon maps for the whole pack | 8 bytes or more per cell is 3.2 GB for one 20 km layer [A]; more than the whole terrain budget (R2, PERF-TER-14). The max pyramid stays |
| Exact incremental viewshed when the observer moves | I know of no cheap exact method [U]; every ray changes when the origin moves. Approximate reuse would change results. Use the preview tier, nearest-sector-first refinement and latest-wins cancellation (R2, PERF-MEM-09) with IMP-07 |
| Cached cluster graphs in the style of HPA* | Slope cost depends on direction, so entrance costs differ each way, and each obstacle edit invalidates clusters. The two-pass corridor search with IMP-15 gets most of the gain for far less code |
| Persistent disk cache for slope and cost tiles | Recomputing a 5 x 5 km window costs about 0.15 s on one thread [A on P: 25 million cells x 2.6 ns, plus three classes x 0.9 ns]; reading 75 MB back from disk costs about the same [A on E]. No gain, more states |
| Arrow as an in-app dependency | A 500-run batch with 50 metrics is 25,000 numbers [A]. `apache-arrow` 21.2.0 [F] is a large general library for a problem typed arrays already solve |
| Streaming quantile sketches | 500 runs sort exactly in microseconds |
| MapLibre inside a worker on an OffscreenCanvas | Not a supported MapLibre mode [U]; input and DOM coupling |
| GPU for any simulation or stored result; unsafe WebGPU switches; float or polar GPU viewshed | GPU-01, GPU-02, GPU-04 |
| `cargo-auditable` | WASM-40: no dependencies to list; the build manifest records the same facts |
| Bit-for-bit reproducible installers | Signing and installer timestamps prevent it without disproportionate work [U]. Reproducibility is claimed for the kernel module and packs, and hashes are recorded for the rest |

---

## 13. Contradictions with the build plan and round 1

| # | Text | Finding | Suggested change |
|---|---|---|---|
| D1 | `03-performance.md` section 4: "TypeScript first", a 20 % trigger and a 1.5 times adoption rule; M2 "first WebAssembly evaluation", M8 "second WebAssembly evaluation"; risk 8 | Superseded by the owner's decision | Replace with: Rust/Wasm kernels from their first milestone, TypeScript reference, parity gate. The evaluations become the M0 spike and the M2 and M8 parity gates. Risk 8 becomes "second implementation drifts", answered by IMP-02 |
| D2 | `03-performance.md` section 4 and R2 PERF-TER-06, PERF-REN-11: no GPU analysis; "not recommended"; "no action" | Superseded: optional, display-only, toggled. R2's objection (results vary by GPU) does not apply to an integer shader checked for exact parity (GPU-04, GPU-06) | Add section 11 as the GPU plan; keep "GPU output never enters state" unchanged |
| D3 | R2 PERF-WASM-01: the bar "will probably be met only by the viewshed and tile derivation" | Probe: scalar viewshed 1.2 to 1.4; cost tiles 3.0 with no SIMD; random numbers 1.8 to 2.0 | Use the section 4 ratios in the milestone plans |
| D4 | R2 PERF-WASM-03 item 1 and PERF-WASM-04: the factory can "later" return a `WebAssembly.Memory`; per-worker scratch regions | The memory is a `WebAssembly.Memory` from M2. Scratch regions are not enough: each instance also needs its own stack pointer, and kernels may have no allocator or mutable statics (WASM-13) [P] | Add the stack rule and the stress test to M0 |
| D5 | R2 PERF-WASM-06: Rust without a binding generator | Confirmed, with a wrinkle: declaring a shared memory import needs `+atomics`, which stable Rust accepts with an "unstable feature" warning (WASM-05) [P] | M0 spike on 1.100.1; fallback target named |
| D6 | R2 PERF-BLD-04: unpack WebAssembly modules from ASAR | Inside the archive is better for a small file read once, and gains integrity cover | WASM-53 |
| D7 | R2 section 14: unverified whether `fs.read` fills a shared view | It does on Node 22, for a view over a shared `WebAssembly.Memory` [P] | Repeat on Node 24 at M0 |
| D8 | R3 SIM-OWN-01: Rust's `HashMap` is randomly seeded; "no imports beyond `draw` and logging" | On `wasm32-unknown-unknown` hash maps are not randomised [F], so the hazard hides there. Kernels should import nothing at all; draws come from the Rust generator | Ban by lint; no `draw` import |
| D9 | `01-milestones.md` M0 and the rule that end-to-end tests drive the packaged app; "CPU is the target" | Since Chrome 141 there is no automatic software WebGL on Linux, and Windows uses WARP [F]. GPU-less CI runners need `--enable-unsafe-swiftshader`, and a Linux machine without a working GPU driver cannot draw the map | State a minimum: a GPU with working WebGL2 drivers is required for the map; "CPU is the target" refers to computation. Add the switch to the test launcher only |
| D10 | `01-milestones.md` versions table and the offline and supply-chain track | No Rust toolchain, `cargo vendor` or `cargo-deny` | Add Rust 1.100.1, the cargo workspace and the checks of WASM-40 at M0; M0 grows from M toward L |
| D11 | The brief for this research: "wasm-pack was archived" | The organisation was archived; `wasm-pack` moved and still releases (0.15.1, October 2026) [F] | No effect: it is not used |
| D12 | `03-performance.md` budgets: viewshed 100 ms at 800 m | The probe's Rust R2 took 21 to 26 ms on one thread with simpler sampling [P] | Keep the budget; tighten only after the M2 measurement on the reference machine |

---

## 14. What changes in each milestone

| Milestone | Additions from this file |
|---|---|
| M0 | Rust toolchain and cargo workspace in `pnpm check` and CI (WASM-40). Spikes as tests: shared-memory module on Rust 1.100.1 on both systems (WASM-05); three workers, private stacks, zero corruption (WASM-13); streaming compile through `app://` with the right content type and policy (WASM-16); positional read into the arena on Node 24; commit charge of the fixed memory on Windows (WASM-14). Hardware probe records the WebGPU adapter (GPU-03). Overlay skeleton and diagnostics file (IMP-18, IMP-20). Build manifest with kernel hash (IMP-21) |
| M2 | Arena on `WebAssembly.Memory` (WASM-12); layout generator (IMP-03); `KernelSet` with both implementations (WASM-11); Rust kernels for sight line, viewshed R2 and R3, slope band, tile decode, pyramid; parity vectors, property tests, nightly fuzz (WASM-24); self-test and fallback (IMP-01); capture and replay (IMP-04); layer cache (IMP-07); Zstandard benchmark (IMP-26) |
| M3 | Journal and atomic save (IMP-19); OffscreenCanvas icon path (IMP-23) |
| M5 | Rust cost tiles, A*, exposure; route cache, cost fields, coarse tier cache (IMP-14, IMP-15); idle precompute (IMP-16); the optional GPU layers with toggle and parity (GPU-02 to GPU-10); nightly Miri (IMP-28) |
| M6 | Persistent cache for reference layers (IMP-17); products always computed on the CPU (GPU-02) |
| M7 | Entity columns and display slots inside the shared memory (WASM-12); zero-allocation gate (IMP-10) |
| M8 | Rust visibility service (WASM-33) with grids, bitsets and sorted batches (IMP-09, IMP-11, IMP-12); Threefry in both languages (WASM-34); digest matrix gains the kernel dimension (WASM-24); kernel hash in `run.json` (IMP-21) |
| M10 | Dirty pair rows for smoke and breaches (IMP-08); stationary-observer raster only if needed (IMP-25) |
| M12 | Snapshot cadence used for branching (IMP-13) |
| M13 | Columnar batch results (IMP-24); heatmaps by WebGL2 shader (GPU-05); batch process has its own shared memory and per-worker entity blocks (WASM-12) |
| M14 | Certification reads the overlay and diagnostics; GPU self-test record on the owner's hardware; installers carry the canonical module (WASM-40) |

---

## 15. Not verified

- Anything on Electron 45, Chromium 156, Node 24 or 26, Windows, or the owner's hardware. All probes ran on Linux, Node 22.23.5, Rust 1.97.0.
- That Rust 1.100.1 still accepts `+atomics` on stable with only a warning, and that `wasm32-wasip1-threads` still ships (WASM-05). Both worked on 1.97.
- That passive data segments are initialised once under `--shared-memory` in this configuration (WASM-13); I relied on linker behaviour I know, and the probe ran correctly with constant tables.
- Windows commit accounting for a large fixed shared memory (WASM-14).
- Posting a `WebAssembly.Module` to Web Workers in Electron 45 (verified only for Node `worker_threads`).
- V8 code caching of WebAssembly for the `app://` scheme (WASM-16); the V8 article is from 2019.
- The DWARF extension with Rust output, and loading it in Electron's DevTools (WASM-06); profiler naming of WebAssembly frames.
- `wasm-opt`'s effect: the npm package installed without a runnable binary in my environment, so nothing was measured.
- The validator command that restricts WebAssembly features (WASM-22); native `cargo test` requirements on Windows; `cargo-deny` offline advisory handling.
- Every WebGPU performance figure: no GPU was available. The claim that an integer WGSL shader gives identical bits on every GPU is by construction and must be proven by GPU-06.
- The switches that expose a software adapter to WebGPU in Electron 45 for CI (GPU-10); lavapipe on CI images.
- Whether Electron 45 on Linux follows Chrome's WebGPU defaults exactly; Electron's handling of the SwiftShader fallback beyond the cited fix.
- `--enable-unsafe-swiftshader` with Playwright and Electron 45 (D9).
- Speed-ups marked [E] in sections 2 and 12, the effort figures in WASM-42, and the size estimate in WASM-50.
- The Chrome DevTools, V8 code-cache and SwiftShader pages are older documents; several other pages were stored copies up to a few weeks old.
- The decisions treated as requirements come from the task brief and stored project memory; the build-plan files do not yet contain them.

---

## 16. Sources

Read on 9 December 2026 unless marked.

**Rust.** Release list (1.100.1, 27 November 2026): https://blog.rust-lang.org/releases · Sunsetting the rustwasm organisation: https://blog.rust-lang.org/inside-rust/2025/07/21/sunsetting-the-rustwasm-github-org · `wasm32-unknown-unknown` platform page: https://doc.rust-lang.org/stable/rustc/platform-support/wasm32-unknown-unknown.html · `wasm32-wasip1-threads` platform page: https://doc.rust-lang.org/stable/rustc/platform-support/wasm32-wasip1-threads.html · Reference, target features: https://doc.rust-lang.org/reference/attributes/codegen.html · Default WebAssembly target features (2024): https://blog.rust-lang.org/2024/09/24/webassembly-targets-change-in-default-target-features/ · Undefined symbols change (Rust 1.96): https://blog.rust-lang.org/2026/04/04/changes-to-webassembly-targets-and-handling-undefined-symbols/ · crates.io API for `wasm-bindgen` 0.2.130, `wasm-pack` 0.15.1, `cargo-deny` 0.22.3, `cargo-auditable` 0.7.8, `cargo-about` 0.9.3, `libm` 0.2.16, `dlmalloc` 0.2.14, `talc` 5.2.0, `wee_alloc` 0.4.5: https://crates.io/api/v1/crates/wasm-bindgen (and the same path per crate) · wasm-pack 0.14.0 release notes: https://newreleases.io/project/github/drager/wasm-pack/release/v0.14.0 · Life after wasm-pack (September 2025): https://nickb-dev.pages.dev/blog/life-after-wasm-pack-an-opinionated-deconstruction · cargo-deny: https://github.com/EmbarkStudios/cargo-deny · Reproducible Rust-to-WebAssembly builds: https://docs.internetcomputer.org/guides/canister-management/reproducible-builds.md

**WebAssembly in V8, Chromium, Node, Vite.** Code caching for WebAssembly: https://v8.dev/blog/wasm-code-caching · Debug C/C++ WebAssembly in DevTools: https://developer.chrome.com/docs/devtools/wasm · Node ECMAScript modules, Wasm modules section (documentation for 26.14): https://nodejs.org/api/esm.html · Vite features, WebAssembly: https://vite.dev/guide/features.md · npm registry for `binaryen` 132.0.0, `apache-arrow` 21.2.0, `@uwdata/flechette` 2.8.1, `vite-plugin-wasm` 3.6.0.

**Electron.** Multithreading (native modules in workers): https://electronjs.org/docs/latest/tutorial/multithreading · Release archives, sizes by HTTP HEAD: https://github.com/electron/electron/releases/download/v45.7.0/electron-v45.7.0-win32-x64.zip and https://github.com/electron/electron/releases/download/v45.7.0/electron-v45.7.0-linux-x64.zip · SwiftShader preload fix (WebGPU fallback on Windows): https://releases.electronjs.org/pr/53174

**WebGPU.** Implementation status (stored copy of 13 November 2026): https://github.com/gpuweb/gpuweb/wiki/Implementation-Status · New in WebGPU 144: https://developer.chrome.com/blog/new-in-webgpu-144.md.txt · 147 and 148: https://developer.chrome.com/blog/new-in-webgpu-147-148?hl=en · 155 and 156: https://developer.chrome.com/blog/new-in-webgpu-155-156.md.txt · 136 (`isFallbackAdapter`): https://developer.chrome.com/blog/new-in-webgpu-136 · `requestAdapter`: https://developer.mozilla.org/docs/Web/API/GPU/requestAdapter · Troubleshooting: https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips · Intent to remove the SwiftShader WebGL fallback: https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM · Using Chromium with SwiftShader: https://chromium.googlesource.com/chromium/src/+/da170c2267b2201954efe1c8fa5d2d89ab09f7bf/docs/gpu/swiftshader.md · Total viewshed on multiple GPUs: https://arxiv.org/pdf/2003.02200

**Project files.** `build-plan/00-overview.md`, `01-milestones.md`, `03-performance.md`; `tech-plans/research/R2-performance-patterns.md`; `tech-plans/research/R3-simulation-architecture.md` (sections 1 and 14, and the findings table).

**Probes.** Rust and JavaScript sources, built and run today under `/tmp/probe` on the research VM; not kept.

