# M0 spike report

What the M0 spikes asked, the answers on Linux and Windows, and the decision taken for every fallback (M0 plan 3.10 and 10.4). For the owner at stop A.

No spike failed. Five use a fallback or a substitute (S-06, S-16, S-17, S-18, S-20). Both records come from one CI run, of commit 3fdc0b7, except S-07, S-16, S-19 and S-20 (see below the table). No number here is from the reference machine. The numbers are in [the Linux record](M0-spike-report.linux.json) and [the Windows record](M0-spike-report.win32.json). The decision records named below from ADR-0032 on are `proposed` until the owner accepts them.

## Answers

"Record" says where the evidence is beside the two JSON records.

| Id | Question | Linux | Windows | Decision | Record |
|---|---|---|---|---|---|
| S-01 | Is the page isolated, so that it may share memory? | Yes | Yes | Keep the `app://` headers | ADR-0030 |
| S-02 | Can the window and two workers use one memory? | Yes | Yes | As planned | JSON |
| S-03 | Can parts of a large file be read through `app://`? | Yes | Yes | Keep our own handler | JSON |
| S-04 | Can three threads of a helper process share one memory? | Yes | Yes | As planned | JSON |
| S-05 | Is asking for too much memory an error and not a crash? | Yes | Yes | Size memory from the probe | JSON |
| S-06 | Can a test pan, pinch, tap and long-press by touch? | Yes, long press by a substitute | Yes, long press by a substitute | Chromium's touch emulation for the long press | [ADR-0034](../decisions/0034-long-press-tested-by-touch-emulation.md) |
| S-07 | Does the shared-memory kernel module build on stable Rust? | Yes | Yes | Keep this build route, compiler pinned | JSON, M00-T11 |
| S-08 | Do workers on one memory keep their stacks apart? | Yes | Yes | Private stacks stay | ADR-0027 |
| S-09 | Does the kernel module load in the page and its workers? | Yes | Yes | As planned | JSON |
| S-10 | Can a file be read straight into the shared memory? | Yes | Yes | No extra copy | JSON |
| S-11 | Do the map and interface libraries work under the strict policy? | Yes | Yes | Policy unchanged; one style rule in our sheet | [ADR-0039](../decisions/0039-react-aria-style-rule-in-our-style-sheet.md) |
| S-12 | Does the built-in SQLite do what the database needs? | Yes | Yes | `node:sqlite` stays | ADR-0028 |
| S-13 | Is the third start no slower than the first? | Yes | Yes | Nothing tuned | JSON |
| S-14 | Does the WebGPU probe give a valid answer? | Yes: no adapter | Yes: no adapter | Nothing depends on it before M5 | JSON |
| S-15 | Without a graphics processor: does the map draw in software, and can the blocking message appear? | Yes, both | Draws; the message cannot appear | The software switch stays in CI only | JSON |
| S-16 | Does the compiler set-up work, API Extractor included? | All but API Extractor | All but API Extractor | Our own export lists | [ADR-0035](../decisions/0035-generated-export-lists.md) |
| S-17 | Are all nine fuses set, and is the module read from the archive? | Yes, by the fallback | Yes, by the fallback | Fuses written in `afterPack` | [ADR-0032](../decisions/0032-fuses-written-in-afterpack.md) |
| S-18 | Does the application make no request? | Yes; advisories need the network | Yes; advisories need the network | Weekly advisory job; shell locked lower | [ADR-0036](../decisions/0036-advisories-weekly-and-the-offline-test.md), [ADR-0037](../decisions/0037-shell-locked-below-the-request-filter.md) |
| S-19 | Do Greek plurals, choices and numbers format correctly? | Yes | Yes | ICU plugin stays | ADR-0031 |
| S-20 | Does the check refuse a wrong kernel module? | Yes, by the fallback | Yes, by the fallback | Our own parser | [ADR-0033](../decisions/0033-own-parser-for-the-kernel-module.md) |
| S-21 | Does mutation testing work with Vitest 5? | Yes | Yes | Stryker stays | JSON |

S-07, S-16, S-19 and S-20 print no record of their own. S-07 and S-20 ran inside `pnpm kernels:build` and its tests (M00-T11), S-16 in the type check, lint and application build, and S-19 in Vitest and the startup journey. CI runs all of these on both systems; their records were written by hand from that.

## Fallbacks

### S-06: long press
- **Plan:** inject an 800 ms long press with `Input.dispatchTouchEvent`. Fallbacks: send it from the main process, or dispatch synthetic events in the page.
- **Happened:** drag, pinch and tap work by injection. It makes no long press.
- **Instead:** `Emulation.setEmitTouchEventsForMouse`, Chromium's own touch emulation. This is a substitute, not one of the two fallbacks.
- **Cost:** the long press is not proven from a touch screen. A finger on real glass is part of the stop A demo.
- **Record:** [ADR-0034](../decisions/0034-long-press-tested-by-touch-emulation.md).

### S-16: API reports
- **Plan:** API Extractor on the TypeScript 6 package, or a generated export list.
- **Happened:** API Extractor was not admitted and did not run. The other parts pass.
- **Instead:** `pnpm tools api-report` writes `etc/<package>.api.md`; `pnpm check` fails when one is stale.
- **Cost:** types that a public declaration names but the package does not export are not listed.
- **Record:** [ADR-0035](../decisions/0035-generated-export-lists.md).

### S-17: fuses
- **Plan:** electron-builder's `electronFuses` sets every fuse.
- **Happened:** it does not know `wasmTrapHandlers`. The archive half passes: the module is read with no temporary copy.
- **Instead:** `@electron/fuses` in an `afterPack` hook; all nine read back as set.
- **Cost:** a hook and a table of our own, and one more development dependency.
- **Record:** [ADR-0032](../decisions/0032-fuses-written-in-afterpack.md).

### S-18: advisories
- **Plan:** `cargo deny` against a vendored advisory database, so that it runs offline.
- **Happened:** no database is vendored. The record says `pass` for the request checks.
- **Instead:** a networked weekly job, which blocks nothing.
- **Cost:** a new advisory can wait a week. The job runs from `main` only, so it has not run on GitHub yet.
- **Offline build:** CI's job `offline build (linux)` installs, builds and packages without a network; green at 3fdc0b7.
- **Record:** [ADR-0036](../decisions/0036-advisories-weekly-and-the-offline-test.md). The same test found two ways out of the application, now closed: [ADR-0037](../decisions/0037-shell-locked-below-the-request-filter.md).

### S-20: module check
- **Plan:** refuse an extra import, a missing export or a relaxed-SIMD instruction; our own parser if no pinned validator can restrict features.
- **Happened:** none is pinned, and Node's validator accepts relaxed SIMD.
- **Instead:** `check-module.ts` reads the whole module; an opcode it does not know is refused.
- **Cost:** a newly allowed instruction family needs a change in the decoder.
- **Record:** [ADR-0033](../decisions/0033-own-parser-for-the-kernel-module.md).

## Where the systems differ
- **S-15.** Windows has its own software adapter, so without the switch the map still draws there. The blocking message cannot be shown on the Windows runner; Linux shows it.
- **S-05.** Windows charges memory when it is reserved; on Linux this is not measurable.
- **Kernel module.** The Windows build has another hash than the Linux build (path strings in panic locations). The Linux CI build is canonical (M00-T11).

## What later milestones should know

**Memory on Windows (S-05, for M2).** One untouched shared memory of 1 GiB grew the private bytes by 1,026 MiB (M00-T21, and again here). Reserve no more than is needed, and choose the size at start from the hardware profile. The ceiling itself was not reached: the probe stopped at its cap of 4 GiB, and beyond the limit came an exception.

**Read rates through `app://` (S-03).** One run on shared CI machines, whose speed varies between runs. 200 ranges of 64 KiB, from the system's cache and not from disk:

| | Linux p50 / p95 | Windows p50 / p95 |
|---|---|---|
| Our handler, read by a worker | 1.32 / 1.57 ms | 1.90 / 2.13 ms |
| Our handler, read by main | 1.45 / 2.01 ms | 1.81 / 2.38 ms |
| `protocol.registerSource` (experimental in Electron 45), read by main | 0.88 / 1.11 ms | 1.00 / 1.27 ms |
| Sequential, our handler, read by a worker | 300 MB/s | 288 MB/s |

Compare the last two latency rows: they have the same reader. `registerSource` is faster there on both systems.

**A missed stack set-up is silent (S-08, for every kernel).** With private stacks no word changed. In the control run with one shared stack, words changed 80 and 62 million times on Linux (Node threads, Web Workers), and 73 and 64 million times on Windows. The Node control run records no trap. A worker must attach before it calls a kernel; nothing else reports the mistake.

**The build route has a date (S-07).** The compiler warns that `+atomics` in `-Ctarget-feature` will become a hard error in a later Rust (rust-lang/rust #162235). The pinned compiler is not affected. The other route, `wasm32-wasip1-threads`, is not verified on Rust 1.100.1. A Rust upgrade is refused while neither route builds (shared decisions 6.2).

**Starts (S-13).** Medians of five rounds, on CI machines:

| | Linux | Windows |
|---|---|---|
| First start with a new profile | 1,079 ms | 557 ms |
| Second start | 1,034 ms | 445 ms |
| Third start | 1,025 ms | 453 ms |
| Start with the code cache removed | 1,082 ms | 513 ms |

The reference machine's starts are measured by its runbook.

**WebGPU (S-14, for M5).** No machine used so far offers a hardware adapter (M00-T24). The reference machine has not run the probe.
