# M0 Foundations: technical plan

Written 9 December 2026. This plan follows `tech-plans/00-shared-decisions.md` (cited as "shared decisions") and the approved build plan (`build-plan/01-milestones.md`, section "M0 Foundations"). Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into the five research files. No repository exists yet; every path below is a path to create.

Evidence labels used in this plan: **[E]** an estimate to be replaced by a measurement in this milestone; **[U]** a fact taken from the research files that nobody has verified on Electron 45, on Windows, or on the owner's machine. Every [U] item is covered by a spike in section 10.4 with a pass criterion and a fallback.

The npm scope is `@miltiadis`, the application id `gr.miltiadis.app` and the database `application_id` 0x4D4C5444 ("MLTD"), all set by shared decision 2.10 (review D4). Changes made after the foundation review of 10 December 2026 (`docs/reviews/2026-12-10-foundation/`) are listed in section 1.4, rows 16 onwards, each with its review item id.

---

## 1. Outcome and scope

### 1.1 Goal

The build plan's goal is kept word for word: **every rule in the design is a failing check, and the riskiest platform assumptions are proven.** At the end of M0 the repository holds almost no product code. It holds the guard rails (compiler flags, lint rules, boundary rules, tests of those rules, budgets, gates), the shell they protect (an Electron window with an empty map, loaded from an isolated `app://` origin), and a spike report that turns each unverified platform assumption into "passes" or "fallback taken".

### 1.2 In scope

| # | Item | Source |
|---|---|---|
| 1 | pnpm workspace with six packages (`domain`, `terrain`, `sim`, `symbology`, `app`, `tools`), TypeScript project references, TypeScript 7 to compile and 6 for lint | Build plan work package 1; STD-TS-01, -02, -12 |
| 2 | ESLint flat config: package-boundary rule, the `Math` allow-list and `**` ban, `Date` and `Intl` bans, comment-tag rule, SQL rules; Steiger on the renderer | Work package 2; SIM-DET-02; STD-CMT-06; DB-51 |
| 3 | Electron main and preload: `app://` scheme with isolation headers, content security policy (CSP), request blocking, fuses, typed inter-process communication (IPC) | Work package 3; STD-SEC-01 to -10 |
| 4 | Empty map page (`app:pages/plan`, `app:widgets/map-canvas`, `app:shared/map-adapter`) | Work package 4 |
| 5 | Offline zero-request test, licence report, thin installer build | Work package 5; PA-10 |
| 6 | Benchmark harness, hardware probe, budget file, three gate kinds with operation counters | Work package 6; PA-1; PERF-MSR-01, -02, -03, -09 |
| 7 | Platform spikes written as permanent tests | Work package 7 |
| 8 | Rust toolchain pinned, cargo workspace `crates/`, `cargo vendor`, `cargo-deny`, the raw WebAssembly (Wasm) interface, the shared-memory spike | Shared decisions 3.1, 3.9 item 1; WASM-01 to -16, -40 |
| 9 | Catalogue database engine spike, the `SqlDriver` port, the database worker thread, migration `0001_foundation` | Shared decisions 3.6; DB-10 to -17, DB-39, DB-58 |
| 10 | WebGPU adapter probe; minimum-graphics check for hardware WebGL2 | Shared decisions 3.5, 3.8; GPU-03 |
| 11 | Performance overlay skeleton and local diagnostics with export | Shared decisions 3.8; IMP-18, IMP-20 |
| 12 | Build manifest with the kernel module hash | IMP-21 |
| 13 | Comment standard, README, `AGENTS.md`, `CLAUDE.md` and decision-record set-up for the whole project | Shared decisions section 4; STD-CMT; STD-REPO-03 |
| 14 | Internationalisation (i18n) with ICU MessageFormat from the first string | Shared decisions 3.8; STD-I18N-01 |
| 15 | Continuous integration (CI) on Windows and Linux running `pnpm check`: Linux jobs in an `ubuntu:22.04` container pinned by digest on the `ubuntu-24.04` runner (the Linux floor), Windows jobs on `windows-2022`; triggers, job graph, caches and tiers of section 11.6 | Build plan rules for every milestone; STD-REPO-04; shared decisions 2.9 and 2.10; review D2, D3 |
| 16 | Design tokens from one Design Tokens Community Group file, generated to CSS and TypeScript; Inter and JetBrains Mono bundled with a glyph test | Shared decisions 2.10 (themes) and 3.8; review U2, U10 |

### 1.3 Out of scope

- Any feature: no terrain pack, no measuring, no scenario, no simulation.
- Real kernels. M0 ships two self-test kernels and one small real one (SHA-256 block compression, section 4.1). Sight line, viewshed, slope and tile decode arrive at M2 as the shared decisions state.
- The generated memory layout (IMP-03) and the `KernelSet` interface (WASM-11). M0 uses a small hand-written layout for the spike; M2 replaces it.
- The catalogue indexer, library folders and search. M0 creates the tables of `0001_foundation` and uses only `setting` (DB-58).
- GPU analysis layers and the GPU toggle (M5). M0 only probes and records.
- Greek translations of product screens (M3). M0 fixes the message format and proves Greek plural handling with a test locale.
- Code signing. The thin installer is unsigned at M0 and stays unsigned until the signing route of M14 question 1 is set (shared decision 2.10; open question 4).
- Model content for engagement outcomes. It belongs to the owner and is outside every plan.

### 1.4 Changes against the approved build plan

Nothing in the build plan's M0 section is dropped. The table lists every difference and why.

| # | Build plan text | This plan | Why |
|---|---|---|---|
| 1 | Size M | Size L | Shared decisions 3.9 item 1: Rust toolchain, cargo workspace, shared-memory spike, database spike, WebGPU probe. Estimated extra effort 4 to 6 working days for Rust (WASM-42) and 2 to 3 for the database [E] |
| 2 | "Ban list for `Math`, `Date` and `Intl`" | An allow-list of the 12 exact `Math` members, plus a ban on `**` and `**=`, plus the build plan's `Date` and `Intl` bans | A ban list misses `**`, which uses the same approximated operation as `Math.pow` (R3 finding C1). An allow-list also bans future `Math` members by default (SIM-DET-02) |
| 3 | "Data and schema: benchmark result and hardware profile JSON only" | Adds: budget file, build manifest, diagnostics record, spike report, settings, `catalogue.db` migration `0001`, the spike memory layout | Shared decisions 3.6 and 3.8 |
| 4 | "One fixed byte string hashes the same on Node 24, Node 26 and Electron" | Same test; the hash is named: SHA-256. It also runs on three implementations (TypeScript, Rust/Wasm, Node `crypto`) | Shared decisions 3.2 settle the digest as SHA-256. R3 SIM-LOG-04 notes SHA-256 is not reachable the same way in every runtime, so `domain` carries a pure TypeScript version behind a port |
| 5 | Run digest hash "vendored WebAssembly" as a separate module (WASM-10, R4 section 2, written before the SHA-256 decision) | SHA-256 block compression is a 60-line integer kernel inside our own `kernels.wasm`; no third-party hash module is vendored | The decision for SHA-256 removed the reason for a vendored XXH3 module. Our own kernel has no dependency, fits every kernel rule (WASM-21), and gives the M0 parity harness a real payload. Which implementation computes the run digest in each host is decided at M8 on the M0 benchmark numbers |
| 6 | `app://` hosts mapped to roots (`app://bundle/`, `app://pack/<id>/` in STD-SEC-02) | One origin, `app://bundle`. Mounted folders appear under reserved first path segments (`app://bundle/~probe/…` now, `app://bundle/~pack/<id>/…` at M1) | PA-2's cost line says "all assets same-origin". A second host is a second origin: every fetch to it would need cross-origin headers and a wider CSP. One origin keeps `connect-src 'self'` and the isolation headers simple |
| 7 | Fallback for isolation: "a Chromium feature switch" | Kept, and made exact in spike S-01 | |
| 8 | "Touch is injected through the Chrome DevTools Protocol" | Kept, with two further fallbacks in spike S-06 | Playwright's Electron support is experimental (STD-TEST-10) |
| 9 | End-to-end tests "drive the packaged app" | The end-to-end build differs from the release build by one fuse (`nodeCliInspect`). A fuse read-back test and a smoke test cover the release artefact | Playwright cannot attach when that fuse is off (R1 finding 1) |
| 10 | Offline test: "zero non-local requests" | The check observes the process from outside (Chromium's network log on both systems, a network namespace on Linux) as well as from inside | A request filter inside the app cannot see all Chromium traffic (R1 finding 11) |
| 11 | No statement on graphics hardware | Minimum: hardware WebGL2. Software WebGL gives a warning state; no WebGL2 gives a blocking message. The CI launcher alone passes `--enable-unsafe-swiftshader` | Chromium no longer falls back to software WebGL on Linux (R4 finding D9; shared decisions 3.5) |
| 12 | Strings "externalised from M0" | Also: the message format is fixed at M0 as ICU MessageFormat | The format must be fixed before the first string is written (R1 finding 6) |
| 13 | Versions table | Adds Rust 1.100.1, `cargo-deny` 0.22.3, `cargo-about` 0.9.3, Zustand 5.1.0, `babel-plugin-react-compiler` 1.0.0, `react-aria-components` 1.23.0 (the version on 10 December 2026; the real pin is set at T16 under the release-age rule). Other added tools are pinned at their task and marked "not in the verified table" | WASM-01, WASM-40, STD-REACT-01, -04; shared decision 2.11 |
| 14 | Screens: "None; the shell of the Map workspace" | The shell, plus two developer surfaces that are not in the approved mock-ups: the performance overlay (hidden by default) and a small "About and diagnostics" dialog | IMP-18, IMP-20, IMP-21. The demo step "run the hardware probe and read its report" needs a place to start it. Open question 6 asks the owner to confirm |
| 15 | Budgets in `03-performance.md` | Restated for 4 to 6 cores and 8 GB as estimates; replaced by measurements when the probe runs on the owner's machine | Shared decisions 3.5 |
| 16 | CI on both systems, no design given | Section 11.6: triggers per branch and tier, a build-once job graph, caches, runner images (`ubuntu:22.04` container pinned by digest on `ubuntu-24.04`; `windows-2022`), installers only on the full tier, `ci-ratio` and the offline build on `main` and nightly, the public-repository workflow rules and a workflow lint. T02 rewritten; new exit item on the 10-minute tier | Review D2, D3; shared decision 2.10 |
| 17 | Names open (npm scope, installer identity, database id) | `@miltiadis`, `gr.miltiadis.app` with the user-data folder `Miltiadis`, `application_id` 0x4D4C5444 ("MLTD") in T01, T15 and T17; open question 1 closed | Review D4; shared decision 2.10 |
| 18 | Not covered | `pnpm check:changed` defined (section 7.9) and created in T01; one `ci/setup.sh` for CI and agent environments; T01 extends the root `AGENTS.md` that the pre-M0 pull request created | Review D8, D16 |
| 19 | Not covered | Release-age rule: each dependency is pinned to its newest version at least 7 days old on the day of its task; real pins go in the task evidence and ADR-0031 | Review D10; shared decisions 6.1 |
| 20 | Decision texts open | ADR-0001 to ADR-0016 come from `docs/decisions/sources/design-proposal-2026-12-09.md`, ADR-0017 to ADR-0026 from `docs/decisions/sources/amendments-PA-1-to-PA-10.md`, all accepted. Open questions 1, 3 and 7 closed | Review D5, D17; shared decisions 2.10, 2.11 |
| 21 | Base components with no library | Built on React Aria Components (section 8). Spike S-11 adds a React Aria dialog and popover under `style-src 'self'`. The entry-chunk budget is re-checked with the library (section 5.1) | Review U1, D6; shared decisions 2.11, 3.8 |
| 22 | `Banner` and `ProgressBar` in `shared/ui` | `Callout` (the design-system name) replaces `Banner`; `ProgressBar` stays and is added to the design-system component list, because `Meter` is a value in a range, not progress | Review U6 |
| 23 | `app/styles/tokens.css` with no source | New task T31: `docs/design/tokens/tokens.json` (Design Tokens Community Group format, primitive and semantic layers, dark theme now, day and night slots), the `pnpm tools tokens` generator, a stale-output check in CI, `tokens.py` reads the JSON | Review U2, U7; shared decisions 2.10, 3.8 |
| 24 | No fonts named | T19 bundles Inter (variable) and JetBrains Mono as WOFF2 with pinned versions and OFL notices, and adds the glyph-coverage test over the locale files | Review U10; shared decision 3.8 |
| 25 | Probe: isolation, buffers, workers, ranged reads, graphics | Adds four kernel probe loops (sight-line walk, A* expansion, Threefry, record encode) and a 5-minute, 3-worker sustained run on mains power; the report publishes a derating factor against the cloud-VM figures of R2 and R4 | Review S1, N1 |
| 26 | `ref-machine` gates with no procedure | Two gate modes (shared decisions 6.1); `docs/runbooks/reference-machine.md` written in T25; owner stop A after T29; Windows timings reported, not gated, until M14 | Review D7 |
| 27 | Redundancy report with no mutation tool installed | T25 pins Stryker under the release-age rule and spike S-21 proves its Vitest runner with Vitest 5; fallback: per-test coverage with Vitest | Review D13 |
| 28 | S-06 proves drag and pinch | S-06 also proves long press; section 8 follows the input contract of shared decisions 6.3 | Review U11 |
| 29 | S-01 to S-03 in T21 | S-01 and S-03 run at T13, S-02 at T16, through a small spike launcher; T18 moves them into the Playwright spike suite. Electron 45 facts recorded in section 11.1 | Review part D, no-regret list |
| 30 | No rule for test fixtures | Shared decisions 6.4 applies from M0: `fixtures.lock.json` and its check in T25 | Review A12 |
| 31 | Test budget by count only | `tests/budget.json` also carries total seconds per layer and per tier (`test-strategy.md` Rule 4) | Review D15 |

---

## 2. Architecture

### 2.1 Repository layout

```
/
  package.json  pnpm-workspace.yaml  pnpm-lock.yaml       workspace, catalog, hardening (section 11.3)
  tsconfig.base.json  tsconfig.json                        base flags; solution file with six references
  eslint.config.js  vitest.config.ts  commitlint.config.js
  .editorconfig  .gitattributes  .node-version             LF everywhere; fixtures marked binary (STD-REPO-06)
  rust-toolchain.toml  Cargo.toml  Cargo.lock              cargo workspace root (WASM-40)
  .cargo/config.toml  clippy.toml  rustfmt.toml  deny.toml  about.toml
  AGENTS.md  CLAUDE.md  README.md  CHANGELOG.md
  crates/
    tk-core/        terrain kernels, #![no_std]; at M0 one checksum routine used by the self-test
    sk-core/        sim kernels, #![no_std]; at M0 SHA-256 block compression
    kernels-wasm/   the only crate with exports and `unsafe`; abi.json lists the exports
    kernels-check/  native tests and known-answer vectors; dev-dependencies only
  packages/
    domain/  terrain/  sim/  symbology/  app/  tools/
  vendor/cargo/     output of `cargo vendor` (dev-dependencies only), committed
  .github/workflows/  the CI workflows of section 11.6
  ci/               setup.sh (CI and agent environments), pinned tool versions, container digest, checksums
  tests/            budget.json (test budget), fixtures.lock.json (shared decisions 6.4)
  docs/
    INDEX.md  glossary.md
    standards/      comments.md, typescript.md, rust.md, review-checklist.md
    decisions/      MADR 4.0.0 records (section 9.5)
    formats/        one page per persisted format added in section 3
    spikes/         M0-spike-report.md and the per-system JSON reports
    demos/          M0-demo.md
    performance/    budgets-restated-M0.md
    runbooks/       reference-machine.md (section 5.5)
    design/tokens/  tokens.json, the one token source (section 8, T31)
```

The cargo workspace sits beside the pnpm packages, so the build plan's rule of six packages stands (shared decisions 3.1).

### 2.2 Packages and what each holds at M0

| Package | Runs in | Holds at M0 | May import |
|---|---|---|---|
| `@miltiadis/domain` | Every runtime | Brands, `Result`, error classes, byte helpers, the `Hasher` port and the TypeScript SHA-256, the exact-`Math` module, the `Settings` port, Zod schemas for the files in section 3 | Zod only |
| `@miltiadis/terrain` | Web Worker, Node, utility process | The kernel module loader, the spike memory layout, the kernel self-test. Sub-path `@miltiadis/terrain/kernels` | `domain` |
| `@miltiadis/sim` | Web Worker, Node, utility process | The Wasm-backed `Hasher` adapter and its parity test; the four kernel probe loops of section 4.9 (sub-path `@miltiadis/sim/probe-loops`) | `domain`, `terrain` |
| `@miltiadis/symbology` | Web Worker | Skeleton only: entry file, README, `AGENTS.md` | `domain` |
| `@miltiadis/app` | Electron main, preload, renderer, workers, utility process | The shell: sections 2.4 and 2.5 | `domain`; types from engines anywhere; engine run-time code only in `workers/` and `main/probe/` |
| `@miltiadis/tools` | Node 24 and 26 | Benchmark harness and gate, kernel build and module checks, local ESLint rules, licence report, offline test, documentation checks, release checks | Everything except `app` |

`domain` imports nothing from a database, the DOM or Node (shared decisions 3.1). Feature-Sliced Design (FSD) v2.1 governs only `packages/app/src/renderer/` (STD-FSD-08).

### 2.3 Crates

| Crate | Kind | Content at M0 | Third-party dependencies |
|---|---|---|---|
| `tk-core` | `#![no_std]` library | `checksum_u16(&[u16]) -> u32` | None |
| `sk-core` | `#![no_std]` library | `sha256::compress(&mut [u32; 8], &[u8])` | None |
| `kernels-wasm` | `cdylib` for `wasm32-unknown-unknown` | `mem.rs` (the one memory-access module), `exports.rs`, `selftest.rs`, `abi.json` | None |
| `kernels-check` | Native test crate | Known-answer vectors read from the same files as Vitest; one property test | `proptest`, vendored (pinned at task T10; not in the verified table) |

Kernel crates have no allocator, no mutable statics and no imports except the memory (shared decisions 3.4; WASM-04, WASM-13). A property-test crate is taken as a dev-dependency at M0 on purpose: it makes `cargo vendor`, the offline build, `cargo-deny` and the licence report run against a real dependency tree now, not for the first time inside M2.

### 2.4 Processes and threads at M0

| Process or thread | Started | Job at M0 | Node access |
|---|---|---|---|
| Main process | At launch | Window, `app://` handler, IPC handlers, security lock-down, diagnostics writer, probe orchestration | Yes |
| Database worker thread (inside main) | At launch, in parallel with window creation | Owns the single read-write connection to `catalogue.db` (DB-14) | Yes |
| Renderer main thread | With the window | React shell, MapLibre drawing, performance overlay | No (sandboxed) |
| MapLibre worker | By MapLibre | Its own tile work; one worker (R2 thread table) | No |
| Probe Web Worker | Only while the probe or a spike runs | Isolation check, shared buffers, ranged reads, Wasm instantiation with a private stack | No |
| GPU probe Web Worker | Once, after the first map frame, then terminated | WebGPU adapter probe (GPU-03 steps 1 to 4) | No |
| Probe utility process and its worker threads | Only while the probe or a spike runs | Proves `worker_threads`, `node:sqlite` and shared Wasm memory in a utility process | Yes |

Nothing at M0 keeps more than the main thread, the MapLibre worker and the database thread alive during normal use. That respects the 4-core thread plan in shared decisions 3.5 before any engine exists.

### 2.5 Module map

Engine packages.

| Path | Content |
|---|---|
| `packages/domain/src/index.ts` | Public entry; named exports only (STD-TS-10) |
| `packages/domain/src/core/brand.ts`, `result.ts`, `errors.ts`, `assert-never.ts` | `Brand`, `Result`, `UserError`, `DataError`, `InvariantError`, `AbortError` (STD-TS-05, -06, -08; STD-ERR-01) |
| `packages/domain/src/bytes/endian.ts`, `hex.ts` | `assertLittleEndian()`, `toHex`, `fromHex` (SIM-DET-08) |
| `packages/domain/src/hash/hasher.ts` | The `Hasher` port |
| `packages/domain/src/hash/sha256.ts` | The TypeScript reference SHA-256 |
| `packages/domain/src/det-math/exact.ts` | The only module in engines that touches `Math`; re-exports the 12 exact members with contracts |
| `packages/domain/src/ports/settings.ts` | The `Settings` port (DB-46) |
| `packages/domain/src/schemas/*.ts` | Zod schemas; a sub-project with `isolatedDeclarations` off (STD-TS-12) |
| `packages/domain/src/testing/` | Sub-path `@miltiadis/domain/testing`: seeded integer generator, builders, the throwing-`Math` guard |
| `packages/terrain/src/kernels/abi.generated.ts` | `GENERATED:` from `crates/kernels-wasm/abi.json` |
| `packages/terrain/src/kernels/wasm-types.d.ts` | Minimal ambient `WebAssembly` types (engines compile without the `dom` lib) |
| `packages/terrain/src/kernels/memory-plan.ts` | The spike memory layout of section 3.8 |
| `packages/terrain/src/kernels/load.ts` | `compileKernels`, `instantiateKernels` |
| `packages/terrain/src/kernels/self-test.ts` | Known answers run at attach (the seed of IMP-01) |
| `packages/sim/src/digest/sha256-wasm.ts` | `Hasher` over the `sk_sha256_compress` export |
| `packages/sim/src/probe-loops/sight-line.ts`, `astar.ts`, `threefry.ts`, `record-encode.ts` | Measurement loops for the hardware probe (section 4.9). Not kernels; the real kernels of M2, M5 and M8 replace them in the probe |

`packages/app`.

| Path | Content |
|---|---|
| `src/main/index.ts` | Composition root of the main process (STD-PAT-15) |
| `src/main/window/window-options.ts`, `create-window.ts` | The options object that the unit test asserts (STD-SEC-01) |
| `src/main/protocol/scheme.ts`, `handler.ts`, `roots.ts`, `range.ts`, `headers.ts`, `mime.ts` | The `app://` scheme (section 4.5, 4.6) |
| `src/main/security/lockdown.ts`, `switches.ts` | Navigation, window, permission and request blocking (STD-SEC-04, -05) |
| `src/main/ipc/register.ts`, `sender.ts`, `handlers/*.ts` | One helper registers every channel (STD-SEC-06) |
| `src/main/storage/driver.ts` | The `SqlDriver` port |
| `src/main/storage/node-sqlite-driver.ts` | The only file that imports `node:sqlite` |
| `src/main/storage/worker.ts`, `client.ts`, `open.ts`, `migrate.ts`, `fingerprint.ts` | Database thread, its message client, opening sequence, migration runner, schema fingerprint |
| `src/main/storage/migrations/0001_foundation.sql`, `index.ts`, `checksums.json` | The migration, the explicit list, the committed hashes |
| `src/main/storage/queries/define-query.ts`, `settings.ts`; `repos/settings-repo.ts` | Typed statements (DB-44) and the `Settings` adapter |
| `src/main/diagnostics/log.ts`, `export.ts`, `zip-store.ts` | Rotating JSON Lines log and the export bundle |
| `src/main/probe/hardware-probe.ts`, `probe-file.ts`, `utility-entry.ts` | Probe orchestration, the seeded probe file, the utility process entry |
| `src/preload/index.ts` | One frozen object, one function per channel (STD-SEC-07) |
| `src/ipc-contract/names.ts` | Channel names only; the preload imports this file and nothing else from the contract |
| `src/ipc-contract/define-channel.ts`, `errors.ts`, `app.ts`, `settings.ts`, `diagnostics.ts`, `probe.ts`, `perf.ts`, `index.ts` | Channel declarations with Zod schemas |
| `src/workers/probe.worker.ts`, `gpu-probe.worker.ts` | Worker entry files |
| `src/renderer/index.html`, `main.tsx` | Renderer entry; the first import sets Zod to `jitless` |
| `src/renderer/app/` | `App.tsx`, `providers/`, `map-host/` (the one map instance, STD-FSD-10), `styles/` (`tokens.css`, generated; `fonts/` with the WOFF2 files and their notices) |
| `src/renderer/pages/plan/` | The Plan page: the map region and nothing else |
| `src/renderer/widgets/map-canvas/`, `perf-overlay/`, `diagnostics-panel/` | Section 8 |
| `src/renderer/shared/api/` | The only code that touches the preload bridge |
| `src/renderer/shared/map-adapter/` | The only code that imports MapLibre |
| `src/renderer/shared/worker-client/` | The only code that creates workers |
| `src/renderer/shared/perf/` | Counter block, frame ring, `span()` helper |
| `src/renderer/shared/gpu-probe/` | WebGPU probe client and result type |
| `src/renderer/shared/i18n/`, `config/`, `lib/`, `ui/` | Messages, constants, formatters, base components on React Aria Components; `ui/tokens.ts` (generated) for map, canvas and print colours |
| `e2e/playwright.config.ts`, `e2e/fixtures/`, `e2e/specs/` | End-to-end and spike suites |

`packages/tools`.

| Path | Content |
|---|---|
| `src/cli.ts` | One entry: `pnpm tools <command>` |
| `src/bench/harness.ts`, `registry.ts`, `calibrate.ts`, `stats.ts`, `gate.ts` | Section 5.5 |
| `src/bench/budgets.json`, `src/bench/baselines/` | The budget file and committed baselines |
| `src/bench/probe-report.ts` | Renders a hardware profile as Markdown and restates budgets |
| `src/kernels/build.ts`, `check-module.ts`, `gen-abi.ts` | Kernel build, the checks of WASM-22, the generated ABI file |
| `eslint-plugin-local/index.js`, `rules/*.js`, `fixtures/` | Local lint rules, each with a fixture that must fail |
| `src/licences/report.ts`, `allow-list.json` | Licence report over pnpm and cargo |
| `src/offline/zero-request.ts`, `netlog-scan.ts`, `linux-netns.sh`, `windows-audit.ps1` | Section 10.6 |
| `src/docs/gen-index.ts`, `check-adr-links.ts`, `check-readmes.ts` | Documentation checks (STD-CMT-07, -16, -17) |
| `src/release/build-manifest.ts`, `check-fuses.ts`, `smoke.ts` | Release artefact checks |
| `src/tokens/generate.ts` | `pnpm tools tokens [--check]`: `tokens.json` to `tokens.css` and `tokens.ts` (T31) |
| `src/tests/test-budget.ts`, `fixtures-lock.ts` | The test-budget gate (`test-strategy.md` C2) and the fixture lock check (shared decisions 6.4) |
| `src/ci/workflow-lint.ts`, `ci-times.ts` | The public-repository workflow rules and the tier timing report (section 11.6) |

### 2.6 Ports and adapters at M0

| Port | Defined in | Adapters | Why a port |
|---|---|---|---|
| `Hasher` | `domain/src/hash/hasher.ts` | TypeScript reference (`domain`); Rust/Wasm (`sim`); Node `crypto` (`tools`, `app` main) | SHA-256 is reached differently in each runtime (SIM-LOG-04). Engines see one interface |
| `Settings` | `domain/src/ports/settings.ts` | SQL adapter in `app` main; IPC adapter in `app:shared/api`; in-memory adapter in `domain/testing` | `domain` knows no SQL (DB-46) |
| `SqlDriver` | `app/src/main/storage/driver.ts` | `node:sqlite` (the product); an in-memory `node:sqlite` database in tests; better-sqlite3 13.x only if spike S-12 fails (DB-11) | The engine binding is a release candidate (DB-10) |
| Root registry | `app/src/main/protocol/roots.ts` | The bundle root; the probe root; pack roots at M1 | The handler never sees a path that did not come from the registry |

### 2.7 Data flow

**Start-up.** Main registers the `app` scheme as privileged before `ready`, starts the database thread, and creates the window with `show: false`. The window loads `app://bundle/index.html`. The handler answers with the isolation headers and the CSP. The renderer entry sets Zod to `jitless`, checks for a hardware WebGL2 context, mounts React, and asks `map-host` to create the one MapLibre instance with an empty style. On the first rendered map frame the renderer calls `perf.mark('first-map-frame')`; main computes the cold-start time from the process creation time, writes it to the diagnostics log and prints `READY <milliseconds>` on standard output. After that frame, in idle time, the GPU probe worker runs once and is terminated.

**A settings read.** Renderer store calls `bridge.settings.get('ui.locale')`; the preload forwards to `ipcRenderer.invoke('settings:get', …)`; the main helper checks the sender and parses the request; the handler posts to the database thread; the thread runs one prepared statement and replies; main parses the stored JSON with the setting's schema and returns a `Result`. A write ends with one `settings:changed` event to the window.

**A ranged read (probe and, from M1, packs).** A worker calls `fetch('app://bundle/~probe/probe.bin', { headers: { Range: 'bytes=a-b' } })`. The handler resolves the first path segment through the root registry, checks that the real path lies inside the root, opens a read stream for the range and answers `206`.

**The hardware probe.** The person starts it from the "About and diagnostics" dialog. Main writes the seeded probe file, forks the probe utility process, and asks the renderer to start the probe worker. Each part returns a partial profile. Main merges the parts, validates the result with the `HardwareProfile` schema, writes `hardware-profile.json` to the user-data folder and returns it. `pnpm tools probe:report <file>` turns the file into the Markdown report and the restated budget table.

**The benchmark gate.** `pnpm bench` writes one `bench-result` file. `pnpm bench:gate` reads it with `budgets.json` and the committed baseline, applies the gate kind of each budget, prints a table for the pull request and exits non-zero on any failure.

---

## 3. Data design

Every persisted file has `kind` and an integer `schemaVersion` (STD-SCHEMA-01). Text files are UTF-8 without a byte-order mark, LF line ends, keys in sorted order, integers only except where a measured time in milliseconds needs a fraction (benchmark and probe files are never digested). Each format below gets a page in `docs/formats/`.

### 3.1 Hardware profile, v1

File: `<userData>/hardware-profile.json`; copies are committed under `packages/tools/src/bench/baselines/` for reference machines.

```ts
// packages/domain/src/schemas/hardware-profile.ts
export const GpuProbe = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('unavailable'),
    reason: z.enum(['no-api', 'no-adapter', 'software-adapter', 'limits', 'device-failed']),
    detail: z.string().max(200),
  }),
  z.strictObject({
    status: z.literal('available'),
    vendor: z.string().max(80), architecture: z.string().max(80),
    device: z.string().max(120), description: z.string().max(200),
    isFallbackAdapter: z.boolean(),
    maxTextureDimension2D: z.number().int(), maxStorageBufferBindingSize: z.number().int(),
    features: z.array(z.string().max(60)).max(64),
  }),
]);

export const HardwareProfile = z.strictObject({
  kind: z.literal('hardware-profile'),
  schemaVersion: z.literal(1),
  profileId: Sha256Hex,              // SHA-256 of the canonical text of cpu, memory.totalBytes, os, graphics, runtime
  capturedAtMs: EpochMs,             // wall clock; allowed because this file is never digested
  app: z.strictObject({ version: z.string(), commit: z.string(), flavour: z.enum(['release', 'e2e']) }),
  runtime: z.strictObject({ electron: z.string(), chromium: z.string(), node: z.string(), v8: z.string(), sqlite: z.string() }),
  os: z.strictObject({ platform: z.enum(['win32', 'linux']), release: z.string(), arch: z.string() }),
  cpu: z.strictObject({ model: z.string().max(120), logicalCores: z.number().int().min(1),
                        physicalCores: z.number().int().min(1).nullable() }),
  memory: z.strictObject({ totalBytes: z.number().int(), freeBytesAtProbe: z.number().int() }),
  isolation: z.strictObject({ window: z.boolean(), worker: z.boolean() }),
  buffers: z.strictObject({
    maxSingleSharedBytes: z.number().int(),      // largest single SharedArrayBuffer that allocated
    maxTotalSharedBytes: z.number().int(),       // largest total held in 256 MiB blocks, capped by the probe's safety rule
    maxWasmSharedPages: z.number().int(),        // largest shared WebAssembly.Memory with initial = maximum, in 64 KiB pages
    commitChargedOnReserve: z.boolean().nullable(),   // Windows question of WASM-14; null where not measurable
    atLimit: z.enum(['exception', 'crash', 'not-reached']),
  }),
  rangedRead: z.strictObject({ fileBytes: z.number().int(), sequentialMbPerS: z.number(),
                               range64kP50Ms: z.number(), range64kP95Ms: z.number(),
                               nodeReadIntoShared: z.boolean() }),
  workers: z.strictObject({ scaling: z.array(z.strictObject({ workers: z.number().int(), throughputRatio: z.number() })).max(16),
                            knee: z.number().int(), utilityWorkerThreads: z.boolean() }),
  graphics: z.strictObject({ webgl2: z.boolean(), class: z.enum(['hardware', 'software', 'none']),
                             vendor: z.string().max(120), renderer: z.string().max(200),
                             maxTextureSize: z.number().int(), timerQuery: z.boolean() }),
  webgpu: GpuProbe,
  startup: z.strictObject({ coldFirstMapFrameMs: z.number(), secondMs: z.number().nullable(), thirdMs: z.number().nullable() }),
  frame: z.strictObject({ emptyMapP50Ms: z.number(), emptyMapP95Ms: z.number(), emptyMapP99Ms: z.number() }),
  calibration: z.strictObject({ arithmeticNsPerOp: z.number(), memoryWalkNsPerOp: z.number() }),
  power: z.strictObject({ onBatteryAtStart: z.boolean(), onBatteryAtEnd: z.boolean() }),   // Electron powerMonitor
  kernelLoops: z.strictObject({                  // one worker, section 4.9; checksum asserted in every loop
    sightLineNsPerStep: z.number(), astarNsPerExpansion: z.number(),
    threefryNsPerBlock: z.number(), recordEncodeNsPerRecord: z.number(),
  }),
  sustained: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('not-run'), reason: z.enum(['quick-mode', 'on-battery', 'cancelled']) }),
    z.strictObject({
      status: z.literal('done'), workers: z.literal(3), seconds: z.literal(300),
      windowOpsPerS: z.array(z.number()).length(30),   // all three workers together, one value per 10 s window
      perWorkerLastMinuteOpsPerS: z.number(),         // minutes 4 to 5, divided by 3
      singleSustainedOpsPerS: z.number(),             // one worker alone for 60 s after the 3-worker run
    }),
  ]),
  storage: z.strictObject({ sqliteVersion: z.string(), fts5: z.boolean(), rtree: z.boolean(), walOk: z.boolean() }),
});
```

`physicalCores` is read from `/proc/cpuinfo` on Linux and is `null` on Windows at M0; the scaling knee stands in for it (PERF-MEM-08). On the reference machine (shared decisions 3.5: AMD Ryzen 7 3700U, Pop!_OS 22.04) the expected values are `logicalCores` 8, `physicalCores` 4, `os.platform` `linux`, graphics class `hardware` with an AMD Radeon Vega renderer string, and `memory.totalBytes` near 14 GiB; the probe report states any difference. The profile contains hardware names and no user name, host name or path (STD-LOG-02).

### 3.2 Budget file, v1

File: `packages/tools/src/bench/budgets.json`. It is the single source for budgets (PERF-MSR-09); from M1 the tables in the performance document are generated from it.

```ts
// packages/domain/src/schemas/bench.ts
export const PerfBudget = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(\.[a-z0-9-]+)+$/),   // 'app.cold-start.first-map-frame'
  fixture: z.string(),                                   // 'empty-map', 'sha256-64k', ...
  metric: z.string(),                                    // 'ms', 'bytes', 'blocks', 'mb_per_s'
  stat: z.enum(['value', 'p50', 'p95', 'p99', 'max', 'min']),
  budget: z.number().nullable(),                         // null = recorded only, no absolute limit yet
  unit: z.string(),
  gate: z.enum(['ref-machine', 'ci-ratio', 'counter']),
  compare: z.enum(['max', 'min', 'eq']),                 // max: value <= budget; min: value >= budget; eq: counters
  regress: z.number().min(0).max(1).default(0.15),       // build plan: 15 %
  since: z.string().regex(/^M\d{1,2}$/),
  patterns: z.array(z.string()).default([]),             // 'PERF-BLD-02', ...
  basis: z.enum(['fact', 'arithmetic', 'estimate']),     // the [F], [A], [E] labels of the performance plan
});
export const BudgetFile = z.strictObject({
  kind: z.literal('perf-budgets'), schemaVersion: z.literal(1), budgets: z.array(PerfBudget),
});
```

### 3.3 Benchmark result, v1

One file per harness run, written to `bench-results/<runId>.json` (not committed) and, for a baseline, copied to `packages/tools/src/bench/baselines/<milestone>.<machine>.json` (committed).

```ts
export const BenchResult = z.strictObject({
  kind: z.literal('bench-result'), schemaVersion: z.literal(1),
  runId: z.string(), commit: z.string(), startedAtMs: EpochMs,
  hardwareProfileId: Sha256Hex.nullable(),     // null on shared CI runners
  runtime: z.strictObject({ name: z.enum(['node', 'electron-renderer', 'electron-utility']),
                            node: z.string(), v8: z.string(), electron: z.string().nullable() }),
  kernelSet: z.enum(['ts', 'wasm', 'none']),
  calibration: z.strictObject({ arithmeticNsPerOp: z.number(), memoryWalkNsPerOp: z.number() }),
  results: z.array(z.strictObject({
    budgetId: z.string(), value: z.number(), unit: z.string(), samples: z.number().int(),
    processRuns: z.number().int(),                         // PERF-MSR-01: median of medians over this many processes
    checksum: Sha256Hex.nullable(),                        // output folded into a checksum, asserted by the harness
    counters: z.record(z.string(), z.number().int()).default({}),   // exact operation counts (PERF-MSR-03)
  })),
});
```

### 3.4 Build manifest, v1

File: `build-manifest.json`, generated at package time, placed inside the ASAR archive and read by the "About and diagnostics" dialog (IMP-21).

```ts
export const BuildManifest = z.strictObject({
  kind: z.literal('build-manifest'), schemaVersion: z.literal(1),
  appVersion: z.string(), commit: z.string(), flavour: z.enum(['release', 'e2e']),
  electron: z.string(), node: z.string(), typescript: z.string(), rustc: z.string(),
  lockHashes: z.strictObject({ pnpmLock: Sha256Hex, cargoLock: Sha256Hex }),
  kernels: z.strictObject({ sha256: Sha256Hex, bytes: z.number().int(), abiVersion: z.number().int(),
                            layoutHash: z.number().int(), builtOn: z.enum(['linux', 'win32']) }),
  fuses: z.record(z.string(), z.boolean()),
});
```

The Linux CI build of `kernels.wasm` is canonical and ships in both installers; the Windows job builds too and reports whether its hash matches (WASM-40 item 7).

### 3.5 Diagnostics record, v1

File: `<userData>/diagnostics/app-<n>.jsonl`, JSON Lines, rotated at 2 MiB, five files kept, so at most 10 MiB [arithmetic: 5 x 2]. One record per line (STD-LOG-01):

```ts
export const DiagnosticRecord = z.strictObject({
  ts: EpochMs,
  level: z.enum(['error', 'warn', 'info', 'debug']),
  pkg: z.enum(['main', 'renderer', 'worker', 'utility', 'storage']),
  event: DiagnosticEvent,                                  // closed union: 'app.ready', 'csp.violation', 'kernel.selftest', ...
  data: z.record(z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
                 z.union([z.number(), z.boolean(), z.string().max(120)])),
});
```

`DiagnosticEvent` is a closed union declared in `packages/domain/src/schemas/diagnostics.ts`, and the logger's TypeScript signature maps each event to its allowed `data` keys. A new event therefore needs a code change that a reviewer sees. No function accepts free text plus an arbitrary object. This is how "no scenario content in logs" (STD-LOG-02) is held by type, not by habit. The M0 events are: `app.start`, `app.ready`, `app.exit`, `window.created`, `protocol.rejected`, `ipc.rejected`, `csp.violation`, `net.blocked`, `storage.opened`, `storage.migrated`, `storage.rebuilt`, `kernel.selftest`, `graphics.checked`, `gpu.probed`, `probe.completed`, `error.uncaught`.

The export bundle is a zip written by main after a save dialog: the diagnostics files, `hardware-profile.json` if present, `build-manifest.json`, and a `README.txt` that lists the contents so the person can inspect them before the file leaves the machine.

### 3.6 Settings

Settings are rows of the `setting` table (section 3.7), one key each, value as JSON. The registry is the single definition:

```ts
// packages/domain/src/schemas/settings.ts
export const SettingSchemas = {
  'ui.locale': z.enum(['en', 'el']),
  'dev.overlay.visible': z.boolean(),
  'window.bounds': z.strictObject({ x: z.number().int(), y: z.number().int(),
                                    width: z.number().int().min(800), height: z.number().int().min(600),
                                    maximised: z.boolean() }),
} as const;
export const SettingDefaults = {
  'ui.locale': 'en', 'dev.overlay.visible': false,
  'window.bounds': { x: 0, y: 0, width: 1440, height: 900, maximised: true },
} as const satisfies { [K in SettingKey]: SettingValue<K> };
export type SettingKey = keyof typeof SettingSchemas;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SettingSchemas)[K]>;
```

A stored value that fails its schema is replaced by the default and reported as `storage.rebuilt` with the key name. Settings never go into a scenario file.

### 3.7 Catalogue database: migration `0001_foundation`

One file, `<userData>/catalogue/catalogue.db`, a rebuildable index plus the few records with no file of their own (shared decisions 3.6). The folder is created owner-only on Linux (mode 0700, file 0600; DB-53). A small file `install-id` beside it holds the same random id as `meta.install_id` (DB-55).

The DDL below is R5's `0001_foundation.sql` as executed in R5's probe on SQLite 3.54.1 inside Electron 45.7.0. Two adaptations: the runner sets `PRAGMA application_id = 1296847940` (0x4D4C5444, ASCII "MLTD", shared decision 2.10) in the same transaction (DB-39); the value is fixed now and never changes after the first release, and the comment block names this plan. Table classes: [L] local truth, [I] index rebuildable from files, [C] cache accounting (DB-04).

```sql
-- 0001_foundation (M0). See tech-plans/M00-foundations.md section 3.7 and R5 section 4.
-- Conventions for every table:
--   STRICT; integer surrogate keys named *_pk; hashes are raw BLOBs (SHA-256 = 32 bytes);
--   *_at_ms = wall clock, Unix epoch milliseconds, UTC (allowed here: nothing in this file is ever digested);
--   *_e7   = WGS 84 degrees x 10^7 as INTEGER (1.1 cm), extents rounded outward;
--   *_mm   = millimetres; *_ms = milliseconds; text keys used for ordering are ASCII ([a-z0-9_.-]).

CREATE TABLE meta (                       -- [L] one row per fact about this database file
  key   TEXT PRIMARY KEY,                 -- 'install_id', 'created_at_ms', 'created_by_app', 'clean_shutdown',
  value TEXT NOT NULL                     -- 'last_quick_check_ms', 'last_backup_ms', 'schema_fingerprint'
) STRICT, WITHOUT ROWID;

CREATE TABLE schema_migration (           -- [L] audit; PRAGMA user_version is the authority
  version       INTEGER PRIMARY KEY,      -- equals user_version after the step
  name          TEXT    NOT NULL,         -- '0001_foundation'
  checksum      BLOB    NOT NULL CHECK (length(checksum) = 32),   -- SHA-256 of the migration's SQL text
  app_version   TEXT    NOT NULL,
  applied_at_ms INTEGER NOT NULL,
  duration_ms   INTEGER NOT NULL
) STRICT;

CREATE TABLE setting (                    -- [L] application settings; one key per Zod-typed setting
  key           TEXT PRIMARY KEY,         -- 'ui.locale', 'dev.overlay.visible', 'window.bounds', ...
  value         TEXT NOT NULL CHECK (json_valid(value)),          -- JSON; shape owned by SettingSchemas
  updated_at_ms INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE library_root (               -- [L] folders the catalogue indexes (first used at M1)
  root_id      INTEGER PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('builtin','library','external')),
  abs_path     TEXT NOT NULL UNIQUE,      -- native absolute path; 'asar:' prefix for the built-in library
  label        TEXT NOT NULL,
  added_at_ms  INTEGER NOT NULL,
  last_scan_ms INTEGER,
  status       TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','missing','read_only'))
) STRICT;

CREATE TABLE item (                       -- [I] one row per catalogued document or sub-document (supertype)
  item_pk        INTEGER PRIMARY KEY,
  kind           TEXT NOT NULL CHECK (kind IN ('terrain_pack','scenario','doctrine_pack','template','cap_set',
                                               'module_pack','run','batch','tactic')),
  root_id        INTEGER REFERENCES library_root(root_id) ON DELETE CASCADE,
  rel_path       TEXT,                    -- '/'-separated, NFC, relative to the root; NULL for sub-documents
  parent_item_pk INTEGER REFERENCES item(item_pk) ON DELETE CASCADE,
  sub_key        TEXT,                    -- key inside the parent for sub-documents
  uid            TEXT,                    -- stable document id read from the file; copies share it
  content_hash   BLOB CHECK (content_hash IS NULL OR length(content_hash) = 32),
  schema_version INTEGER NOT NULL,        -- document schema version as stored on disk
  container      TEXT NOT NULL CHECK (container IN ('folder','zip','file','embedded')),
  name           TEXT NOT NULL,           -- display name as written by the user (any script)
  sort_name      TEXT NOT NULL,           -- name folded as for search (DB-30)
  description    TEXT NOT NULL DEFAULT '',
  bytes          INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  fp_size        INTEGER,                 -- fingerprint of the manifest file: size in bytes ...
  fp_mtime_ms    INTEGER,                 -- ... and modification time; a mismatch triggers re-indexing
  modified_at_ms INTEGER NOT NULL,
  min_lon_e7     INTEGER, max_lon_e7 INTEGER, min_lat_e7 INTEGER, max_lat_e7 INTEGER,
  indexer_version INTEGER NOT NULL,
  indexed_at_ms  INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','missing','invalid','newer_schema')),
  CHECK ((rel_path IS NOT NULL AND root_id IS NOT NULL) OR (parent_item_pk IS NOT NULL AND sub_key IS NOT NULL)),
  CHECK ((min_lon_e7 IS NULL) = (max_lon_e7 IS NULL) AND (min_lon_e7 IS NULL) = (min_lat_e7 IS NULL)
         AND (min_lon_e7 IS NULL) = (max_lat_e7 IS NULL)),
  CHECK (min_lon_e7 IS NULL OR (min_lon_e7 <= max_lon_e7 AND min_lat_e7 <= max_lat_e7
         AND min_lon_e7 >= -1800000000 AND max_lon_e7 <= 1800000000
         AND min_lat_e7 >=  -900000000 AND max_lat_e7 <=  900000000))
) STRICT;
CREATE UNIQUE INDEX item_location    ON item(root_id, rel_path) WHERE rel_path IS NOT NULL;
CREATE UNIQUE INDEX item_sub         ON item(parent_item_pk, sub_key) WHERE sub_key IS NOT NULL;
CREATE INDEX        item_kind_recent ON item(kind, modified_at_ms DESC, item_pk DESC);
CREATE INDEX        item_kind_name   ON item(kind, sort_name, item_pk);
CREATE INDEX        item_uid         ON item(uid) WHERE uid IS NOT NULL;
CREATE INDEX        item_hash        ON item(content_hash) WHERE content_hash IS NOT NULL;
CREATE INDEX        item_parent      ON item(parent_item_pk, kind) WHERE parent_item_pk IS NOT NULL;

CREATE TABLE index_state (                -- [I] one row per item kind: has the indexer changed since the last scan?
  kind              TEXT PRIMARY KEY,
  indexer_version   INTEGER NOT NULL,
  last_full_scan_ms INTEGER,
  dirty             INTEGER NOT NULL DEFAULT 0 CHECK (dirty IN (0,1))
) STRICT, WITHOUT ROWID;

CREATE TABLE index_problem (              -- [I] files the indexer could not read
  root_id    INTEGER NOT NULL REFERENCES library_root(root_id) ON DELETE CASCADE,
  rel_path   TEXT NOT NULL,
  code       TEXT NOT NULL,               -- 'parse', 'schema', 'newer_schema', 'hash_mismatch', 'io'
  message    TEXT NOT NULL,
  seen_at_ms INTEGER NOT NULL,
  PRIMARY KEY (root_id, rel_path)
) STRICT, WITHOUT ROWID;

CREATE TABLE recent_file (                -- [L] keyed by document identity, never by item_pk
  kind         TEXT NOT NULL,
  locator      TEXT NOT NULL,             -- absolute path as opened
  uid          TEXT,
  title        TEXT NOT NULL,
  opened_at_ms INTEGER NOT NULL,
  open_count   INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kind, locator)
) STRICT, WITHOUT ROWID;
CREATE INDEX recent_file_latest ON recent_file(opened_at_ms DESC);

CREATE TABLE pin (                        -- [L] pinned items, by stable document id
  kind         TEXT NOT NULL,
  uid          TEXT NOT NULL,
  pinned_at_ms INTEGER NOT NULL,
  PRIMARY KEY (kind, uid)
) STRICT, WITHOUT ROWID;

-- Full-text index over names, descriptions and tags. Text is folded by the application before it is
-- inserted and before it is matched (lower case, accents stripped, final sigma folded): DB-30.
-- rowid = item_pk * 2 for items, note_pk * 2 + 1 for run notes.
CREATE VIRTUAL TABLE search_fts USING fts5(   -- [I]
  title, body, tags,
  content = '', contentless_delete = 1,
  tokenize = "unicode61 remove_diacritics 2",
  prefix = '2 3 4'
);

-- Keep the search index in step with `item` whatever path deletes a row (cascades included).
CREATE TRIGGER item_ad AFTER DELETE ON item BEGIN
  DELETE FROM search_fts WHERE rowid = old.item_pk * 2;
END;
```

At M0 only `meta`, `schema_migration` and `setting` are written. The other tables exist so that M1 starts with a migrated file and so that the engine spike proves STRICT tables, partial indexes, FTS5 and triggers on Windows now.

**Versioning of the database.** `PRAGMA user_version` is the authority; `schema_migration` is the audit. Migrations are forward-only, one transaction each, never edited after release; `checksums.json` holds the SHA-256 of each file and a test compares them (DB-39). The catalogue schema version, the per-kind indexer version, document schema versions and the app version are four separate axes (DB-41). Recovery from any failure is rebuild, not repair: rename the file to `catalogue.broken-<n>.db`, create a new one, copy the class L rows that parse (DB-21). At M0 that means settings survive a rebuild.

### 3.8 Spike memory layout (binary)

The M0 shared-memory spike uses one `WebAssembly.Memory` with `shared: true` and `initial` equal to `maximum`: 128 pages of 64 KiB, 8 MiB, fixed. It is the forerunner of the arena of WASM-12 and uses the same regions in miniature. M2 replaces this hand-written layout with the generated one (IMP-03); the header keeps its first 16 bytes so an old reader refuses a new layout. All fields are little-endian; the app asserts a little-endian host at start (SIM-DET-08).

| Offset (hex) | Size | Content | Writer |
|---|---|---|---|
| `0x000000` | 1 MiB | The module's static data and its default stack (shrunk to 64 KiB at link time). The loader asserts `__heap_base <= 0x100000` | Linker |
| `0x100000` | 64 bytes | Control header (table below) | Creator thread once; then `Atomics` only on the two marked words |
| `0x100040` | to `0x10FFFF` | Reserved, zero | None |
| `0x110000` | 8 x `0x60000` (384 KiB each) | Worker blocks 0 to 7 | Worker `i` only |
| `0x410000` | `0x3F0000` (4,128,768 bytes) | Test region: seeded `u16` data and SHA-256 input for the spikes | Creator thread before workers attach; read-only afterwards |
| `0x800000` | | End of memory | |

Arithmetic: `0x110000 + 8 x 0x60000 = 0x410000`; `0x800000 - 0x410000 = 0x3F0000`.

Control header at `0x100000`:

| Offset | Type | Field | Value or rule |
|---|---|---|---|
| +0 | `u32` | `magic` | `0x304D4B54`, the bytes "TKM0" |
| +4 | `u32` | `layoutVersion` | 1 |
| +8 | `u32` | `layoutHash` | First four bytes of the SHA-256 of the layout descriptor's canonical text, read as little-endian `u32`. Must equal the module's `layout_hash()` |
| +12 | `u32` | `abiVersion` | Must equal the module's `abi_version()` |
| +16 | `u32` | `workerCapacity` | 8 |
| +20 | `u32` | `workerBlockBytes` | `0x60000` |
| +24 | `u32` | `workerBlocksOffset` | `0x110000` |
| +28 | `u32` | `testRegionOffset` | `0x410000` |
| +32 | `u32` | `testRegionBytes` | `0x3F0000` |
| +36 | `i32` | `attachCount` | Incremented with `Atomics.add` by each worker at attach; its old value is the worker's index |
| +40 | `i32` | `cancelEpoch` | Reserved for PERF-MEM-09; written with `Atomics.store` |
| +44 | 20 bytes | Reserved | Zero |

Worker block `i` at `0x110000 + i x 0x60000`:

| Offset in block | Size | Content |
|---|---|---|
| `+0x00000` | 256 KiB | Private stack. It grows downward from `+0x40000`; the worker sets the exported global `__stack_pointer` to that address after instantiation (WASM-13). The lowest 4 KiB hold the canary byte `0xA5`, checked by the self-test after every spike call, so a stack overflow is detected and not silent |
| `+0x40000` | 256 bytes | Context block: `+0 u32 scratchBase`, `+4 u32 scratchBytes`, `+8 u32 lastError`, `+12 u32 workerIndex`, `+16 u32 counters[16]` (slot 0 SHA-256 blocks compressed, slot 1 stack-probe reads, slot 2 checksum words; the rest reserved), remainder zero |
| `+0x40100` | to `+0x4FFFF` | Reserved |
| `+0x50000` | 64 KiB | Scratch arena: the worker's only writable data region |

A thread that finds a different `magic`, `layoutVersion`, `layoutHash` or `abiVersion` refuses to attach (PERF-MEM-01; WASM-11).

### 3.9 Known-answer vector files

`crates/kernels-check/vectors/sha256.json` is read by Vitest (TypeScript and Wasm kernels) and by `cargo test` (native build): three implementations, one answer (WASM-24 item 1). Format: `{ "kind": "kat-sha256", "schemaVersion": 1, "cases": [{ "name", "inputHex" | "generator", "sha256Hex" }] }`, where `generator` names a seeded input such as `{ "pattern": "i*167+13", "bytes": 65536 }`. The binary arena-image format for kernel calls arrives at M2 with the first real kernels.

### 3.10 Spike report, v1

`docs/spikes/M0-spike-report.<system>.json`, written by the spike suite on each system, plus one hand-written `M0-spike-report.md` that states the decision taken for every fallback.

```ts
export const SpikeReport = z.strictObject({
  kind: z.literal('spike-report'), schemaVersion: z.literal(1),
  system: z.enum(['win32', 'linux']), commit: z.string(), runtime: HardwareProfile.shape.runtime,
  spikes: z.array(z.strictObject({
    id: z.string().regex(/^S-\d{2}$/), title: z.string(),
    outcome: z.enum(['pass', 'fail', 'fallback-taken', 'not-run']),
    measured: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])),
    note: z.string().max(400),
  })),
});
```

### 3.11 Message catalogues

`packages/app/src/renderer/shared/i18n/locales/<locale>/<namespace>.json`, one namespace per FSD slice (STD-I18N-02). Values are ICU MessageFormat strings. Keys are stable semantic ids. Namespaces at M0: `shell`, `map-canvas`, `perf-overlay`, `diagnostics-panel`, `errors`. `en` is complete. A test-only locale file under `e2e/fixtures/locales/el/` holds three Greek messages (section 10.2) to prove plural categories and the `lang` attribute; product Greek arrives at M3 with the owner's glossary.

---

## 4. Algorithms and kernels

M0 has few algorithms. Each one exists to prove a mechanism that later milestones rely on. None produces a recorded result yet, but all follow the recorded-path rules (integers only, no allocation in loops, no banned `Math`).

### 4.1 SHA-256 block compression

| | |
|---|---|
| Purpose | The one real kernel of M0: payload for the parity harness, the cross-runtime golden test and the first benchmark |
| Input | `state`: 8 x `u32` (FIPS 180-4 working hash); `data`: `n` x 64 bytes |
| Output | `state` updated in place |
| Cost | O(n); 64 rounds per block; a 64-word schedule on the stack (256 bytes); no allocation |
| Rust | `sk_core::sha256::compress(state: &mut [u32; 8], blocks: &[u8])`, exported as `sk_sha256_compress` (section 7.3) |
| TypeScript reference | `compressTs(state: Uint32Array, data: Uint8Array, offset: number, nBlocks: number): void` in `domain/src/hash/sha256.ts` |
| Third implementation | Node `crypto.createHash('sha256')`, used by `tools` and the main process |

Padding and buffering are written once, in TypeScript: `createSha256(compress)` in `domain` owns the 64-byte tail buffer and the length field, and takes the compression function as a parameter. The Wasm adapter in `sim` passes a function that copies whole blocks into the worker's scratch arena (32 bytes of state at `scratchBase`, data from `scratchBase + 64`) and makes one call for up to 1,023 blocks [arithmetic: (65,536 - 64) / 64]. That is one boundary crossing per batch (PERF-WASM-02).

DETERMINISM: additions wrap by `wrapping_add` in Rust (overflow checks stay on, WASM-04) and by `(a + b) | 0` in TypeScript; rotations stay inside 32 bits (WASM-23). Message words are read big-endian with explicit shifts, never through a typed-array view of another width (SIM-DET-08).

### 4.2 Self-test kernels

| Kernel | Definition | Language and reference |
|---|---|---|
| `checksum_u16` | `h = 0x811C9DC5`; for each word `w`: `h = (h ^ w) * 0x9E3779B1 mod 2^32`, then `h ^= h >>> 15`. O(n) | Rust `tk-core`; TypeScript `checksumU16Ts` in `terrain/src/kernels/self-test.ts` (`Math.imul`, final `>>> 0`) |
| `stack_probe` | Recursion of `depth` levels. Each level fills an 8 KiB local array with `seed ^ level ^ workerIndex` words, calls the next level, then re-reads its array and counts mismatches. `#[inline(never)]` and `core::hint::black_box` keep the frames real. Returns the mismatch count (0 expected). Depth 24 uses 196,608 bytes of the 258,048 available above the canary [arithmetic: 24 x 8,192; 262,144 - 4,096] | Rust only (`kernels-wasm/src/selftest.rs`). It tests the stack rule of WASM-13 and has no TypeScript meaning |

### 4.3 Exact `Math` and the throwing guard

`domain/src/det-math/exact.ts` re-exports the 12 members that ECMAScript defines exactly (`abs`, `sign`, `min`, `max`, `floor`, `ceil`, `round`, `trunc`, `fround`, `imul`, `clz32`, `sqrt`), each with a one-line contract. Lint allows `Math.<member>` only for those names and bans `**`, `**=`, computed access and any aliasing of `Math` (SIM-DET-02 and its pitfall). Lint sees syntax only, so the Vitest set-up file of `domain`, `terrain` and `sim` installs `installThrowingMath()` from `@miltiadis/domain/testing`: every other `Math` member is replaced by a function that throws `InvariantError('det.math.banned')`. Integer square root, CORDIC and the angle tables are M1 and M2 work.

### 4.4 Kernel attach and self-test

Run by `instantiateKernels` in every thread that uses the module (IMP-01 in miniature):

1. Instantiate with `{ env: { memory } }`. Assert `exports.__heap_base.value <= 0x100000`.
2. Read the header; compare `magic`, `layoutVersion`, `layoutHash` and `abiVersion` with the constants in `abi.generated.ts` and with `exports.layout_hash()` and `exports.abi_version()`. Any mismatch returns `err('kernel.attach.layout-mismatch')`.
3. `index = Atomics.add(header, ATTACH_COUNT, 1)`; if `index >= workerCapacity` return `err('kernel.attach.no-slot')`.
4. Set `exports.__stack_pointer.value` to the block's `+0x40000` (WASM-13). Write the context block and fill the 4 KiB canary with `0xA5`.
5. Self-test: `tk_checksum_u16` over the first 4,096 test words must return `0xF5095794`; `sk_sha256_compress` over the 65,536-byte pattern must give the digest in section 10.3; `tk_stack_probe(ctx, 24, 0x5EED)` must return 0; the canary must be intact.
6. On any failure the result names the step. The caller logs `kernel.selftest` and uses the TypeScript implementations.

Cost: under 5 ms per worker [E; WASM-51 measured under 2 ms for instantiation alone].

### 4.5 `app://` path resolution

SECURITY: the handler is the only door between the sandboxed renderer and the disk. Algorithm, in order; any failed step answers 400, 403 or 404 with the isolation headers and logs `protocol.rejected` with a reason code and no path:

1. Method is `GET` or `HEAD`; scheme `app:`; host `bundle`; no user info, port or query.
2. Decode the path once. Reject a decoding error, a NUL, a backslash, a colon, a segment equal to `.` or `..`, a segment ending in a dot or a space, and Windows device names (`CON`, `NUL`, `COM1` and the rest).
3. If the first segment starts with `~`, look it up in the root registry (`~probe` at M0); otherwise use the bundle root. An unknown mount is 404.
4. Join the remaining segments to the root. For mounted roots resolve the real path and require it to start with the real root plus a separator (this catches symbolic links). The bundle root is the ASAR archive, which is packed without links.
5. Choose the content type from a fixed extension table (`.wasm` gives `application/wasm`, WASM-16). An extension outside the table is 404: deny by default.

### 4.6 Ranges, headers and the content security policy

**Ranges** (mounted roots only). `parseRange(header, size)` accepts one range in the forms `bytes=a-b`, `bytes=a-` and `bytes=-n`. A satisfiable range gives `206` with `Content-Range: bytes a-b/size` and a stream opened with `start` and `end`; an unsatisfiable one gives `416` with `Content-Range: bytes */size`; a multi-range or malformed header gives `200` with the whole file, which RFC 9110 permits.

**Headers on every response, errors included:** `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`, and the policy below. Mounted roots add `Accept-Ranges: bytes`.

```
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self';
img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:;
object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

This is STD-SEC-03 plus `'wasm-unsafe-eval'`, which allows WebAssembly compilation and not JavaScript `eval` (WASM-16). Zod therefore runs with `z.config({ jitless: true })`, set by the first import of every renderer and worker entry. A `securitypolicyviolation` listener reports the directive and the blocked scheme as `csp.violation`; the end-to-end suite asserts that the count is zero.

### 4.7 Database open, migrate and fingerprint

1. Create the folder; open through the driver with the constructor options and pragmas of DB-17, and the limits of DB-52.
2. `application_id` is 0 (new file) or 1296847940 ("MLTD"); anything else is a foreign file: rename it and start again (section 3.7).
3. Read `user_version`. If it is above the newest known migration, the file comes from a newer app: open nothing, keep the file, and run with in-memory defaults for this session (DB-43).
4. For each pending migration: `BEGIN IMMEDIATE`; the SQL text; `PRAGMA user_version = N`; insert into `schema_migration`; `COMMIT` (DB-39).
5. `PRAGMA foreign_key_check`; `PRAGMA quick_check`; compute the schema fingerprint and compare it with the constant for this version.

The fingerprint is the SHA-256 of `type, name, tbl_name, sql` from `sqlite_schema`, ordered by `type, name`, fields joined by `0x1F` and rows by `0x1E`, skipping names that start with `sqlite_` or `search_fts_` (FTS5 shadow tables, whose text belongs to the SQLite build). A test proves the value is the same in Electron's SQLite and in standalone Node 24 and 26. Complexity is trivial; the whole opening sequence has a 50 ms budget [E].

### 4.8 Benchmark statistics

- **Calibration** (`calibrate.ts`): two loops, each run for 200 ms after a 50 ms warm-up. Arithmetic: a multiply-xor chain with `Math.imul`. Memory walk: a stride of 4,099 words over a 64 MiB `Int32Array`. Both report nanoseconds per operation (PERF-MSR-02).
- **Timing** (`harness.ts`): one benchmark per process, 5 processes, tinybench inside each; the value is the median of the per-process medians (PERF-MSR-01). The output checksum is asserted in every process.
- **`ref-machine` gate:** value against `budget` by `compare`, and against the committed baseline for the same `hardwareProfileId` with tolerance `regress`.
- **`ci-ratio` gate:** base and head builds run alternately, 10 pairs. `r` is the ratio of medians. A bootstrap of 2,000 resamples, drawn with the seeded integer generator from `@miltiadis/domain/testing`, gives a 95 % interval. The gate fails only when `r > 1 + regress` and the interval's lower bound is above 1.05 (PERF-MSR-02; STD-TEST-13).
- **`counter` gate:** exact comparison (`eq`) or a ceiling (`max`, used for byte sizes). Zero tolerance on any machine (PERF-MSR-03).
- **Where each gate runs.** `counter` gates run in every CI tier on both systems. `ci-ratio` runs on every push to `main` and nightly (section 11.6), because 10 alternating pairs of 5 processes do not fit the 10-minute tier. `ref-machine` gates run only on the reference machine.
- **Gate modes** (shared decisions 6.1; review D7). *Off the reference machine* (`pnpm bench:gate`, the default and the CI mode): `counter` and `ci-ratio` rows gate, and every `ref-machine` row prints "not evaluated" with its value, if any, beside it. *On the reference machine* (`pnpm bench --ref`, then `pnpm bench:gate --ref`): every row gates. `--ref` refuses to run unless the current hardware profile id equals the committed reference profile, so a run elsewhere can never count as a reference run. In both modes a budget id with no result fails, except a `ref-machine` row off the reference machine. *Windows* timings are reported in the table and never gate until M14, because no Windows reference machine exists; the owner confirms this at stop A after T29 (open question 9). Counter gates gate on Windows as everywhere.

### 4.9 Probe procedures

| Measure | Procedure |
|---|---|
| Buffer ceiling | Main computes a safety cap: `min(4 GiB, 0.6 x free memory)`. The probe worker doubles from 256 MiB, then bisects to 64 MiB, for one `SharedArrayBuffer`; then adds 256 MiB blocks up to the cap; then tries fixed shared Wasm memories in steps of 4,096 pages. Buffers are not touched, so nothing is committed on purpose. Before each attempt main writes a marker file; a marker found at the next start means the attempt crashed the process, and the profile records `atLimit: 'crash'` at that size |
| Commit on reserve | Main samples the renderer's private bytes before and after one untouched 1 GiB fixed Wasm memory. Growth above 512 MiB means reserve is charged (WASM-14). Windows only; `null` elsewhere |
| Worker scaling | The TypeScript SHA-256 over private 1 MiB buffers on 1 to `min(logical, 8)` workers, 500 ms each. `knee` is the largest `n` whose ratio gained at least 0.5 over `n - 1` (PERF-MEM-08) |
| Ranged read | A 64 MiB seeded file under `~probe`. One sequential read; then 200 ranges of 64 KiB at seeded offsets, every byte checked against the generator. The file sits in the system file cache, so this measures the handler path, not the disk; the report says so |
| Empty-map frame | 600 animation-frame intervals during a scripted pan, kept in a preallocated `Float32Array` ring (PERF-MSR-04) |
| Cold start | Process creation time to the `first-map-frame` mark, for three consecutive launches (PERF-BLD-02) |
| Kernel probe loops | Four loops in `@miltiadis/sim/probe-loops`, each with the inner-loop shape of the R2 and R4 probe scripts and a fixed seeded input, run in the probe worker for 3 s each after a 0.5 s warm-up (2 s in quick mode): **sight-line walk** (a Bresenham walk over a seeded 4,096 by 4,096 `Uint16Array` height grid keeping the steepest slope, ns per step); **A\* expansion** (a binary-heap open list with 16 neighbours on a seeded 1,024 by 1,024 cost grid, ns per expanded node); **Threefry** (Threefry-4x32-20 batch fill into a preallocated `Uint32Array`, ns per 4-word block; the three published known answers are checked first); **record encode** (a fixed 32-byte little-endian record written into a preallocated buffer through a `DataView`, ns per record). Each loop folds its output into a checksum that is asserted, so no loop can be optimised away (PERF-MSR-01). The loops are integer-only and follow the engine rules (SIM-DET-02) |
| Sustained run | Full mode only, on mains power: the probe reads `powerMonitor.isOnBatteryPower()` at start and end and records `not-run` with `on-battery` otherwise. Three Web Workers (the reference machine's batch worker count, section 5.2) run the four loops round-robin for 300 s; throughput of all three together is kept per 10 s window (30 values). Then one worker runs alone for 60 s: the sustained single-thread baseline (review S1). The run can be cancelled from the dialog. Total probe time in full mode is about 8 minutes [E]; quick mode skips this row |

**Derating factor** (review S1). Every throughput figure that later plans quote from R2, R3 and R4 is a probe on a 4-core cloud VM with Node 22, not on the 15 W reference chip. `probe:report` computes one factor from the same loops: for each loop, the per-worker time per operation in minutes 4 to 5 of the 3-worker sustained run on the reference machine, divided by the single-worker time per operation on a cloud VM; the factor is the geometric mean over the four loops. The cloud-VM value is the median of the last five quick-mode probes (at least three) on the CI Linux runner, from `workflow_dispatch` probe runs on the milestone branch during M0 and from nightlies on `main` afterwards (section 11.6) (a GitHub-hosted cloud VM, the same class as the research machines); the report also lists the research figures for the same loop shapes where R2 and R4 give them. A factor of 1.3 means a cloud-VM figure of 1.0 ms becomes 1.3 ms on the reference machine under sustained load. The report also gives the sustain loss alone (the 3-worker per-worker rate against the single-worker loop rate) and the single-thread baseline. It then lists the probe-based figures of M5, M8, M9 and M13 multiplied by the factor, for the owner's review at stop A; restating those plans is decided there and at M8 stop A (review S1).

### 4.10 Graphics class and the WebGPU probe

Graphics class: request a WebGL2 context with `failIfMajorPerformanceCaveat: true`. Success with a renderer name that does not contain SwiftShader, llvmpipe or "Basic Render" is `hardware`; success only without the flag, or with one of those names, is `software`; no context is `none`. The WebGPU probe is GPU-03 steps 1 to 4 in a dedicated worker after the first map frame; it creates no pipeline and runs no shader at M0. Both results are records. Neither affects any computation. Integrated graphics are assumed (shared decision 2.9): on the reference machine's integrated Radeon Vega 10 under Linux the class must come out `hardware`; if Chromium's GPU blocklist or the Mesa driver gives `software` there, that is reported to the owner at once, because the hardware WebGL2 floor and the 1,000-entity display target are judged on that machine. A discrete GPU is never required.

---

## 5. Performance design

### 5.1 Budgets that M0 adds to `budgets.json`

| Id | Stat and unit | Budget | Gate | Basis |
|---|---|---|---|---|
| `app.cold-start.first-map-frame` | p50 of 5 launches, ms | 3,000 | ref-machine | Estimate (build plan) |
| `app.frame.empty-map` | p95, ms | 16.7 | ref-machine | Arithmetic: 1,000 / 60 |
| `app.frame.empty-map` | p99, ms | 33.3 | ref-machine | Arithmetic: 2 frames |
| `app.bundle.entry-chunk` | bytes | 450,000 | counter, max | Estimate |
| `kernels.wasm.bytes` | bytes | 65,536 | counter, max | Estimate (WASM-50 expects 60 to 200 KB for the full set) |
| `hash.sha256-64k.blocks` | blocks | 1,025 | counter, eq | Arithmetic: 65,536 / 64 + 1 padding block |
| `kernel.checksum-u16.words` | words | 1,048,576 | counter, eq | Arithmetic: 2 MiB / 2 |
| `kernel.stack-probe.reads` | words | 49,152 | counter, eq | Arithmetic: 24 levels x 2,048 words |
| `hash.sha256-64k.ts`, `.wasm`, `.node` | min, MB/s | none (recorded) | ci-ratio | Research measured 217 MB/s for a Wasm SHA-256 and 1,250 MB/s for Node `crypto` on another machine (PERF-IO-07) |
| `kernel.attach.worker` | p95, ms | 5 | ref-machine | Estimate |
| `storage.open-and-migrate` | p50, ms | 50 | ref-machine | Estimate |
| `ipc.settings-get.roundtrip` | p95, ms | 2 | ref-machine | Estimate |
| `probe.buffer.*`, `probe.ranged-read.*`, `probe.workers.knee` | value | none (recorded) | ref-machine | Build plan: recorded, then budgets are restated |
| `probe.loops.*`, `probe.sustained.*`, `probe.derating` | value | none (recorded) | ref-machine | Review S1: recorded at M0; the factor restates later estimates |

Cold-start arithmetic [E, all terms to be measured]: process start to `ready` 400 ms; window and renderer process 250 ms; entry chunk and React mount 200 ms; MapLibre chunk load and compile 250 ms on a first start, less with the code cache; WebGL2 context and first frame 150 ms. Sum 1,250 ms against 3,000 ms. The database thread starts in parallel and is not on this path. The kernel module is not loaded at start (IMP-22).

Entry-chunk arithmetic with React Aria Components [E, minified bytes, measured at T16 by the counter gate]: React and React DOM 195 KB; i18next, react-i18next and the ICU plugin 100 KB; shell, stores, the bridge client and the Zod schemas the shell parses 60 KB; the React Aria parts the shell shows at start (`Button`, `Switch`, `VisuallyHidden` and the shared press, focus and hover code) 35 KB. Sum about 390 KB against 450,000 bytes, a margin of about 60 KB. The budget still holds on this estimate because the parts that pull in React Aria's overlay and focus-scope code (`Dialog`, `Modal`, `Popover`, `ProgressBar`) are used only in the About and diagnostics dialog, which loads as its own chunk on first open, like the overlay. The budget is not raised for the library. If the measurement at T16 passes 450,000 bytes, the next steps are: move more of the shell behind lazy chunks, then the owner decides; the budget stays until then.

### 5.2 Restating the budgets for the owner's machine

`pnpm tools probe:report` writes `docs/performance/budgets-restated-M0.md` from a hardware profile by these rules. They are estimates until the M2 and M8 measurements exist.

| Quantity | Rule | 4 cores, 8 GB | 6 cores, 8 GB |
|---|---|---|---|
| Terrain workers | `clamp(physicalCores - 3, 1, 4)` (`logical` where physical cores cannot be read), then capped by `knee - 2` (R2 thread table) | 1 | 3 |
| Batch workers | physical cores - 1 (the knee where `physicalCores` is `null`) | 3 | 5 |
| Batch time per tick | `300 s x batch workers / 4,500,000 ticks` | 0.20 ms | 0.33 ms |
| Terrain cache cap | `min(1.2 GiB, 0.15 x total memory, 0.5 x maxWasmSharedPages x 64 KiB)` | 1.2 GiB | 1.2 GiB |
| App resident target | the 8 GB table of R2 section 0 | 3.3 GB | 3.3 GB |

The first two columns of arithmetic match shared decisions 3.5. If the probe on the owner's machine gives a lower buffer ceiling or knee, the report shows the changed rows and the owner signs the restated table (PA-1).

**The reference machine is the 4-core column** (shared decisions 2.9 and 3.5: AMD Ryzen 7 3700U, 4 physical cores and 8 SMT threads, integrated Radeon Vega 10, about 14 GiB visible, Pop!_OS 22.04). Every rule above counts physical cores; on an SMT machine `logical` in the terrain worker rule is read as `physicalCores` where it is known, so the reference machine gets 1 terrain worker and 3 batch workers, not the 5 and 7 its thread count would give. The terrain cache cap and the resident target stay at the 8 GB figures (1.2 GiB, 3.3 GB) although `0.15 x total memory` would allow more there. The probe's worker-scaling curve on this machine is recorded up to 8 workers so the SMT gain is visible; it does not raise any worker count. The 4-core batch gate (0.20 ms per tick at full efficiency, 0.16 ms at 0.8) is first measured at M8 on this machine; if it misses after the levers of M8 and M13, it returns to the owner as a decision and is not relaxed. The derating factor of section 4.9 gives the owner a first view of it at M0, before the M8 formats freeze (review S1).

### 5.3 Patterns applied

| Pattern | Use at M0 |
|---|---|
| PERF-MEM-01 | Header with magic, version and layout hash; a thread refuses a mismatch (sections 3.8, 4.4) |
| PERF-MEM-12 | The probe measures the largest single buffer, the largest total and the behaviour at the limit |
| PERF-BLD-01 | Chunks: entry (React, shell, i18n), MapLibre, one per worker. Engines appear only in worker bundles. Every package sets `sideEffects: false`. The entry chunk has a byte budget |
| PERF-BLD-02 | `codeCache: true` on the scheme, `v8CacheOptions: 'bypassHeatCheck'`, stable script URLs within a build; `module.enableCompileCache()` in `tools` |
| WASM-53 | `kernels.wasm` inside the ASAR archive (this replaces the unpack advice of PERF-BLD-04 for this file) |
| PERF-WASM-02 | One call per batch of blocks, never per block |
| PERF-MSR-01, -02, -03, -09 | Section 4.8 and 5.5 |
| PERF-MSR-05 | `span(name)` wraps User Timing and is compiled out of the release flavour; always-on numbers live in a shared counter block |
| PERF-UI-01, -04 | Three tiers of state from the first component; React Compiler on, with its lint rules |
| PERF-IO-07 | The little-endian assertion and the cross-runtime hash golden |
| IMP-22 | Kernel module, GPU probe and probe workers load lazily |

### 5.4 Memory at M0

| Consumer | Size | Note |
|---|---|---|
| Spike Wasm memory | 8 MiB, only while a probe or spike runs | Fixed; `initial` equals `maximum` |
| SQLite page cache | at most 32 MB | `cache_size = -32000` (DB-17) |
| Write-ahead log file | at most 32 MiB on disk | `journal_size_limit` |
| Diagnostics | at most 10 MiB on disk | 5 x 2 MiB |
| Frame ring and counter block | 4 KiB and 1 KiB | Preallocated once |
| Probe allocations | up to the safety cap, released at once | Reserved, not touched |

The idle shell (window, empty map, database thread) should stay under 400 MB across all processes [E]; the probe records the real figure from `app.getAppMetrics()`.

### 5.5 Harness and gate

```ts
// packages/tools/src/bench/registry.ts
export interface BenchCase {
  readonly budgetIds: readonly string[];          // every id must exist in budgets.json
  readonly runtime: 'node' | 'electron-renderer' | 'electron-utility';
  readonly kernelSet: 'ts' | 'wasm' | 'none';
  /** Builds inputs from an integer seed. Runs once per process, outside the timed region. */
  setup(seed: number): Promise<BenchState>;
  /** The timed body. Returns a value folded into the checksum; must not allocate for kernel cases. */
  run(state: BenchState): number;
  /** Exact counters read after the last run (PERF-MSR-03). */
  counters?(state: BenchState): Readonly<Record<string, number>>;
  readonly expectedChecksum: string | null;
}
```

`pnpm bench [filter]` runs the registry and writes one `bench-result` file. Node cases run in child processes. Renderer and utility cases are driven through Playwright against the end-to-end flavour and read their numbers from the frame ring and counter block. `pnpm bench:gate` applies section 4.8 and prints a Markdown table (id, value, budget, baseline, verdict) that CI posts into the pull request. A budget id with no result, or a result with no budget id, fails the gate, so a benchmark cannot be dropped quietly; the only exception is a `ref-machine` row off the reference machine, which prints "not evaluated" (gate modes, section 4.8).

**Reference-machine runbook** (`docs/runbooks/reference-machine.md`, written at T25 and followed at T29; review D7). It lists: the toolchain and how `ci/setup.sh` installs it on Pop!_OS 22.04; the machine state before a run (mains power, other applications closed, the power profile named in the runbook, a 5-minute idle); the commands (`pnpm package:e2e`, the full probe, started from the About and diagnostics dialog, `pnpm bench --ref`, `pnpm bench:gate --ref`); where the results go (`hardware-profile.json` and `baselines/M0.<machine>.json` committed through a pull request with the gate table in its description); and how the owner runs it alone or with the agent through Remote Control (shared decision 2.9). A reference run is evidence only when its files are committed and the gate table is attached. If the owner accepts the reference machine as an on-demand self-hosted runner (open question 9), the runbook gains the runner set-up and the evidence becomes a CI run link.

### 5.6 Operation counters

Counters are `u32` slots in the per-worker context block (section 3.8). The TypeScript references increment a `Uint32Array(16)` with the same slot numbers, and the parity test compares counters as well as output bytes (WASM-24 item 2). Because counters are exact, the `counter` gates run on shared CI runners on both systems in every pull request; the `ref-machine` gates run on the reference machine at the milestone exit. A counter that changes without a time change is still reported.

### 5.7 Cost of the overlay itself

The overlay reads the counter block and the frame ring four times a second and writes text nodes directly; it holds no React state that changes per frame (PERF-UI-01, tier 2). Target: under 0.2 ms per update [E], checked by comparing `app.frame.empty-map` with the overlay shown and hidden.

---

## 6. Design patterns used

Each use is named in the module header as `Pattern: <name>` (STD-PAT-00).

| Pattern | Where at M0 | Why | Deliberately not used |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY-06) | (a) One compiled `WebAssembly.Module` shared by every worker; an instance holds only the per-worker state (stack pointer, context offset). (b) Prepared statements cached by SQL text in the driver (DB-12). (c) Compiled ICU messages cached per locale and key, and one `Intl` formatter per locale and option set in `shared/lib`. (d) One frozen header set and one content-type table reused by every `app://` response | The shared part is costly to build (compile, prepare, parse) and never changes | Diagnostic records, settings values, probe results: few, short-lived, no shared part. No interning of event names: they are string literals already. The large Flyweight uses (entity types, icons, tile metadata, styles) start at M1 to M3; M0 builds none of them early |
| Ports and adapters (STD-PAT-06) | Section 2.6: `Hasher`, `Settings`, `SqlDriver`, root registry; `shared/map-adapter` around MapLibre | Runtime differences and a release-candidate engine binding stay behind one file each | No port for the diagnostics writer or for `fs` in the protocol handler: one implementation, one runtime |
| Dependency injection without a container (STD-PAT-15) | One composition root per runtime: `main/index.ts`, `preload/index.ts`, each worker entry, `tools/src/cli.ts`, each test | Tests pass in-memory adapters; no hidden globals | No decorators, no service locator, no module-level singletons. The one map instance is owned by `app/map-host` and passed down (STD-FSD-10) |
| Registry (STD-PAT-07) | Migration list, IPC channel list, benchmark registry, root registry, settings registry | Order and content are visible in one file | No registration by import side effect |
| Facade (STD-PAT-10) | `window.bridge`; `shared/api`; `createMapAdapter()` | Small public surfaces that an API report can show | No wrapper around a single function |
| Repository (STD-PAT-11) | `SettingsRepo` over typed queries | Collection-style access to rows | Not for diagnostics (an append-only writer) |
| Strategy (STD-PAT-03) | The three `Hasher` implementations; the compression function passed to `createSha256` | One interface, three runtimes | Gate kinds are a discriminated union with an exhaustive `switch` (STD-PAT-13), not classes. The `SqlDriver` is chosen at build time, not at run time |
| State (STD-PAT-04) | Probe run (`idle`, `running`, `done`, `failed`) and graphics state (`ok`, `software`, `blocked`) as unions with a pure `transition` function | Illegal combinations cannot be represented | Overlay visibility is a flag |
| Observer (STD-PAT-05) | The `settings:changed` event; store subscriptions | Many readers, one writer | Never inside a kernel |
| Arena (STD-PAT-09) | Per-worker scratch arena; the frame ring | No allocation in measured loops | Not for interface objects |
| Builder (STD-PAT-14) | `aHardwareProfile()`, `aBenchResult()` in `@miltiadis/domain/testing` | Short tests | Never in production code |
| Command, Memento, event sourcing, structure-of-arrays, double buffer | Not at M0 | Nothing is undoable or simulated yet | They arrive at M3, M7 and M8 |

---

## 7. Interfaces

### 7.1 `@miltiadis/domain`

```ts
export type Brand<T, B extends string> = T & { readonly __brand: B };
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };
export function ok<T>(value: T): Result<T, never>;
export function err<E>(error: E): Result<never, E>;
export function assertNever(x: never): never;
export function assertLittleEndian(): void;                 // throws InvariantError('det.endian') on a big-endian host
export function toHex(bytes: Uint8Array): string;           // lower case
export function fromHex(hex: string): Result<Uint8Array, DataError>;

/** Streaming SHA-256. `digest()` returns 32 bytes and leaves the hasher finished until `reset()`. */
export interface Hasher { update(bytes: Uint8Array): this; digest(): Uint8Array; reset(): void }
export interface HasherFactory { readonly id: 'sha256-ts' | 'sha256-wasm' | 'sha256-node'; create(): Hasher }
export type CompressFn = (state: Uint32Array, data: Uint8Array, offset: number, nBlocks: number) => void;
export function createSha256(compress?: CompressFn): Hasher;   // default: compressTs
export function sha256(bytes: Uint8Array): Uint8Array;          // one-shot, TypeScript reference

export interface Settings {
  get<K extends SettingKey>(key: K): Promise<Result<SettingValue<K>, SettingsError>>;
  set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<Result<void, SettingsError>>;
  subscribe(listener: (key: SettingKey) => void): () => void;
}
```

Sub-path `@miltiadis/domain/testing`: `seededInts(seed)`, `installThrowingMath()`, the builders, `createMemorySettings()`.

### 7.2 `@miltiadis/terrain/kernels`

```ts
export const SPIKE_LAYOUT: { readonly pages: 128; readonly headerOffset: 0x100000; /* ... section 3.8 */ };
export function createSpikeMemory(): WebAssembly.Memory;       // shared, initial = maximum = 128 pages; writes header and test region
export function compileKernels(source: Response | Promise<Response> | Uint8Array): Promise<WebAssembly.Module>;
export type KernelAttachError =
  | { code: 'kernel.attach.layout-mismatch'; field: 'magic' | 'layoutVersion' | 'layoutHash' | 'abiVersion' }
  | { code: 'kernel.attach.no-slot' } | { code: 'kernel.attach.heap-base' } | { code: 'kernel.attach.instantiate' };
export interface KernelInstance {
  readonly workerIndex: number; readonly ctx: number;          // byte offset of the context block
  readonly exports: KernelExports;                             // GENERATED type from abi.json
  readonly counters: Uint32Array;                              // 16 slots, view into the context block
}
export function instantiateKernels(module: WebAssembly.Module, memory: WebAssembly.Memory): Result<KernelInstance, KernelAttachError>;
export interface SelfTestResult { readonly ok: boolean; readonly failedStep: 'checksum' | 'sha256' | 'stack' | 'canary' | null; readonly ms: number }
export function runSelfTest(k: KernelInstance): SelfTestResult;
```

`@miltiadis/sim` exports `createWasmHasherFactory(k: KernelInstance): HasherFactory`.

### 7.3 Wasm exports (`crates/kernels-wasm/abi.json`, ABI version 1)

| Export | Signature | Returns |
|---|---|---|
| `abi_version` | `() -> u32` | 1 |
| `layout_hash` | `() -> u32` | The value in the header at +8 |
| `sk_sha256_compress` | `(ctx: u32, state: u32, data: u32, n_blocks: u32) -> u32` | Status. Adds `n_blocks` to counter 0 |
| `tk_checksum_u16` | `(ctx: u32, data: u32, n_words: u32) -> u32` | The checksum. Adds `n_words` to counter 2 |
| `tk_stack_probe` | `(ctx: u32, depth: u32, seed: u32) -> u32` | Mismatch count. Adds words read to counter 1 |
| `__stack_pointer`, `__heap_base` | Exported globals | WASM-13 |

All arguments are byte offsets or counts. Status codes: 0 ok, 1 range outside memory, 2 misaligned offset, 3 count above the limit. A status other than 0 is also written to `lastError` in the context block. Imports: exactly `env.memory`. `check-module.ts` fails the build if the import list, the export list or the feature set differs (WASM-22).

`.cargo/config.toml` for the target: `-C target-feature=+simd128,+atomics`, link arguments `--import-memory`, `--shared-memory`, `--max-memory=8388608`, `--export=__stack_pointer`, `--export=__heap_base`, `-z stack-size=65536`, and `--remap-path-prefix` (WASM-03, WASM-05, WASM-40). Release profile: `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip = "debuginfo"`, `overflow-checks = true` (WASM-04). Whether `--max-memory` can stay a build-time constant when M2 sizes the arena from the hardware profile is open item R-14 in section 13.

### 7.4 IPC contract

```ts
// packages/app/src/ipc-contract/define-channel.ts
export interface Channel<N extends string, Req extends z.ZodType, Res extends z.ZodType> {
  readonly name: N; readonly request: Req; readonly response: Res;
}
export function defineChannel<N extends string, Req extends z.ZodType, Res extends z.ZodType>(c: Channel<N, Req, Res>): Channel<N, Req, Res>;
export type IpcError = { readonly code: 'ipc.bad-request' | 'ipc.bad-sender' | 'ipc.handler-failed' | 'user.cancelled'; readonly message: string };
export type IpcReply<C> = C extends Channel<string, z.ZodType, infer Res> ? Result<z.infer<Res>, IpcError> : never;
// packages/app/src/main/ipc/register.ts
export function registerChannel<C extends AnyChannel>(channel: C, handler: (req: RequestOf<C>) => Promise<IpcReply<C>> | IpcReply<C>): void;
```

`registerChannel` is the only caller of `ipcMain.handle`. For every call it checks that `event.senderFrame` is the main frame of `app://bundle`, parses the request, runs the handler, and in development and test builds also parses the response (STD-SEC-06; DB-16). Failures return an `IpcError` and log `ipc.rejected` with the channel name and code.

| Channel | Request | Response |
|---|---|---|
| `app:getBuildInfo` | `{}` | `BuildManifest` plus `runtime` |
| `settings:get` | `{ key: SettingKey }` | `{ value: unknown }`, parsed with the key's schema on both sides |
| `settings:set` | `{ key, value }` | `{}` |
| `perf:mark` | `{ name: 'first-map-frame' \| 'shell-mounted', tMs: number }` | `{ sinceProcessStartMs: number }` |
| `diagnostics:log` | `{ level, event: RendererEvent, data }` where `RendererEvent` is the subset `csp.violation`, `graphics.checked`, `gpu.probed`, `kernel.selftest`, `error.uncaught` | `{}` |
| `diagnostics:export` | `{}` (main shows the save dialog) | `{ saved: boolean, bytes: number }` |
| `probe:begin` | `{}` | `{ probeUrl: '~probe/probe.bin', fileBytes, capBytes, utilityPart }` |
| `probe:sample` | `{ label: string }` | `{ rendererPrivateBytes: number, freeBytes: number }` |
| `probe:finish` | `{ rendererPart: RendererProbePart }` | `HardwareProfile` |

One event goes from main to the window: `settings:changed { key }`. The probe flow of section 2.7 is built from `probe:begin`, `probe:sample` and `probe:finish`, so it stays request and response only. No channel takes a path, SQL text or a table name.

### 7.5 Preload bridge

```ts
// packages/app/src/preload/index.ts exposes exactly this object as `window.bridge`.
export interface Bridge {
  readonly app: { getBuildInfo(): Promise<IpcReply<typeof getBuildInfo>> };
  readonly settings: {
    get(key: string): Promise<Result<{ value: unknown }, IpcError>>;
    set(key: string, value: unknown): Promise<Result<Record<string, never>, IpcError>>;
    onChanged(listener: (key: string) => void): () => void;
  };
  readonly perf: { mark(name: string, tMs: number): Promise<Result<{ sinceProcessStartMs: number }, IpcError>> };
  readonly diagnostics: { log(level: string, event: string, data: Record<string, unknown>): Promise<unknown>; exportBundle(): Promise<unknown> };
  readonly probe: { begin(): Promise<unknown>; sample(label: string): Promise<unknown>; finish(part: unknown): Promise<unknown> };
}
```

The preload imports `names.ts` only, so no Zod code is bundled into it. Typing and response parsing happen in `shared/api`, which is the only renderer code that reads `window.bridge` and which wraps it as a typed `Settings` adapter and typed clients (STD-SEC-07; STD-FSD-07). The bridge object is frozen, and its surface is listed in `etc/app-bridge.api.md`.

### 7.6 Worker messages

```ts
// packages/app/src/workers/probe.worker.ts
export type ProbeRequest =
  | { kind: 'attach'; module: WebAssembly.Module; memory: WebAssembly.Memory }
  | { kind: 'isolation' } | { kind: 'buffers'; capBytes: number }
  | { kind: 'ranged-read'; url: string; fileBytes: number; seed: number }
  | { kind: 'scaling-step'; ms: number } | { kind: 'stack-stress'; depth: number; rounds: number; privateStack: boolean };
export type ProbeReply =
  | { kind: 'attached'; workerIndex: number; selfTest: SelfTestResult }
  | { kind: 'isolation'; crossOriginIsolated: boolean; sharedArrayBuffer: boolean }
  | { kind: 'buffers'; part: HardwareProfile['buffers'] } | { kind: 'ranged-read'; part: HardwareProfile['rangedRead'] }
  | { kind: 'scaling-step'; blocks: number } | { kind: 'stack-stress'; mismatches: number; canaryIntact: boolean }
  | { kind: 'failed'; step: string; code: string };
```

Messages are validated once at worker start (STD-TS-17). `shared/worker-client` exports `createWorkerClient<Req, Reply>(url: URL)` with `request(msg, { signal })`, and is the only code that calls `new Worker`. The GPU probe worker takes `{ kind: 'probe' }` and answers with a `GpuProbe`.

### 7.7 Storage

`SqlDriver`, `Stmt` and `SqlValue` are exactly DB-12. `defineQuery({ sql, params, row })` is DB-44. The database thread speaks one message shape:

```ts
export type DbRequest = { id: number; op: 'settings.get'; key: string } | { id: number; op: 'settings.set'; key: string; json: string; nowMs: number }
  | { id: number; op: 'meta.info' } | { id: number; op: 'close' };
export type DbReply = { id: number; ok: true; value: unknown } | { id: number; ok: false; code: string };
```

Operations are named; the thread accepts no SQL text (DB-16). The wall-clock time is passed in by main, so the storage code itself never reads a clock.

### 7.8 Map adapter

```ts
// packages/app/src/renderer/shared/map-adapter/index.ts
export interface MapAdapter {
  mount(container: HTMLElement): void;            // moves the one canvas; never creates a second map
  onFirstFrame(listener: () => void): () => void;
  onFrame(listener: (intervalMs: number) => void): () => void;   // feeds the frame ring
  panBy(dxPx: number, dyPx: number): void; getCenterE7(): { lonE7: number; latE7: number }; getZoomMilli(): number;
  destroy(): void;
}
export function createMapAdapter(opts: { workerUrl: URL; style: EmptyStyle }): MapAdapter;
```

M1 extends this interface with sources and layers. Nothing outside `shared/map-adapter` imports MapLibre; a lint rule with a failing fixture enforces it.

### 7.9 Commands

| Command | Does |
|---|---|
| `pnpm check` | In order: format check; `tsc --build`; ESLint; Steiger; `cargo fmt --check`; `cargo clippy -- -D warnings`; `cargo deny check`; `pnpm kernels:build`; `cargo test`; Vitest (unit, property, parity, lint fixtures, type tests); documentation checks; `tools tokens --check`; workflow lint; fixture lock check; test-budget gate; licence report; counter gates. The same steps run in CI, split into parallel jobs (section 11.6; STD-REPO-04) |
| `pnpm check:changed` | The local tier (`test-strategy.md` section 5; review D8). Format check and ESLint on changed files; `tsc --build` (incremental); `vitest run --changed` against the merge base, which runs the unit, property (100 runs, fixed seed) and contract tests of the changed packages and their dependants; `cargo clippy` and `cargo test` only when `crates/` changed; `tools tokens --check` only when `tokens.json` changed. Budget 90 s on the reference machine. The Stop hook runs it; it never replaces `pnpm check` before a push |
| `pnpm kernels:build` | `cargo build --release --locked --offline --target wasm32-unknown-unknown`, module checks, ABI generation, copy into `packages/terrain/dist/kernels/` |
| `pnpm dev`, `pnpm build` | electron-vite development server; production build of main, preload, renderer and workers |
| `pnpm package`, `pnpm package:e2e` | Thin installer and unpacked folder, release flavour or end-to-end flavour |
| `pnpm test:e2e --project=mouse\|touch`, `pnpm test:spikes` | Playwright against the end-to-end flavour; the spike suite writes the spike report |
| `pnpm bench [filter] [--ref]`, `pnpm bench:gate [--ref]` | Section 5.5; the two gate modes of section 4.8 |
| `pnpm spike <id>` | Runs one spike through the small launcher of T13 (S-01 to S-03 before Playwright exists) and writes its per-system record (section 3.10) |
| `pnpm tools probe:report <file>` | Markdown report and the restated budget table |
| `pnpm tools offline <artefact>` | Zero-request test (section 10.6) |
| `pnpm tools licences`, `docs:index`, `docs:check`, `release:check-fuses <artefact>`, `release:smoke <artefact>` | Licence report; documentation index and link checks; fuse read-back; smoke start that waits for `READY` |
| `pnpm golden:update` | The only way a golden file changes (STD-TEST-06) |
| `pnpm tools tokens [--check]` | Generates `tokens.css` and `tokens.ts` from `docs/design/tokens/tokens.json`; `--check` fails on stale output (T31) |
| `pnpm tools test-budget`, `fixtures:check` | Test counts and total seconds against `tests/budget.json`; every committed fixture listed in `fixtures.lock.json` with its hash (shared decisions 6.4) |
| `pnpm tools workflow-lint`, `ci-times [--runs 10]` | The public-repository workflow rules; p50 and p95 wall time per tier and per job over the last runs (section 11.6) |

---

## 8. User interface

**Screens.** The build plan lists none beyond the shell of the Map workspace. M0 ships that shell: the Plan page fills the window with the map region, and a small status corner shows the app version. Two developer surfaces are added (change 14 in section 1.4, open question 6), and two graphics states.

| Surface | Slice | Content | Opened by |
|---|---|---|---|
| Map shell | `pages/plan`, `widgets/map-canvas`, `app/map-host` | One MapLibre canvas with an empty style (background colour only) | Always |
| Performance overlay | `widgets/perf-overlay` | Frame p50, p95, p99 and count over 16.7 ms; cross-origin isolation; graphics class; WebGPU status; active kernel set and self-test result; counter slots. Later milestones add rows | `Ctrl+Alt+P`, or a switch in the dialog; persisted as `dev.overlay.visible` |
| About and diagnostics | `widgets/diagnostics-panel` | Build manifest (version, commit, kernel hash, fuses), runtime versions, "Run hardware probe" with progress and a summary of the result, "Export diagnostics" | `Ctrl+Alt+D`, or a tap on the version label |
| Software-graphics warning | `app/map-host` | A dismissible `Callout` (tone `warning`, `role="status"`): the map runs without hardware acceleration and will be slow | Graphics class `software` |
| No-graphics message | `app/map-host` | A blocking `Callout` (tone `danger`, `role="alert"`) in place of the map, naming the requirement (hardware WebGL2) and offering "Export diagnostics" | Graphics class `none` |

**Base components** (`shared/ui`), built on React Aria Components for behaviour, with our own tokens and CSS Modules for the look (shared decisions 2.11 and 3.8; review U1, D6). Each is our own source, one folder per component, following the design-system guideline of the same name in `docs/design/design-system/`.

| Component | React Aria part | Note |
|---|---|---|
| `Button` | `Button` | Press by mouse, keyboard and touch through `usePress` |
| `IconButton` | `Button` with `aria-label` | Shows a visible text label on touch input; no tooltip is relied on (shared decisions 6.3) |
| `Dialog` | `Modal`, `Dialog`, `Heading` | Focus trap and restore; closes by `Esc`, its close button and a tap outside (`isDismissable`) |
| `Callout` | none (hand-built, `role="note"`, `"status"` or `"alert"`) | The design-system name; replaces the plan's earlier `Banner` |
| `Switch` | `Switch` | The overlay switch |
| `ProgressBar` | `ProgressBar` | Probe progress. Not in the design system yet; T16 adds its guideline to the design-system list, because `Meter` shows a value in a range, not progress (review U6) |
| `VisuallyHidden` | `VisuallyHidden` | |

`Popover` is used only by spike S-11 at M0. Context menus at M1 use `MenuTrigger trigger="contextMenu"` (mouse, keyboard and long press). Tree and grid stay on TanStack Virtual with hand-built roles (shared decisions 2.11). Every interactive element is at least 44 by 44 CSS pixels through one token, `--size-target-min` (STD-A11Y-02). Styling is CSS Modules with custom-property tokens in `app/styles/tokens.css`; no inline style attributes in our code, because the policy has no `'unsafe-inline'`. React Aria's own inline styles are set through the style object and are allowed; the `<style>` element that `usePress` injects is the one known conflict, and spike S-11 settles it.

**Tokens and fonts** (shared decisions 3.8; review U2, U10). One token source, `docs/design/tokens/tokens.json` in the Design Tokens Community Group format, with a primitive layer (raw colours, sizes, durations) and a semantic layer (`surface`, `accent`, `line-control`, `switch-off`, ...) that refers to it. The dark theme is filled now; the day theme (M3) and the dimmed night map style (M2) are named, empty slots (shared decision 2.10), so a theme is a data change. `pnpm tools tokens` writes `app/styles/tokens.css` (custom properties per theme under `[data-theme]`, type styles as custom properties, not global classes) and `shared/ui/tokens.ts` (typed values for MapLibre styles, canvas and print, which cannot read custom properties). Both files start with a `GENERATED:` line, and `--check` fails CI when either is stale. `docs/design/design-system/tokens.py` loads the same JSON, so the design generators and the app read one file. Inter (variable) and JetBrains Mono are bundled as WOFF2 under `app/styles/fonts/` (the policy allows `font-src 'self'` only). JetBrains Mono has no Greek Extended glyphs, so the monospace stack is `JetBrains Mono, Inter` and Greek text in monospace falls back to Inter.

**State** (STD-REACT-03, -04; PERF-UI-01). Zustand 5.1.0 vanilla stores, read with `useSyncExternalStore` through selectors: `settingsStore` (`shared/config`, filled from the `Settings` adapter and updated on `settings:changed`), `graphicsStore` (`app/map-host/model`), `probeStore` (`widgets/diagnostics-panel/model`, the state machine of section 6). The overlay's numbers are not in any store: one animation-frame callback in `shared/perf` reads the frame ring and counter block and writes text nodes. No component uses `useMemo`, `useCallback` or `React.memo` (STD-REACT-02).

**Mouse and touch.** The input contract of shared decisions 6.3 applies from M0 (review U11): the map region sets `touch-action: none` and pans and pinches through MapLibre's handlers; page visual zoom is locked; Chromium's own long-press menu and text selection are off outside text fields; a device with any touch point is treated as touch-capable; the minimum window is 1280 by 720 CSS pixels. On the empty map: drag pans, wheel and pinch zoom, arrow keys pan, `+` and `-` zoom (MapLibre's handlers through the adapter). Spike S-06 proves long press at M0; the long-press menu itself, the full gesture set and the measuring tools are M1. Nothing is shown on hover only. Both developer surfaces open by keyboard and by a tap; the dialog closes by `Esc`, by its close button and by a tap outside it.

**Languages.** i18next 27.2.11 and react-i18next 18.0.3 with the ICU plugin (pinned at task T19 after the peer-range check of spike S-19). Resources are imported JSON; no HTTP back end is installed. Keys are typed from the `en` files, so a wrong key is a compile error (STD-I18N-02). The `lang` attribute of the document follows `ui.locale`. Numbers and dates in the interface use cached `Intl` formatters in `shared/lib`; engines never format (STD-I18N-05). A lint rule (`i18next/no-literal-string`, pinned at T19) fails on a literal string in JSX. One unit test reads every locale file and checks that each character has a glyph in Inter, and each character of a monospace role has one in the stack `JetBrains Mono, Inter`; it names the first missing character and its file (review U10). Text in a language other than the interface's carries its own `lang` attribute (shared decisions 3.8; enforced from M3).

**Accessibility** (STD-A11Y-01 to -03). Target: WCAG 2.2 level AA with the enhanced target size. The dialog traps focus, restores it on close and has a labelled title. The map container has `role="application"` and a translated label. The overlay is `aria-hidden`, because it is a developer display that changes four times a second. The blocking message is an `alert`. Colour pairs in the tokens meet 4.5:1. `prefers-reduced-motion` turns off the scripted pan easing outside benchmarks. The end-to-end suite runs axe-core on the shell and on the dialog.

---

## 9. Standards and comments

### 9.1 The rules that bite at M0, and how each is enforced

**Compiler.** `tsconfig.base.json` is the flag set of STD-TS-01, unchanged. Each project sets `lib`, `types` and `isolatedDeclarations`:

| Project | `lib` | `types` | `isolatedDeclarations` |
|---|---|---|---|
| `domain` (core), `terrain`, `sim` | `es2024` | none (`terrain` adds its own `wasm-types.d.ts`) | on |
| `domain/src/schemas` (sub-project) | `es2024` | none | off (STD-TS-12) |
| `symbology` | `es2024`, `webworker` | none | on |
| `app` main and preload | `es2024` | `node`, `electron` | off |
| `app` renderer; `app` workers | `es2024`, `dom`, `dom.iterable`; `es2024`, `webworker` | `vite/client`; none | off |
| `tools` | `es2024` | `node` | off |

`tsc --build` (TypeScript 7.0.2) compiles and type-checks. ESLint 10.16.0 with typescript-eslint 8.75.0 reads the same files through TypeScript 6.0.2, installed under the alias of STD-TS-02. A CI step compares the diagnostics of the two compilers on a small probe file, so a divergence is seen.

**Lint.** One `eslint.config.js`, every rule `error`, `--max-warnings 0` (STD-TS-18). Core rules are used where a selector is enough; `eslint-plugin-local` holds the rest. Each row has a fixture that must fail (STD-TEST-15).

| Rule | Scope | Enforces |
|---|---|---|
| `local/package-boundaries` | All | Import direction of STD-TS-11; `app` may import engine run-time code only under `workers/` and `main/probe/`; `tools` never imports `app` |
| Determinism block of SIM-DET-02 | `domain`, `terrain`, `sim` | The `Math` allow-list; `**` and `**=`; computed or aliased `Math`; `Date`, `Intl`, `performance`, `crypto`, `navigator`, timers, `WeakRef`; `for...in`; `sort` without a comparator; `localeCompare`, `toLocale*`, `normalize`; imports of `node:*`, `proj4` and `app` |
| `local/exact-math-only-in-det-math` | Engines | `Math` is touched only in `det-math/exact.ts` |
| Single-door rules (`no-restricted-imports`, `no-restricted-syntax`) | `app` | `node:sqlite` only in `node-sqlite-driver.ts`; `maplibre-gl` only in `shared/map-adapter`; `new Worker` only in `shared/worker-client`; `window.bridge` only in `shared/api`; `ipcMain.handle` only in `register.ts`; `contextBridge` only in the preload |
| SQL rules (DB-51) | `app` main | `prepare` and `exec` take a constant string; `exec` only in the migration runner and the opening sequence |
| Security rules | All | `eval`, `new Function`, `dangerouslySetInnerHTML`, `shell.openExternal`, `sendSync` |
| `local/comment-tags` (STD-CMT-06) | All | Section 9.2 |
| `local/module-header` (STD-CMT-05) | Engines, slice `index.ts`, entry files | A TSDoc header with "Owns", "Does not own" and "Runs in" |
| TSDoc and JSDoc set of STD-CMT-19; `@ts-ignore` ban; suppressions need `-- SAFETY:` (STD-CMT-13) | All | Contracts on exports |
| typescript-eslint `strictTypeChecked`; `switch-exhaustiveness-check`; React hooks and compiler rules | All; `app` renderer | STD-TS-03, -06; STD-REACT-01 |

**Steiger** 0.10.0 with `@feature-sliced/steiger-plugin` 0.8.2 runs on `packages/app/src/renderer/` only: the recommended set plus `fsd/no-wildcard-exports` and `fsd/import-locality` (STD-FSD-11). Planned slices that hold one consumer are destinations, not violations (R1 finding 7); the insignificant-slice rule is off until M3.

**Rust.** `clippy.toml` bans `HashMap`, `HashSet`, `mul_add`, `static mut` and thread-locals (`disallowed_types`, `disallowed_methods`; WASM-13, WASM-21). `#![deny(unsafe_code)]` in `tk-core` and `sk-core`; `unsafe` appears only in `kernels-wasm/src/mem.rs` and `exports.rs`, each use with a `// SAFETY:` line (`clippy::undocumented_unsafe_blocks`). `#![deny(missing_docs)]` everywhere.

**Formatting and commits.** One formatter (Prettier, pinned at T02) and `rustfmt`; LF line ends; Conventional Commits checked by commitlint (STD-REPO-01, -06).

### 9.2 The comment standard (`docs/standards/comments.md`)

The file restates STD-CMT-01 to -21 as the project's rule and adds nothing to them. Its core is the tag vocabulary, which `local/comment-tags` reads from one data file, `packages/tools/eslint-plugin-local/tags.json`:

| Tag | Must be followed by |
|---|---|
| `INVARIANT:` | The condition, and what relies on it |
| `DETERMINISM:` | The rule kept, and the test that proves it |
| `PERF:` | The reason for the shape, and `Bench: <budget id>`; the id must exist in `budgets.json` |
| `SAFETY:` | Why the cast, assertion, suppression, `unsafe` block or shared-memory access is sound |
| `SECURITY:` | The threat and the control |
| `THREAD:` | The runtime that owns or may write the data |
| `UNITS:` | Layout and units of packed data |
| `ASSUMPTION(<id>):` | An id from the assumption table |
| `TODO(#<issue>):` | An issue id |
| `GENERATED:` | First line of a generated file: generator and source |

The rule rejects any other upper-case word followed by a colon at the start of a comment, bare `TODO`, `FIXME` and `XXX`, a tag with no text, and a `PERF:` without a known benchmark id. The same script checks Rust comments through a line scan in `tools/src/docs/`. A new tag needs a decision record. Comments state facts about the code and never give orders to a tool (STD-CMT-12).

### 9.3 Templates, in full

**Root `AGENTS.md`.** The file exists before M0: the pre-M0 pull request created it with the session routine and the delivery rules (review D16). T01 extends it with the sections below and keeps what is there; where the two overlap, the existing text is kept and the section below is merged into it.

```md
# Instructions for coding agents (repository root)

Offline, map-based planning, simulation and after-action review tool for the desktop.
It is a planning and analysis aid. Do not describe it or its features as a game.

## Commands (run from the repository root)
- Everything a pull request needs: `pnpm check`
- Fast local check of what changed (run by the Stop hook): `pnpm check:changed`
- Set up a new machine or agent environment: `bash ci/setup.sh`
- One package's tests: `pnpm --filter @miltiadis/<package> test`
- Rust kernels: `pnpm kernels:build` (needs the toolchain in `rust-toolchain.toml`)
- End to end: `pnpm package:e2e`, then `pnpm test:e2e --project=mouse` and `--project=touch`
- Benchmarks and gate: `pnpm bench`, `pnpm bench:gate`
- Goldens change only through `pnpm golden:update`, and the pull request says why.

## Boundaries
- Import direction: domain <- terrain <- sim; domain <- symbology; all four <- app; all but app <- tools.
- Feature-Sliced Design applies only inside `packages/app/src/renderer/`.
- `domain`, `terrain`, `sim` use integers, no `Date`, no `Intl`, and only `Math` through `det-math/exact.ts`.
- Rust: `unsafe` only in `crates/kernels-wasm/src/mem.rs` and `exports.rs`. No allocator, no statics.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator to run.
- The application makes no network request of any kind. Do not add code or dependencies that do.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, module headers, READMEs and this file are still true after the change.
- A kernel change touches the Rust kernel, the TypeScript reference and a vector together.
- No benchmark regresses by more than 15 %; counter gates are unchanged or explained.

## Ask the owner first
- A new dependency (npm or crate), a new comment tag, a golden update, a file-format or schema version change,
  a new IPC channel, a change to the content security policy or the fuses, a new named model assumption.
- Anything about engagement outcome models or real capability values: that content is the owner's.

## Where things are
- Decisions: `docs/decisions/` (cite as ADR-nnnn). Standards: `docs/standards/`. Index: `docs/INDEX.md`.
- Nearest `AGENTS.md` wins: each package has its own short file.
```

**Package `AGENTS.md`.** The shape is the complete example in R1 section 1.4: one paragraph on what the package is and where it runs, then "Commands", "Boundaries", "Done means" and "Ask the owner first". The M0 content per package:

| Package | Boundaries line | Ask first |
|---|---|---|
| `domain` | Imports Zod only. Schemas live in `src/schemas/` (the sub-project without `isolatedDeclarations`) | Any schema version change |
| `terrain` | Imports `domain`. `abi.generated.ts` is generated from `crates/kernels-wasm/abi.json` | Any change to the memory layout or the ABI version |
| `sim` | Imports `domain`, `terrain` | A golden update |
| `symbology` | Imports `domain`. The mil-sym library is imported only here, from M3 | |
| `app` | Main, preload, renderer and workers are separate projects. One door each for the bridge, MapLibre, workers and SQLite (section 9.1) | A new channel, permission, policy source or fuse change |
| `tools` | Never imports `app`. Node only | A change to a gate threshold or to `budgets.json` |
| `crates/` | Kernel crates have no dependencies; `kernels-check` has dev-dependencies only, vendored | A new crate; a toolchain change |

**`CLAUDE.md`**, beside every `AGENTS.md`, is one line: `@AGENTS.md` (STD-CMT-15).

**Package `README.md`** (at most 60 lines, STD-CMT-16):

```md
# @miltiadis/<package>
<One sentence: what it is for.>

## Runs in
<Runtimes: Web Worker, Node 24 and 26, utility process, renderer, main.>

## Public interface
<Entry points and sub-paths, one line each. Link to etc/<package>.api.md.>

## Depends on / must not import
<Allowed packages. What is forbidden and why, with the ADR.>

## Invariants
<Three to six facts that must stay true, each with the test that proves it.>

## Test
<Exact commands.>

## Decisions
<ADR-nnnn, one line each.>
```

**Module header:** the form of STD-CMT-05, shown in section 9.4.

**Decision record** (`docs/decisions/NNNN-title-with-dashes.md`, MADR 4.0.0, STD-REPO-03):

```md
---
status: accepted            # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-09
decision-makers: <owner>
source: DR-3                # the design or amendment id this record mirrors, if any
---
# <Short title: the problem and the choice>

## Context and Problem Statement
## Decision Drivers
## Considered Options
## Decision Outcome
Chosen option: "<option>", because <reason>.
### Consequences
### Confirmation
<The test, lint rule or gate that proves the decision still holds.>
## Pros and Cons of the Options
## More Information
```

An accepted record is never edited; it is superseded. `check-adr-links.ts` fails on a link to a record that does not exist (STD-CMT-07).

### 9.4 Example of well-commented code

TypeScript, `packages/terrain/src/kernels/load.ts`:

```ts
/**
 * Kernel module loader: attaches one WebAssembly instance to the shared spike memory.
 *
 * @remarks
 * Owns: instantiation, the layout check, the worker slot claim, the private stack pointer.
 * Does not own: compiling the module (`compileKernels`); choosing a fallback (the caller).
 * Runs in: Web Worker, Node worker thread, utility process. No DOM and no Node imports.
 * Pattern: Flyweight (one compiled module per process, one instance per thread).
 *
 * INVARIANT: the memory has initial = maximum, so a view created here never detaches or shrinks.
 * THREAD: one call per thread. The returned instance must not be posted to another thread.
 *
 * @see ADR-0027 (Rust kernels over one shared memory)
 */

/**
 * Instantiates the kernel module on `memory` and claims a worker block.
 *
 * @remarks
 * Cost: one instantiation and a few header reads; no allocation after the views are made.
 *
 * @param module - Compiled once per process.
 * @param memory - Shared; its header was written by `createSpikeMemory`.
 * @returns The instance, or the reason it must not be used. A layout mismatch is a value, not a throw.
 */
export function instantiateKernels(
  module: WebAssembly.Module, memory: WebAssembly.Memory,
): Result<KernelInstance, KernelAttachError> {
  const instance = new WebAssembly.Instance(module, { env: { memory } });
  // SAFETY: the export list is compared with abi.json when the module is built (check-module.ts).
  const exports = instance.exports as unknown as KernelExports;
  const header = new Int32Array(memory.buffer, HEADER_OFFSET, HEADER_WORDS);

  // INVARIANT: layout and ABI are compared before any kernel call. A stale module would read
  // wrong offsets without an error. Test: load.test.ts "refuses a wrong layout hash".
  // SAFETY: the H_* indices are below HEADER_WORDS by construction (memory-plan.ts).
  if (header[H_LAYOUT_HASH]! >>> 0 !== exports.layout_hash()) {
    return err({ code: 'kernel.attach.layout-mismatch', field: 'layoutHash' });
  }

  // THREAD: attachCount is the only header word written after creation. Atomics.add returns
  // the previous value, so two threads can never claim the same block.
  const index = Atomics.add(header, H_ATTACH_COUNT, 1);
  if (index >= WORKER_CAPACITY) return err({ code: 'kernel.attach.no-slot' });

  // SAFETY: every instance starts with the same __stack_pointer. Without this line all workers
  // share one stack inside the shared memory and overwrite each other's locals (WASM-13).
  // Test: spike S-08 runs with and without it.
  const block = WORKER_BLOCKS_OFFSET + index * WORKER_BLOCK_BYTES;
  exports.__stack_pointer.value = block + STACK_BYTES;

  // PERF: counters are a view, not a copy, so reading them costs no call into the module.
  // Bench: kernel.attach.worker.
  const counters = new Uint32Array(memory.buffer, block + CTX_OFFSET + CTX_COUNTERS, 16);
  return ok({ workerIndex: index, ctx: block + CTX_OFFSET, exports, counters });
}
```

Rust, `crates/kernels-wasm/src/exports.rs`:

```rust
/// Compresses `n_blocks` 64-byte blocks at `data` into the SHA-256 state at `state`.
///
/// `state` and `data` are byte offsets into the shared memory; `state` must be 4-byte aligned.
/// Returns a status code (0 = ok, see `abi.json`) and adds `n_blocks` to counter 0.
///
/// # Safety
/// Offsets are untrusted. Both ranges are checked against the memory size before any read.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn sk_sha256_compress(ctx: u32, state: u32, data: u32, n_blocks: u32) -> u32 {
    // PERF: one call covers up to 1,023 blocks, so the boundary cost (about 4 ns, WASM-11) is paid
    // once per batch and not once per block. Bench: hash.sha256-64k.wasm.
    if n_blocks > MAX_BLOCKS_PER_CALL { return mem::fail(ctx, Status::CountAboveLimit); }
    // SAFETY: `mem::bytes` and `mem::state_mut` are the only functions that turn an offset into a
    // reference. Each returns None when the range leaves the memory or the alignment is wrong.
    // THREAD: the caller passes offsets inside its own scratch arena, so no other thread writes them.
    let Some(blocks) = (unsafe { mem::bytes(data, n_blocks * 64) }) else { return mem::fail(ctx, Status::Range) };
    let Some(st) = (unsafe { mem::state_mut(state) }) else { return mem::fail(ctx, Status::Range) };
    // DETERMINISM: integer-only. Additions use wrapping_add because SHA-256 is defined modulo 2^32.
    // Parity: sha256.parity.test.ts compares this export with compressTs on 1,000 seeded inputs.
    sk_core::sha256::compress(st, blocks);
    mem::add_counter(ctx, COUNTER_SHA_BLOCKS, n_blocks);
    Status::Ok as u32
}
```

### 9.5 Decision records written at M0

| Records | Content |
|---|---|
| ADR-0001 to ADR-0016 | One per design decision DR-1 to DR-16, same number, status `accepted`, each with its Confirmation line (STD-REPO-03). The texts come from `docs/decisions/sources/design-proposal-2026-12-09.md`, the exported design proposal the owner approved on 9 December 2026 (review D5). Where a later shared decision differs (for example DR-14, replaced by Rust kernels from day one), the record says so and points at the superseding record |
| ADR-0017 to ADR-0026 | One per amendment PA-1 to PA-10, in order, all `accepted` (owner, 9 December 2026), from `docs/decisions/sources/amendments-PA-1-to-PA-10.md`: the amendment id and title, "Accepted, 9 December 2026, owner", and a pointer to the build-plan section (shared decision 2.11) |
| ADR-0027 | Compute policy: the CPU is the target; Rust leaf kernels in one Wasm module with a raw interface over one shared memory; WebGPU optional and display-only; minimum graphics is hardware WebGL2. Supersedes the "TypeScript first" part of ADR-0014 |
| ADR-0028 | Catalogue database: `node:sqlite` behind `SqlDriver`, one worker thread in main, files stay the truth |
| ADR-0029 | Comment and documentation standard: two channels, the tag vocabulary, `AGENTS.md` with `CLAUDE.md` imports |
| ADR-0030 | Security shell: one origin `app://bundle`, the policy of section 4.6, fuses, two build flavours that differ by one fuse |
| ADR-0031 | Toolchain and conventions: TypeScript 7 to compile and 6 for lint (dated, to be superseded when typescript-eslint supports the new API), ICU messages, Zustand vanilla stores, React Compiler, React Aria Components for UI behaviour, SHA-256 behind the `Hasher` port, the release-age rule with the real pins of M0 (shared decisions 6.1) |

A spike whose fallback is taken gets its own record, numbered when it merges. M3's plan already uses ADR-0032, so M0 keeps to 0031 and below; later numbers are allocated in merge order.

### 9.6 Documentation files added

- `README.md`, `AGENTS.md` and `CLAUDE.md` at the root, in each of the six packages and in `crates/` (8 x 3 = 24 files).
- `docs/standards/comments.md`, `typescript.md`, `rust.md`, `review-checklist.md` (the ten points of STD-REPO-05, also used as the pull-request template).
- `docs/INDEX.md` (generated, STD-CMT-17), `docs/glossary.md` (terms used so far, with a Greek column left for the owner's glossary), `docs/formats/` (one page for each of sections 3.1 to 3.10), `docs/demos/M0-demo.md`, `docs/spikes/M0-spike-report.md`, `docs/performance/budgets-restated-M0.md`, `CHANGELOG.md`.
- API reports under `etc/` for `domain`, `terrain`, `sim` and the bridge (STD-CMT-18), if spike S-16 shows that API Extractor runs on the TypeScript 6 package; otherwise a generated list of exports stands in.
- Slices get a README only where the `index.ts` header cannot hold the contract; at M0 none needs one.

---

## 10. Test plan

Test names are sentences (STD-TEST-03). Unit, property, golden and parity tests get no retries; end-to-end tests get one in CI (STD-TEST-11). The build plan lists no property tests for M0; the four in section 10.1 are additions.

**Test allowance** (`test-strategy.md` section 7): up to 120 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The specs in 10.5 are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

**Test layout and fixtures.** Unit and property tests sit beside their code; end-to-end and spike suites under `packages/app/e2e/`; lint fixtures under `packages/tools/eslint-plugin-local/fixtures/`. `tests/budget.json` holds the ceilings and the total seconds per layer and per tier (`test-strategy.md` Rule 4; review D15). Fixtures follow shared decisions 6.4 (review A12): small fixtures, under 1 MB each, are committed from their source bytes, never from the project-folder copies, whose image and SVG files carry an added C2PA manifest; each is listed in `tests/fixtures.lock.json` (path, bytes, SHA-256, URL, licence, tier), and `pnpm tools fixtures:check` fails on an unlisted file or a wrong hash. Large fixtures are never committed; `pnpm fixtures:fetch` (M1) downloads them by URL and hash, and only the nightly, milestone and benchmark tiers use them, so pull-request CI stays offline. Every M0 fixture is code-built or a small committed file; none is fetched.

### 10.1 Unit, contract and property tests

| File | Cases and expected values |
|---|---|
| `range.test.ts` | Size 10: `bytes=0-0` gives 206, `0-0/10`, length 1; `bytes=5-` gives 5 to 9; `bytes=-3` gives 7 to 9; `bytes=0-99` gives 0 to 9; `bytes=10-` gives 416 with `*/10`; `bytes=0-1,4-5` gives 200. Property: for random valid `a <= b` and size, the length is `min(b, size - 1) - a + 1` |
| `handler.test.ts` | Rejected with no file access: `/../x`, `/%2e%2e/x`, `/a%5c..%5cb`, `/a%00.js`, `/CON`, `/x.js::$DATA`, `/~nope/x` (404), a symbolic link leaving `~probe` (403), `/x.exe` (404), `POST`. Every response, errors included, carries the four headers and the policy. `.wasm` is served as `application/wasm`. Property: for random segment strings the resolved path is inside the root or the request is rejected |
| `window-options.test.ts` | Each value of STD-SEC-01, plus `v8CacheOptions: 'bypassHeatCheck'` |
| `lockdown.test.ts` | `will-navigate`, window open, webview attach and every permission request are denied (STD-SEC-05) |
| `ipc-contract.test.ts` | Walks every channel: a bad payload returns `ipc.bad-request`; a wrong sender frame returns `ipc.bad-sender`; neither reaches the handler (STD-TEST-14) |
| Port suites | `Settings` against the SQL, IPC and in-memory adapters; `Hasher` against the three implementations; `SqlDriver` contract suite |
| `memory-plan.test.ts` | `0x110000 + 8 x 0x60000 = 0x410000`; no region overlaps; the magic bytes read "TKM0"; the stack top of block 0 is `0x150000`; the context block of block 7 is at `0x3F0000` and its scratch arena ends at `0x410000` |
| `load.test.ts` | A wrong layout hash, ABI version or magic is refused with the field named; the ninth attach returns `kernel.attach.no-slot`; eight attaches from eight threads receive eight distinct indices |
| `exact.test.ts`, guard | The 12 members pass; `Math.sin`, `Math.pow`, `Math.hypot`, `Math.random` throw `det.math.banned` under the guard |
| `diagnostics.test.ts` | Every event accepts only its declared keys (type test and run-time test); rotation at 2 MiB keeps five files; the export zip's entries equal the list in its `README.txt`; no record holds a path or a host name (IMP-20) |
| `gate.test.ts` | A 16 % regression fails and a 14 % one passes; a counter off by one fails; a budget id with no result fails; the bootstrap verdict is identical for the same seed |
| Lint fixtures | For each row of section 9.1: at least one file that must fail with the named message and one that must pass. Examples: `math-sin.ts`, `pow-operator.ts`, `math-alias.ts`, `date-now.ts`, `engine-imports-app.ts`, `sql-template.ts`, `worker-outside-client.ts`, `perf-without-bench.ts`, `bare-todo.ts`, `unknown-tag.ts`, `header-missing.ts` |
| Type tests | Brands do not mix; `SettingValue<K>` follows the key; `IpcReply` infers the response (STD-TEST-17) |
| Documentation checks | A link to a missing record fails; a package without `README.md`, `AGENTS.md` or `CLAUDE.md` fails; a stale `docs/INDEX.md` fails |

Coverage from M0 follows `test-strategy.md` change C3, which replaces the STD-TEST-09 floors: hot paths gate on mutation score (80 % target, fail under 70 %, STD-TEST-08) and on coverage of changed lines; package coverage is a report, with a safety floor of 80 % lines on `domain`, `terrain` and `sim`. Mutation testing uses Stryker with its Vitest runner, pinned at T25 under the release-age rule (10.1.1 was current on 10 December 2026). Spike S-21 proves that runner with Vitest 5 before anything depends on it; if it fails, the T30 redundancy report uses the fallback of S-21 and says so (review D13).

### 10.2 Language tests

The test locale holds three Greek messages. Expected: `probe.workers` with `count` 1 gives "1 νήμα εργασίας" and with 2 gives "2 νήματα εργασίας" (plural categories `one` and `other`, STD-I18N-04); a `select` message chooses its variant; with `ui.locale` set to `el` the document's `lang` is `el` and 1234.5 is shown as "1.234,5". A static check fails on any key used in code and missing from `en`, and on any key built at run time (STD-TEST-16).

### 10.3 Known answers, the golden test and parity

Test region content (section 3.8): word `i` of the first 2 MiB is `(i x 40,503 + 12,345) mod 65,536`, so the first four words are `0x3039`, `0xCE70`, `0x6CA7`, `0x0ADE`. The next 64 KiB, at absolute offset `0x610000`, hold bytes `(j x 167 + 13) mod 256`. The rest is zero.

| Case | Expected |
|---|---|
| `checksum_u16` of nothing; of `[1]`; of `[0, 1, 2, 3]` | `0x811C9DC5`; `0xA877E869`; `0x86877214` |
| `checksum_u16` of the first 4,096 test words; of all 1,048,576 | `0xF5095794`; `0xBAC08F51` |
| SHA-256 of the empty input | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| SHA-256 of "abc" | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| SHA-256 of the 56-character FIPS message "abcdbcdecdef…nopq" | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |
| SHA-256 of 55 letters "a" (padding edge) | `9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318` |
| SHA-256 of 56 letters "a" | `b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a` |
| SHA-256 of 64 letters "a" | `ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb` |
| SHA-256 of one million letters "a" | `cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0` |
| SHA-256 of the 65,536-byte pattern | `89ec97368e6d3fea139cf48bc9a1609aa22496526f0c54773c8bb9a402654b37`, with counter 0 equal to 1,025 |
| **Golden (build plan):** SHA-256 of bytes 0 to 255 repeated four times | `785b0751fc2c53dc14a4ce3d800e69ef9ce1009eb327ccf458afe09c242c26c9` |

The checksum and pattern values were computed for this plan with an independent script; the published SHA-256 vectors are the standard ones. The golden runs on Node 24, Node 26, an Electron renderer worker and the Electron utility process, on Windows and Linux, with the TypeScript and Wasm implementations in all four and Node `crypto` where it exists. This is the first row of the digest matrix (STD-TEST-07). A difference blocks the merge. The full matrix runs on pull requests that touch engine paths and on `main`; other pull requests run it on Node 24 and the Electron utility process only (`test-strategy.md` C6).

Parity (WASM-24): `sha256.parity.test.ts` runs 1,000 seeded inputs of 0 to 8,191 bytes through `compressTs` and `sk_sha256_compress` and compares digests and counters. A property test splits one input at random points and expects the same digest from every split. `cargo test` in `kernels-check` reads the same `sha256.json` and runs the split property natively with `proptest`.

### 10.4 Spikes, then platform canaries

`pnpm test:spikes` runs these against the end-to-end flavour on both systems and writes the spike report (section 3.10). Each has a pass criterion and a fallback; a fallback taken is recorded in a decision record.

After M0 the spikes are not kept as permanent tests (`test-strategy.md` C7). S-01, S-02, S-04, S-08, S-11, S-12, S-17 and S-18 become **platform canaries**: they run nightly, on `main` and the milestone pull request, and on any Electron, Node or Rust upgrade, and count against the 8 canaries of the test budget. The other thirteen (S-21 included) are answered once in the spike report, their answer is recorded in a decision record, and they are deleted.

**When the spikes run.** S-01 and S-03 run at T13 and S-02 at T16 (review part D, no-regret list), because they need only the scheme handler, a page and one or two workers. Until Playwright arrives at T18 they run through `pnpm spike <id>`, a small launcher that starts the development build with a spike page, waits for the page's result and writes the per-system record of section 3.10, on both systems in CI. T18 wraps the same pages in the Playwright spike suite without changing their criteria. Their answers, which shape M2, M7 and M13, so arrive in the second week instead of the fifth. S-21 runs in Node at T25, outside `pnpm test:spikes`.

| Id | Proves | Pass criterion | Fallback |
|---|---|---|---|
| S-01 | Isolation under `app://` (PA-2) | `crossOriginIsolated` is true in the window and in a worker; `SharedArrayBuffer` constructs in both | `app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer')` [U]. Cost: isolated-only APIs such as `measureUserAgentSpecificMemory` are lost. If that also fails, serve from a loopback HTTP server bound to 127.0.0.1 with the same headers (a larger security review) |
| S-02 | Shared memory between window, worker and a second worker | A `WebAssembly.Memory` posted to two workers; `Atomics.add` from both sums exactly; `Atomics.wait` works in a worker | Plain `SharedArrayBuffer` for data plus one copy into each instance's memory (kernel speed is lost; decide with the owner) |
| S-03 | Ranged reads through `app://` | 200 seeded ranges return 206 with correct bytes; p95 recorded. Also recorded, not gated: the same reads through `protocol.registerSource()`, experimental in Electron 45, which serves a scheme from disk without a JavaScript handler | One file per tile (build plan), or a `MessagePort` stream from main |
| S-04 | `worker_threads` inside a utility process | 3 threads attach to one shared Wasm memory, pass the self-test and exit cleanly | One utility process per batch worker, each with its own terrain copy (memory cost; restate the batch plan) |
| S-05 | Buffer ceiling and behaviour at the limit | Largest single, largest total and largest Wasm memory recorded; the limit is an exception. On Windows, the commit question of WASM-14 is answered | A crash at the limit: the app never allocates above 75 % of the recorded size. Commit charged on reserve: size the arena at the probe's cap (already the plan) |
| S-06 | Touch injection, and the input contract (shared decisions 6.3) | `Input.dispatchTouchEvent` through a DevTools protocol session pans the map by the dragged distance within 2 pixels; a two-finger pinch changes zoom; a React Aria `Button` fires `onPress` once on a tap; a long press of 800 ms on a test element with `MenuTrigger trigger="contextMenu"` opens its menu, and Chromium shows neither its own context menu nor a text selection (review U11) | (a) `webContents.debugger.sendCommand` from the test's main-process handle; (b) synthetic `TouchEvent` and `PointerEvent` objects dispatched in the page, which test our handlers but not Chromium's gesture pipeline |
| S-07 | The shared-memory module builds on stable Rust 1.100.1 | `+atomics` build succeeds on both systems; imports are exactly `env.memory`, shared; a memory with a smaller maximum than the declared one is accepted | Target `wasm32-wasip1-threads` (WASM-05 option B). Never nightly |
| S-08 | Private stacks (WASM-13) | 3 workers x 10,000 rounds of `tk_stack_probe` at depth 24: zero mismatches, canaries intact. Control run with the stack pointer left unset: mismatches above zero, which proves the test can see the fault | None is acceptable: without this the design does not hold. Escalate; interim is one Wasm worker at a time |
| S-09 | Wasm loading in the renderer | `compileStreaming` through `app://` succeeds under the policy; the module posted to a Web Worker instantiates there | `WebAssembly.compile` on fetched bytes; compile once per worker (milliseconds, WASM-51) |
| S-10 | Positional file read into the shared memory on Node 24 | `FileHandle.read` into a view of the Wasm memory returns the right bytes in the utility process | Read into a private buffer and copy (one extra copy of compressed bytes) |
| S-11 | MapLibre 6, React, React Aria and Zod under the strict policy | Empty map renders with `worker-src 'self'` and `style-src 'self'`; Zod parses in `jitless` mode; a React Aria `Dialog` in a `Modal` and a `Popover` open, trap and restore focus, and close by `Esc`, in the React Compiler build; the `<style>` element that `usePress` injects is either not created or not needed; zero `csp.violation` records in the whole run (review U1, D6) | Add the narrowest source proven necessary (for example `blob:` in `worker-src`), recorded in ADR-0030's successor. Never `'unsafe-eval'`, never `'unsafe-inline'` and never inline script. For the `usePress` style element, in order: (a) put its rule in our own stylesheet and add the SHA-256 hash of the element's exact text to `style-src` (CSP hash source), with a test that recomputes the hash from the pinned library version; (b) a recorded pnpm patch that removes the injection, with the rule in our stylesheet |
| S-12 | `node:sqlite` (DB-13) | The six points of DB-13 in main, the database thread, the utility process and a thread inside it, in the packaged app with fuses set; versions recorded | better-sqlite3 13.x behind the same port (DB-11) |
| S-13 | Code cache for `app://` | First, second and third cold start recorded; the third is not slower than the first | None needed. If no gain is seen, record it and keep the flags |
| S-14 | WebGPU probe | A valid `GpuProbe` on both systems; a software adapter is reported as `unavailable` with reason `software-adapter` | The record is `unavailable`; nothing depends on it before M5 |
| S-15 | The map in CI without a GPU | With `--enable-unsafe-swiftshader`, added by the CI launcher only, the canvas renders and graphics class is `software`; without it the blocking message appears | A self-hosted runner with a GPU, or Mesa llvmpipe on the Linux runner |
| S-16 | The compiler set-up | TypeScript 7 builds all projects; lint runs on TypeScript 6; the schema sub-project compiles with `isolatedDeclarations` off and its dependants with it on; React Compiler runs inside electron-vite 6 and the build time is recorded; API Extractor runs on the TypeScript 6 package | Per item: TypeScript 6 for everything until the tools catch up; schemas with explicit type annotations; `@vitejs/plugin-react` without the compiler (and manual memoisation allowed by rule); a generated export list instead of API reports |
| S-17 | Packaging | `electronFuses` in electron-builder 26.18.0 sets every fuse, confirmed by read-back; `kernels.wasm` is read from the ASAR archive with no temporary extraction | `@electron/fuses` 2.1.3 in an `afterPack` hook; Electron Forge 8.0.1 if electron-builder blocks (build plan) |
| S-18 | Offline observation and offline build | The Chromium network log shows no DNS query and no socket outside loopback during a 60 s session; the Linux run inside an empty network namespace reaches `READY`; `pnpm install --offline` and `cargo build --offline` succeed with the network off; `cargo deny` runs against a vendored advisory database | Windows firewall rule with drop logging (`windows-audit.ps1`) if the network log is unavailable in a release build; advisories checked in a separate, networked, non-blocking job |
| S-19 | ICU messages | The ICU plugin accepts i18next 27.2.11; the three Greek expectations of section 10.2 hold | `intl-messageformat` behind the same `shared/i18n` wrapper; message files are unchanged |
| S-20 | Mechanical module checks (WASM-22) | The check rejects a deliberately wrong module of each kind: an extra import, a missing export, a relaxed-SIMD instruction | Our own section parser in `check-module.ts` (imports, exports, a scan for the relaxed-SIMD opcode range) if no pinned validator can restrict features |
| S-21 | Stryker's Vitest runner with Vitest 5 (R1 section 11: not verified) | The pinned Stryker and its Vitest runner run on `domain` with Vitest 5 and per-test coverage; a planted surviving mutant is reported as `Survived`; the report lists, per mutant, the tests that cover it; a run on `domain` finishes within 10 minutes on the CI Linux runner | Per-test coverage with Vitest: each test of a hot path runs alone with V8 coverage, and the redundancy report flags a test that covers no line of the code it names and two tests with identical covered lines. Weaker than mutants (it cannot show that a test can fail), and the report says so. The mutation-score gate of `test-strategy.md` C3 is not dropped: a failed S-21 goes to the owner at stop A with the options found (another Stryker version that works, or a runner change) |

### 10.5 End-to-end, by mouse and by touch

Playwright 1.65.2 launches the end-to-end flavour by `executablePath`. Two projects, `mouse` and `touch` (STD-TEST-10). On `main` and the milestone pull request every spec runs in both projects on Windows and Linux; on other pull requests every spec runs by mouse on Linux, specs tagged `touch` (they use a gesture, such as `pan.spec`) run by touch, and Windows runs three smoke journeys (`test-strategy.md` section 5, C5). Locators are by role, label or test id.

M0 has three journeys (owner decision, 10 December 2026: the five earlier specs merged, every assertion kept). Each journey is one Playwright spec file; later tasks add steps to it rather than new files.

| Journey | Asserts |
|---|---|
| `startup.journey` | Launch 1, Linux CI without the SwiftShader switch: the blocking graphics message. Launch 2, with the switch: the warning banner; the window opens with a map canvas of non-zero size; `crossOriginIsolated` is true in the window and in a worker; `csp.violation` and `net.blocked` counts are zero; `READY <ms>` is printed; axe-core finds no violation; the overlay toggles by key and by the switch. Launch 3: the overlay setting survived the restart |
| `map-input.journey` | Mouse: a 200-pixel drag to the right lowers the centre longitude; arrow keys pan. Touch: a touch drag does the same (the build plan's test); a pinch changes zoom |
| `diagnostics.journey` | The dialog opens by `Ctrl+Alt+D` and by a tap on the version label; the probe runs in quick mode (buffers capped at 512 MiB on CI, kernel probe loops 2 s each, no sustained run) and its profile passes the schema; the export writes a zip with the listed entries; axe-core passes |

### 10.6 Offline zero-request test

Run in every pull request against the release flavour (build plan rule). Three layers, because a filter inside the app cannot see all Chromium traffic (R1 finding 11):

1. **Inside.** `webRequest.onBeforeRequest` cancels every URL that is not `app:`, `blob:` or `data:` and logs `net.blocked`. The test asserts zero such records.
2. **Outside, both systems.** The app runs for 60 s with Chromium's network log switched on (`--log-net-log`), through start, probe and both dialogs. `netlog-scan.ts` fails on any DNS query, any socket to a non-loopback address and any request whose scheme is not `app`, `blob`, `data` or `devtools`.
3. **Outside, per system.** Linux: `linux-netns.sh` starts the app in a network namespace with no interface; it must reach `READY`. Windows: `windows-audit.ps1` adds an outbound block rule for the executable with drop logging and asserts an empty log.

Static checks complete it: no updater package in the lockfile, `publish: null`, no call to `crashReporter.start`, `spellcheck: false`.

### 10.7 Database tests

The six points of DB-13 (spike S-12, kept). `0001_foundation` applies; `foreign_key_check` and `quick_check` are clean; running the runner twice changes nothing; a step that throws leaves `user_version` at 0 (DB-42). The file hash equals `checksums.json`. The fingerprint is equal in Electron, Node 24 and Node 26. One test walks every declared query against a fresh in-memory database and compares `columns()` with the row schema (DB-44). Recovery: a file of random bytes, and a valid SQLite file with a foreign `application_id`, are each renamed to `catalogue.broken-<n>.db` and replaced; settings written before a rebuild of a readable file are present after it. A frozen `catalogue.v1.db` fixture is committed now for the "migrated equals fresh" test that M1 starts.

### 10.8 Benchmarks and release checks

Every budget of section 5.1 has a case in the registry. The baseline `baselines/M0.<machine>.json` is committed from the reference machine at exit. `release:check-fuses` asserts each fuse of section 11.2 on the release artefact and exactly one difference on the end-to-end artefact. `release:smoke` starts the release artefact without Playwright and waits for `READY`.

---

## 11. Security and offline

### 11.1 What M0 adds to the attack surface, and the check on each

| Surface | Control | Check |
|---|---|---|
| The window | STD-SEC-01 options; navigation, new windows, webviews and permissions denied (STD-SEC-05) | `window-options.test.ts`, `lockdown.test.ts` |
| `app://` handler | Sections 4.5 and 4.6; one origin; root registry | `handler.test.ts`, `range.test.ts`, S-03 |
| IPC | One registration helper: sender check, Zod parse, named operations, no paths from the renderer (STD-SEC-06) | `ipc-contract.test.ts` |
| Preload | One frozen object, one function per channel; no generic `invoke` (STD-SEC-07) | The bridge API report; a single-door lint rule |
| Content | The policy of section 4.6; `eval` and inline script impossible | S-11; zero `csp.violation` in every end-to-end run |
| Utility process | Forked after `ready`, only from code inside the archive, `MessagePort` only (STD-SEC-08); `runAsNode` fuse off | Fuse read-back; S-04 |
| Database file | Owner-only permissions on Linux; defensive mode, limits, `trusted_schema` off, schema fingerprint (DB-52, DB-53); constant SQL (DB-51) | Section 10.7; SQL lint fixtures |
| Diagnostics | Closed event set, no content, local only, explicit export (STD-LOG-02) | `diagnostics.test.ts` |
| Wasm module | No imports but the memory; feature set checked; hash in the build manifest; inside the archive | `check-module.ts`, S-20 |
| Installer | No updater, no publish target, unsigned at M0 | Section 10.6 static checks; open question 4 |

Files from other machines are not opened at M0, so STD-SEC-09 starts to bite at M1.

**Electron 45 facts that bind M0** (Electron 45.0 release notes, read by the foundation review on 10 December 2026). Sandboxed preloads no longer have `Buffer`, `events` or `timers`: the preload uses only `contextBridge` and `ipcRenderer`, passes bytes as `Uint8Array`, and the preload unit test fails if it imports any of the three. Files inside the ASAR archive open only through `fs`: the kernel module is read with `fs` in main and the utility process, and S-17 confirms the read with no temporary extraction.

### 11.2 Fuses and build flavours

Release flavour: `runAsNode` off; `enableNodeOptionsEnvironmentVariable` off; `enableNodeCliInspectArguments` off; `enableEmbeddedAsarIntegrityValidation` on; `onlyLoadAppFromAsar` on; `grantFileProtocolExtraPrivileges` off; `enableCookieEncryption` on; `loadBrowserProcessSpecificV8Snapshot` off; `wasmTrapHandlers` on (STD-SEC-10). The end-to-end flavour turns `enableNodeCliInspectArguments` on and changes nothing else. `devTools` is false in both. ASAR integrity is not checked on Linux; the release notes say so (R1 finding 2). The thin installer is NSIS for Windows x64 and AppImage for Linux x64 from electron-builder 26.18.0; final formats are an M14 decision (open question 8).

### 11.3 pnpm hardening

`pnpm-workspace.yaml` carries the settings of STD-DEP-01 exactly: `minimumReleaseAge: 10080`, `blockExoticSubdeps: true`, `strictDepBuilds: true`, `allowBuilds: { electron: true }`, `trustPolicy: no-downgrade`, `savePrefix: ''`. Also: `packageManager: pnpm@12.28.0` in `package.json`; one catalog so each dependency has one version; `--frozen-lockfile` in CI; internal packages are `workspace:*` with an `exports` map that lists every entry point. Each new dependency has an admission note in its pull request (STD-DEP-03).

**Release-age rule** (shared decisions 6.1; review D10). Each dependency is pinned to its newest version that is at least 7 days old on the day of the task that adds it; `minimumReleaseAge` enforces the same rule at install. No exclusions. Several versions in the verified table were younger than 7 days on 10 December 2026 (for example Electron 45.7.0, Vite 8.4.2, typescript-eslint 8.75.0, MapLibre 6.21.0, i18next 27.2.11), so the real pin may be one patch or minor release older than the table; the task's evidence and ADR-0031 record every real pin and the date it was chosen. `domain`, `terrain` and `sim` have no run-time dependency except Zod in `domain`.

### 11.4 Cargo supply chain

`rust-toolchain.toml` pins 1.100.1 with the `wasm32-unknown-unknown` target, `clippy` and `rustfmt`. `Cargo.lock` is committed. `vendor/cargo/` holds the output of `cargo vendor`, and `.cargo/config.toml` replaces the registry source with it, so every build runs with `--locked --offline`. `deny.toml` (cargo-deny 0.22.3): the licence allow-list of STD-DEP-04; banned crates `libm`, every allocator crate and `wasm-bindgen`; sources limited to the vendored folder; advisories from a vendored database (S-18). Shipped kernel crates have zero dependencies, which a test asserts from `cargo metadata`.

### 11.5 Licence report and offline build

`pnpm tools licences` merges the pnpm licence list with cargo-about 0.9.3 output, fails on any licence outside the allow-list, and writes `THIRD-PARTY-NOTICES.txt`, which the installer ships (STD-DEP-04). The lists are those of shared decision 2.10: shipped code uses the STD-DEP-04 list plus `Zlib`; development-only tools may also use the licences named in `tools/licences/dev-allow.json` and never reach the installer; fonts use OFL-1.1 with their notices shipped.

Admission notes added by the review: `react-aria-components` and its `@react-aria/*`, `@react-stately/*` and `@internationalized/*` packages are Apache-2.0, inside the shipped list (to be confirmed from the lockfile at T16, with every transitive licence in the report). Inter and JetBrains Mono are OFL-1.1, shipped with their notices from T19. Stryker and its Vitest runner are development-only (T25). The software bill of materials (STD-DEP-05) is M14 work. One CI job proves the offline build (STD-DEP-02): it restores the archived pnpm store and the mirrored Electron and electron-builder binaries, then runs `pnpm install --offline --frozen-lockfile`, `pnpm kernels:build` and `pnpm package` with the network off (on Linux, inside an empty network namespace). CI actions are pinned by commit hash and tokens are read-only (STD-REPO-04).

### 11.6 Continuous integration (review D2, D3)

GitHub Actions on GitHub-hosted runners in the public repository (shared decision 2.10). Workflows live in `.github/workflows/`; `ci/` holds `setup.sh`, the pinned tool versions, the container digest and checksums. T02 writes the workflows and the static jobs; each later task adds its own job to the graph below in the same commit as the code it checks.

**Runners** (shared decision 2.10). Linux jobs run on `ubuntu-24.04` inside an `ubuntu:22.04` container pinned by digest (`ci/images.json`), so the Linux floor of decision 2.9 is kept after the `ubuntu-22.04` runner image is removed on 17 April 2027. Windows jobs run on `windows-2022`. Never a `-latest` label. A digest or image change is its own pull request that says why. The container starts bare: `ci/setup.sh` installs the pinned Node versions, pnpm (from `packageManager`), rustup with `rust-toolchain.toml`, and the system libraries Electron and Xvfb need from `ci/apt-packages.txt`. The runner size (CPU count and memory) is read at T02 and recorded in the T02 evidence; the arithmetic below assumes at least 2 cores per job [U].

**`ci/setup.sh`** (T01; review D16). One script for CI and for agent environments, run under bash on both systems (Git Bash on Windows). It installs or checks each pinned tool, prints the versions, exits non-zero on a mismatch, and installs the local commit hook that runs commitlint. Running it twice changes nothing.

**Triggers and tiers.**

| Event | Tier | Runs |
|---|---|---|
| Push to any branch except `main` (`milestone/**`, `claude/**` and others) | Pull-request tier, the 10-minute tier (`test-strategy.md` section 5) | Every task push, and every agent or documentation branch, so each pull request from this repository has the required checks. A `concurrency` group per branch cancels a superseded run. These runs report the required checks on the pull request's head commit |
| `pull_request` to `main` | Pull-request tier, only for pull requests from forks, after the owner approves the run | Same jobs, read-only token, no secrets. A branch of this repository is not tested twice |
| Label `ci:full` on the pull request (added by the `milestone-close` skill), or `workflow_dispatch` with `tier: full` | Full tier, 25 minutes | At every review stop and before a milestone pull request merges: everything on the pull-request tier plus the full digest matrix, every journey by mouse and by touch on both systems, the platform canaries, installers |
| Push to `main` | Full tier, plus `ci-ratio` against the first parent and the offline build job | After every merge |
| `workflow_dispatch` with `tier: probe` on the milestone branch | Probe | The quick-mode probe on the Linux runner; T22 to T29 run it at least three times so the derating factor has its cloud-VM value before stop A (GitHub runs schedules only on the default branch, so no nightly exists before M0 merges) |
| Schedule, nightly (02:00 UTC), on `main` only | Nightly | Fresh property seeds at 10,000 runs, Stryker incremental, full journeys on Windows, platform canaries, `ci-ratio` against the previous nightly, the offline build job, the quick-mode probe on the Linux runner (section 4.9), large fixtures through `pnpm fixtures:fetch` from M1 |
| Schedule, weekly (Sunday 03:00 UTC) | Weekly | Full Stryker on the hot paths, the redundancy report, the 20 slowest tests, the networked `cargo deny` advisories job (S-18) |

The engine path filter of `test-strategy.md` section 5 adds the full digest matrix to a pull-request-tier run when engine paths, schemas, toolchain files or the lockfile change.

**Job graph.** Each system builds once and fans out by artefact. Jobs that need no build start at once.

```
Linux (container)                          Windows (windows-2022)
  static ─────────────┐                      static-and-unit
  unit-linux          │                      build-windows ── smoke-windows (3 journeys, goldens)
  build-linux ──┬── e2e-linux [shard 1..n]
                ├── release-linux (fuse check, smoke, offline test, goldens on the utility process)
                └── (full tier) installers, digest matrix, touch on every journey
  gates (counter gates, test-budget, bench table) ◄── all of the above
```

`static` runs format, `tsc --build`, ESLint, Steiger, `cargo fmt`, Clippy, `cargo deny`, documentation checks, `tools tokens --check`, `workflow-lint`, `fixtures:check` and the tasks-file `--check` of the delivery generator. `unit-linux` runs `pnpm kernels:build` (cached) and Vitest. `build-linux` runs `pnpm kernels:build`, the electron-vite build and electron-builder `--dir` for both flavours, and uploads one artefact. E2E shards download it; they never rebuild. M0 has one shard; `test-strategy.md` section 5 plans four from M6.

**Unpacked or installer.** The pull-request tier builds unpacked folders only (release and end-to-end flavours). Installers (NSIS, AppImage) are built on the full tier, on `main` and nightly, and attached to the run; the milestone pull request links them.

**Caches** (`actions/cache`, pinned by hash). The pnpm store, keyed on the system and the hash of `pnpm-lock.yaml`; the rustup toolchain, keyed on `rust-toolchain.toml`; the cargo `target/` folder, keyed on the toolchain, `Cargo.lock` and the hash of `crates/**`, with a restore key on the toolchain alone; the Electron and electron-builder binaries, keyed on their versions; the `.deb` files of `ci/apt-packages.txt`. Caches are saved only on pushes to `main` and `milestone/**`. The offline build job restores no cache: it uses the archived store and mirrored binaries, checked by hash (section 11.5).

**Public-repository rules** (shared decision 2.10; review P1). Every workflow starts with `permissions: read-all`, and a job widens only what it needs (posting the gate table needs `pull-requests: write`, and only on events from this repository). No workflow triggered by `pull_request` reads a secret; at M0 no workflow needs any secret. No workflow uses `pull_request_target` with a checkout of fork code. Every action is pinned by full commit hash, with its version in a comment. `actions/checkout` runs with `persist-credentials: false`. Outside contributors' runs wait for the owner's approval (a repository setting, the owner's action). `pnpm tools workflow-lint` checks the first five rules, the runner labels and the container digest on every pull request, with a failing fixture for each (STD-TEST-15).

**Timing.** Arithmetic for the 10-minute tier at M0 [E]: on Linux, container start, cache restore and `pnpm install --offline --frozen-lockfile` about 90 s; kernel build from cache 30 s; electron-vite build 40 s; two unpacked flavours 40 s; artefact upload 15 s; so the fan-out starts at about 215 s. The e2e shard adds 60 s for download and set-up and about 80 s for the three journeys with the touch-tagged runs, ending at about 355 s. On Windows, set-up 120 s, build 180 s, three smoke journeys and goldens 120 s, about 420 s. Both fit within 600 s with margin; as one serial Windows job the same work would be 9 to 13 minutes (review D3). `pnpm tools ci-times --runs 10` reads the last runs of the pull-request tier through `gh run list` and prints p50 and p95 per job and per tier; exit item 12 uses it. `pnpm check` time is also recorded per step (R-15). The arithmetic at the M14 ceilings is in `test-strategy.md` section 5.

---

## 12. Work breakdown

One branch `milestone/m0`, one pull request, built as the commit series below. A task is done when `pnpm check` is green locally and the CI run for its pushed commit is green on both systems; the evidence records the CI run link (shared decisions 6.1; review D16). "Needs" lists the tasks that must be merged first. T31 (design tokens, added by the foundation review) takes the next free number so that no existing task number changes; it sits in the table where it runs, beside T13 to T15. Tools outside the verified versions table are pinned, with an admission note, in the task that first uses them.

| Task | Content | Needs |
|---|---|---|
| T01 | Workspace: `pnpm-workspace.yaml` with hardening and catalog, six package skeletons under the `@miltiadis` scope with `exports` maps, `tsconfig.base.json`, solution file and project references, `.editorconfig`, `.gitattributes`, the `pnpm check` and `pnpm check:changed` skeletons (section 7.9), `ci/setup.sh`; every dependency pinned under the release-age rule with the real pins in the evidence (section 11.3); the root `AGENTS.md` extended per section 9.3 | |
| T02 | Formatter and commitlint pinned; CI per section 11.6: workflows for the pull-request tier, full tier, `main`, nightly and weekly; Linux jobs in the `ubuntu:22.04` container pinned by digest on `ubuntu-24.04`, Windows jobs on `windows-2022`; the static jobs, caches, `concurrency` groups, the public-repository rules and `pnpm tools workflow-lint`, `ci-times` (shared decision 2.10) | T01 |
| T03 | ESLint flat config on TypeScript 6 beside the TypeScript 7 build; typescript-eslint presets; spike S-16 (compiler part) | T01 |
| T04 | `eslint-plugin-local`: package boundaries, the determinism block, single-door, SQL and security rules, and the guard-tag rule (exactly one guard tag per test; strict Vitest tags; `test-strategy.md` C1), each with fixtures | T03 |
| T05 | Comment standard: `comment-tags`, `module-header`, TSDoc and JSDoc rules; `docs/standards/`; every `README.md`, `AGENTS.md`, `CLAUDE.md`; documentation checks and `docs/INDEX.md` | T04 |
| T06 | Decision records ADR-0001 to ADR-0031: 0001 to 0016 from `docs/decisions/sources/design-proposal-2026-12-09.md`, 0017 to 0026 from `docs/decisions/sources/amendments-PA-1-to-PA-10.md`, all accepted (section 9.5) | T05 |
| T07 | `domain` core: brands, `Result`, errors, bytes, `det-math/exact.ts`, the throwing guard, the testing sub-path, type tests | T04 |
| T08 | `domain` hash: the `Hasher` port, the TypeScript SHA-256, `sha256.json`, known-answer tests | T07 |
| T09 | `domain` schemas sub-project: every schema of section 3; `docs/formats/`; S-16 (`isolatedDeclarations` part) | T07 |
| T10 | Rust: `rust-toolchain.toml`, cargo workspace, four crates, Clippy and rustfmt configuration, `deny.toml`, `cargo vendor` with `proptest` pinned here, cargo-deny and cargo-about, native tests | T02 |
| T11 | Kernel build: target flags, `pnpm kernels:build`, `check-module.ts`, `gen-abi.ts`; spikes S-07 and S-20 | T10 |
| T12 | `terrain/kernels` (memory plan, loader, self-test) and the Wasm hasher in `sim`; parity tests; S-08 on Node worker threads | T08, T11 |
| T13 | Electron shell: electron-vite project, main composition root, window options, the scheme and its handler, lock-down, unit tests; the `pnpm spike` launcher; spikes S-01 and S-03 | T04 |
| T14 | IPC: `define-channel`, `register`, sender check, preload, `shared/api`, contract test | T13, T09 |
| T15 | Storage: driver, `node:sqlite` adapter, database thread and client, opening sequence, migration runner, fingerprint, `0001_foundation`, typed queries, settings repository, `application_id` 0x4D4C5444 ("MLTD"); spike S-12 | T14 |
| T31 | Design tokens: `docs/design/tokens/tokens.json` (Design Tokens Community Group format; primitive and semantic layers; dark theme filled, day and night slots empty) converted from `tokens.py`'s current values; `pnpm tools tokens` writing `app/styles/tokens.css` and `shared/ui/tokens.ts`; `--check` in `pnpm check` and CI; `docs/design/design-system/tokens.py` loads the JSON and the design build output is unchanged (section 8) | T02 |
| T16 | Renderer shell: React 19.3.1 with the compiler (S-16, React part), Steiger, `app/map-host`, `pages/plan`, `widgets/map-canvas`, `shared/map-adapter` with an empty style, graphics check; `react-aria-components` pinned under the release-age rule and the seven base components of section 8 built on it, `ProgressBar` added to the design-system list; spikes S-02 and S-11 | T14, T31 |
| T17 | Packaging: electron-builder configuration (`appId` `gr.miltiadis.app`, `productName` `Miltiadis`, so the user-data folder is `Miltiadis`; unsigned), fuses, the two flavours, build manifest, `check-fuses`, `smoke`; spike S-17 | T16 |
| T18 | Playwright: configuration with the `mouse` and `touch` projects, launch fixture, touch helper; spikes S-06 (with long press) and S-15; S-01 to S-03 moved into the spike suite; `startup.journey` (shell and graphics steps), `map-input.journey` | T17 |
| T19 | Languages: i18next with the ICU plugin pinned after S-19, typed keys, missing-key check, literal-string lint, the Greek test locale; Inter (variable) and JetBrains Mono bundled as WOFF2 with pinned versions, hashes and OFL notices, the monospace fallback stack, and the glyph-coverage test over the locale files (section 8); the number-format rule of shared decisions 2.10 (no group separator on ranges, grids, mils, bearings and scales; decimal mark by language) in the formatters, with one test | T16 |
| T20 | Diagnostics: closed event union, rotating writer, top-level error handlers in every runtime (STD-ERR-02), export bundle | T15 |
| T21 | Workers and platform spikes: `shared/worker-client`, probe worker, utility entry, probe file; spikes S-04, S-05, S-08 (Web Workers), S-09, S-10 | T12, T18 |
| T22 | Hardware probe orchestration, the diagnostics-panel widget, `probe:report`; the four kernel probe loops in `@miltiadis/sim/probe-loops`, the 5-minute, 3-worker sustained run on mains power and the derating factor in the report (section 4.9); `diagnostics.journey` | T20, T21 |
| T23 | `shared/perf` (counter block, frame ring, `span`), the overlay widget, overlay steps in `startup.journey` | T16 |
| T24 | GPU probe worker; spike S-14 | T21 |
| T25 | Benchmark harness: registry, calibration, statistics, `budgets.json`, gate with the two gate modes (section 4.8), the cases of section 5.1; `docs/runbooks/reference-machine.md`; beside it `tests/budget.json` with counts and total seconds per layer and per tier, the `pnpm tools test-budget` gate (`test-strategy.md` C2) and `fixtures:check` (shared decisions 6.4); Stryker pinned under the release-age rule and spike S-21 | T12, T23 |
| T26 | Offline test in three layers, static checks, the offline build job; spike S-18 | T17 |
| T27 | Licence report over pnpm and cargo; notices file in the installer | T10, T17 |
| T28 | Code-cache measurement (S-13) and cold-start tuning against the budget | T25 |
| T29 | Spike report on both systems; a decision record for every fallback taken; the full probe on the reference machine by the runbook, with the derating factor; `pnpm bench --ref` and `bench:gate --ref`; restated budgets; baseline committed | T21 to T28 |
| **Stop A** | **Owner review: the probe report and derating factor, the restated budgets, the spike report and every fallback taken, the Windows gating rule and the reference-machine route (open question 9)** | T29 |
| T30 | Demo script, `CHANGELOG.md`, exit checklist, owner review; the eight platform canaries kept and the other thirteen spikes deleted once their answers are in decision records (`test-strategy.md` C7); redundancy report, 20 slowest tests and net test count per layer as evidence (C11) | T29, StopA |

**Critical path:** T01, T03, T04, T13, T14, T16, T17, T18, T21, T29, Stop A. The Rust tasks (T10 to T12), the storage task (T15) and the token task (T31) run beside it. **Review stops:** the build plan sets one, at the end of the milestone. This plan adds stop A after T29, an owner stop, because the reference-machine numbers and the gate rules need the owner (review D7), and an internal checkpoint after T21: if S-01, S-07, S-08 or S-12 has taken a fallback, the owner is told at once and before T22 starts, because those four change later milestones. S-01 now answers at T13, so its part of that checkpoint comes earlier.

**Effort** [E]: 26 to 34 working days for one engineer. Of that, the Rust tasks are 4 to 6 days (WASM-42) and the storage task 2 to 3. This is why the size moved from M to L. The foundation review added about 3 to 4 days: the CI design in T02 (1 to 1.5), the token task T31 (1), fonts and the glyph test (0.5), the probe loops and sustained run (0.5, review N1), the Stryker spike and the runbook (0.5).

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

Every [U] item has a spike in section 10.4; this table lists the risks that could change the design or the schedule.

| # | Risk | Likelihood | Impact | Fallback or response |
|---|---|---|---|---|
| R-01 | Isolation does not hold under a custom scheme in Electron 45 | Medium | High | S-01: the feature switch, then a loopback server. Shared memory is required by M2, M7 and M13 |
| R-02 | Stable Rust stops accepting `+atomics` for a shared memory import | Low | High | S-07: the `wasm32-wasip1-threads` target. The toolchain is pinned, so this can only happen at a deliberate upgrade |
| R-03 | Private stacks cannot be set per instance | Low | Very high | S-08 has no acceptable fallback; escalate. The research probe passed on Rust 1.97 and Node 22 |
| R-04 | `node:sqlite` is missing or broken in the packaged app on Windows | Low to medium | Medium | S-12: better-sqlite3 13.x behind the port, about a day (DB-11) |
| R-05 | Playwright cannot inject touch into Electron | Medium | Medium | S-06: two fallbacks. The second weakens the touch claim, and the plan says so in the spike report |
| R-06 | CI runners cannot draw WebGL2 | Medium | Medium | S-15: the SwiftShader switch in the CI launcher; else a self-hosted runner. Frame-time gates never run on CI in any case |
| R-07 | MapLibre 6 needs a wider policy | Medium | Low | S-11: the narrowest addition, recorded |
| R-08 | The two-compiler set-up breaks a tool (API Extractor, lint plugins, CSS Module typing) | Medium | Low | S-16: per-item fallbacks; drop the second compiler when typescript-eslint supports the new API |
| R-09 | `electronFuses` is not in electron-builder 26.18.0 | Medium | Low | S-17: `@electron/fuses` in a hook |
| R-10 | The outside network observation is not available in a release build | Medium | Medium | S-18: firewall drop log on Windows; the namespace test on Linux always works |
| R-11 | Cold start misses 3 s on the target | Low | Medium | Code cache, chunk split, lazy workers are already in. Next: defer the database open further; a V8 snapshot stays in reserve (PERF-BLD-03) |
| R-12 | The target machine is weaker than the estimates (buffer ceiling, worker knee) | Medium | High | This is what the probe is for: budgets are restated and the owner signs them before M2 |
| R-13 | The GreekArmy standards differ from this set-up | Unknown | Medium | The build tool and lint set-up are easiest to change now; ADR-0031 is written to be superseded |
| R-14 | The linker's `--max-memory` fixes the memory size at build time, while M2 sizes the arena from the hardware profile | Low | Medium | Import matching should accept a memory whose maximum is at or below the declared one, so M2 can declare 4 GiB and pass less. S-07 tests exactly this. If it fails, build two or three fixed sizes of the module |
| R-15 | Guard rails slow daily work (lint time, two compilers, Rust build) | Medium | Low | `pnpm check` time is recorded per step in CI from T02; a step above 60 s gets a cache or is moved to a second stage |
| R-16 | React Aria's injected `<style>` element breaks the strict policy, or the library pushes the entry chunk over 450,000 bytes | Medium | Low | S-11's two ordered fallbacks; the dialog chunk stays lazy (section 5.1). Never `'unsafe-inline'`; the budget is not raised |
| R-17 | The 10-minute tier does not hold as the suite grows | Medium | Medium | Build once and fan out (section 11.6); more e2e shards; the total-seconds ceilings of `tests/budget.json` fail first, so the cause is named (`test-strategy.md` section 5) |
| R-18 | Stryker's Vitest runner does not work with Vitest 5 | Medium | Low | S-21: per-test coverage for the redundancy report; the mutation gate question goes to the owner at stop A |
| R-19 | The reference laptop throttles under sustained load more than the estimates allow | Medium | High | This is what the sustained run measures. The derating factor goes to the owner at stop A and to M8 stop A; no budget is relaxed by the agent (review S1) |

### 13.2 Not verified

Beyond the [U] items already tied to spikes: the names of the lint rules pinned at T05 and T19; the Chromium network-log switch in a release build; the exact package names of the TypeScript 6 alias; the option names of electron-builder for the two flavours; MADR 4.0.0 front-matter field names. Each is settled in the task that first needs it, and the result is written into the relevant standard page. All probe figures quoted from the research came from Linux with Node 22 and Rust 1.97, not from Electron 45, Windows or the owner's machine; the derating factor of section 4.9 replaces this caveat with a measured ratio. Also not verified: the CPU count of GitHub-hosted runners for this public repository (read at T02), the minified size of the React Aria parts in section 5.1, and the exact text of the `usePress` style element (S-11).

### 13.3 Open questions for the owner

1. **Names.** *Answered 10 December 2026 (Gate 0 and shared decision 2.10):* application name Miltiadis; npm scope `@miltiadis`; application id `gr.miltiadis.app`, installer identity and user-data folder `Miltiadis`; database `application_id` 0x4D4C5444 ("MLTD"), fixed now and never changed after the first release.
2. **Reference machine.** *Answered 10 December 2026 (Gate 0, shared decisions 2.9 and 3.5):* the owner's AMD Ryzen 7 3700U laptop (4 cores, 8 threads, integrated Radeon Vega 10, about 14 GiB, Pop!_OS 22.04); the owner runs the probe, guided by the agent or through Remote Control; supported systems are Windows 10 21H2 and 22H2 (including Enterprise LTSC 2021) and Windows 11, and Ubuntu 22.04 LTS and later LTS releases, x64 only; integrated graphics assumed, hardware WebGL2 the floor.
3. **CI service.** *Answered 10 December 2026 (shared decision 2.10):* GitHub Actions on GitHub-hosted runners in the public repository; Linux jobs in an `ubuntu:22.04` container pinned by digest on `ubuntu-24.04`, Windows jobs on `windows-2022` (section 11.6). Whether the reference machine also serves as a runner is open question 9.
4. **Code signing.** *Answered in part 10 December 2026 (shared decision 2.10):* builds stay unsigned until the signing route of M14 question 1 is set (review L12). Still open: the route itself (the review's default is an offline build with a separate networked sign-and-timestamp step, a public certificate or the organisation's own PKI chosen by M1).
5. **GreekArmy standards.** When can that project be read (build plan question 6)? Until then electron-vite and electron-builder are provisional.
6. **Developer surfaces.** Confirm the performance overlay and the "About and diagnostics" dialog, which are not in the approved mock-ups, and their shortcuts.
7. **Decision texts.** *Answered 10 December 2026 (shared decision 2.11, review D5):* the approved design proposal is exported to `docs/decisions/sources/design-proposal-2026-12-09.md`, and PA-1 to PA-10 were all accepted on 9 December 2026 (`docs/decisions/sources/amendments-PA-1-to-PA-10.md`). T06 needs no further owner input.
8. **Linux package format** (AppImage, deb or both). *The oldest distribution was answered 10 December 2026 (Gate 0): Ubuntu 22.04 LTS, x64 (shared decision 2.9).* The package format was answered on 24 December 2026: both (ADR-0055).
9. **Reference-machine route and Windows gating** (review D7; asked at stop A). (a) May the reference laptop serve as an on-demand self-hosted runner, so that a reference run is a CI run with a link? The review's default is yes. Because the repository is public, that runner would take only `workflow_dispatch` jobs started by the owner on `main` and `milestone/**`, never a pull-request event, and would be registered only for the length of a run. It would also answer the GPU-runner part of the earlier question 3 for S-15 and the frame gates. Until the owner answers, reference runs follow the runbook by hand (section 5.5). (b) Windows timings are reported, not gated, until M14 (shared decisions 6.1, review default); the owner confirms this or names a Windows reference machine.

---

## 14. Exit checklist

The build plan's exit is "all checks green on both systems; spike report filed; hardware numbers recorded". In full:

- [ ] `pnpm check` is green on Windows and Linux: format, both compilers, ESLint with every fixture failing as intended, Steiger, Clippy, `cargo deny`, kernel build and module checks, native and Vitest suites, documentation checks, licence report, counter gates.
- [ ] End-to-end specs pass in the `mouse` and `touch` projects on both systems, with zero policy violations and zero blocked requests.
- [ ] `self.crossOriginIsolated` is true in the window and in a worker (PA-2), or the S-01 fallback is recorded and accepted by the owner.
- [ ] The golden SHA-256 value is equal on Node 24, Node 26, the Electron worker and the utility process, on both systems, for the TypeScript and Wasm implementations.
- [ ] The offline zero-request test passes in all three layers; the offline build job passes.
- [ ] `release:check-fuses` passes on the release artefact; the end-to-end artefact differs by one fuse; `release:smoke` prints `READY`.
- [ ] Spikes S-01 to S-21 each show `pass` or `fallback-taken` in both system reports; `docs/spikes/M0-spike-report.md` states the decision for every fallback, with its decision record.
- [ ] The hardware probe has run on the reference machine; `hardware-profile.json` is committed as a baseline; `budgets-restated-M0.md` is generated and signed by the owner (PA-1).
- [ ] Baseline `M0.<machine>.json` is committed; `pnpm bench:gate --ref` passes against `budgets.json` on the reference machine and `pnpm bench:gate` passes in CI (section 4.8); cold start, empty-map frame time, buffer ceiling and ranged-read speed are recorded (the build plan's gate).
- [ ] ADR-0001 to ADR-0031 exist; every package has `README.md`, `AGENTS.md` and `CLAUDE.md`; `docs/INDEX.md` is current; the thin installers for both systems are attached to the pull request.
- [ ] The review checklist of STD-REPO-05 is filled in on the pull request.
- [ ] The 10-minute tier (the pull-request tier of section 11.6) has a p50 wall time within 10 minutes over the last 10 runs on `milestone/m0`, read by `pnpm tools ci-times --runs 10`; `pnpm tools workflow-lint` passes (read-all permissions, actions pinned by hash, no `pull_request_target`, no secrets on pull-request events, pinned runner images).
- [ ] `docs/design/tokens/tokens.json` is the one token source; `pnpm tools tokens --check` passes in CI and fails on a stale `tokens.css` or `tokens.ts` (shown by its failing fixture); `tokens.py` reads the JSON and the design build output is unchanged by the switch.
- [ ] Inter and JetBrains Mono are bundled as WOFF2 with pinned versions and OFL notices in `THIRD-PARTY-NOTICES.txt`; the glyph-coverage test passes over every locale file.
- [ ] The reference-machine probe includes the four kernel probe loops and the 5-minute, 3-worker sustained run on mains power; `budgets-restated-M0.md` publishes the derating factor against the cloud-VM figures; the owner has reviewed it at stop A.

**Demo script** (`docs/demos/M0-demo.md`; about 20 minutes).

1. On a clean checkout run `pnpm check`. Show one guard rail failing on purpose: add `Math.sin(1)` to a file in `packages/sim`, run lint, read the message, revert.
2. Do the same for a comment: write `// PERF: faster` with no benchmark id and show the lint error.
3. Install the thin installer on the target machine. Disconnect the network. Start the app: the empty map appears; drag it by mouse and by touch.
4. Open "About and diagnostics" (`Ctrl+Alt+D`, or tap the version label). Read the version, the commit, the kernel hash and the fuse list.
5. Press "Run hardware probe". When it ends, read the summary: isolation, buffer ceiling, worker knee, ranged-read speed, graphics class, WebGPU status, the kernel probe loops and the sustained run.
6. Show the overlay (`Ctrl+Alt+P`): frame times and the kernel self-test result.
7. Press "Export diagnostics", open the zip and read `README.txt` and one log line, to see that nothing but counts, sizes and codes is recorded.
8. On the development machine run `pnpm tools probe:report <exported profile>` and read the restated budget table and the derating factor together. Agree the table, or list what must change before M1 and M2 start.

