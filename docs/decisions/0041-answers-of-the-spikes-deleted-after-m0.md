---
status: proposed
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.4; test-strategy.md change C7 (no DR or PA id)
---
# Keep eight spikes as platform canaries and keep the answers of the other thirteen in this record

## Context and Problem Statement
M0 answered 21 spikes. `test-strategy.md` change C7 keeps eight as platform canaries (S-01, S-02, S-04, S-08, S-11, S-12, S-17, S-18). The other thirteen are deleted once their answers are in decision records. ADR-0032 to ADR-0040 hold some of those answers. Where are the rest kept, and what still holds each of them?

## Decision Drivers
- A spike answers a question once; a check that must keep holding is a test or a gate.
- An answer that later milestones design on must not be lost with the code.
- An accepted record is not edited.

## Considered Options
- Keep all 21 spikes as tests.
- Keep the eight canaries, delete the other thirteen and record their answers.

## Decision Outcome
Chosen option: "keep the eight canaries and record the rest", as the test strategy sets it.

The canaries run on the full tier: on the milestone pull request (label `ci:full`), on `main`, nightly, and on a push that changes a pin of Electron, Node or Rust. Two of them and half of a third also run on every pull request:

- S-04, which holds the golden digest in the utility process (M0 plan 10.3).
- S-18, the offline test.
- The Node half of S-08, about 3 seconds in `pnpm check`: a change of a kernel can break the private stacks. Its browser half runs on the full tier.

The answers below are from `docs/spikes/M0-spike-report.md` and its two JSON records, which stay as the history of M0 (one CI run of commit 3fdc0b7, Electron 45.8.2, Chromium 156, Node 24.24.0, both systems; S-07, S-16, S-19 and S-20 as that report says).

| Spike | Question | Answer and decision | What still holds it |
|---|---|---|---|
| S-03 | Can parts of a large file be read through `app://`? | Yes: 200 ranges of 64 KiB, every byte right; p95 1.57 ms on Linux and 2.13 ms on Windows from the system's cache; about 300 MB/s in sequence. Keep our own handler. `protocol.registerSource()` was faster (p95 1.11 and 1.27 ms against 2.01 and 2.38 ms from the same reader) and stays unused: it is experimental in Electron 45. | `handler.test.ts` and `range.test.ts`; the quick probe of the diagnostics journey, which fails at the first wrong range |
| S-05 | Is asking for too much memory an error and not a crash? | Yes. One shared buffer, all shared buffers together and Wasm memory each reached the cap of 4 GiB; beyond the limit came an exception. Windows charges a shared memory when it is reserved (1,026 MiB of private bytes for 1 GiB untouched). Size memory from the hardware profile and reserve no more than needed. Ask the commit question before searching the ceilings, or memory that Windows frees afterwards hides the answer. | `buffers.test.ts`; the diagnostics journey holds the commit answer on Windows |
| S-06 | Can a test drive the application by touch? | Yes: a drag panned the map by the dragged distance, a pinch zoomed and a tap pressed a button once, by `Input.dispatchTouchEvent`. MapLibre 6.21 loses the movement of a touch that lies exactly on the centre of the map. The long press is ADR-0034. | `map-input.journey` (drag, pinch); taps in the journeys by touch. No kept test holds the long press: nothing in the application opens on one yet. The first journey that does uses `longPress` of `e2e/fixtures/touch.ts` |
| S-07 | Does the shared-memory module build on stable Rust? | Yes, on Rust 1.100.1 by `+atomics` for `wasm32-unknown-unknown`; the import is `env.memory`, shared, and a smaller maximum than the declared one is accepted. The compiler warns that the flag will become a hard error (rust-lang/rust #162235). The route `wasm32-wasip1-threads` is not verified. A Rust upgrade is refused while neither route builds (shared decisions 6.2). | `pnpm kernels:build` on every run; `load.test.ts` |
| S-09 | Does the module load in the page and its workers under the policy? | Yes: `compileStreaming` through `app://bundle/kernels.wasm`, and the module posted to Web Workers instantiates there. | The kernel self-test in `startup.journey`; canary S-08, which now also holds the golden digest in an Electron worker |
| S-10 | Can a file be read straight into the shared memory? | Yes: 200 of 200 ranges right, read by `FileHandle.read` in the utility process into a view of the memory. No extra copy. | `diagnostics.journey` expects `nodeReadIntoShared` of the quick probe |
| S-13 | Is the third start no slower than the first? | Yes. Medians of five rounds, first, second, third start: 1,079, 1,034, 1,025 ms on Linux and 557, 445, 453 ms on Windows, on CI machines. Nothing tuned; the code-cache settings stay. | `window-options.test.ts` holds the setting. No check measures the starts. The reference machine's M0 run takes them at commit 8d0a67b |
| S-14 | Does the WebGPU probe give a valid answer? | Yes: a valid `GpuProbe`; no machine used offered a hardware adapter. Nothing depends on it before M5. | `gpu-probe/answer.test.ts` and `gpu-check.test.ts`; the WebGPU row of the overlay in `startup.journey` |
| S-15 | Without a graphics processor, does the map draw, and can the blocking message appear? | With `--enable-unsafe-swiftshader`, which only the launchers of CI add, the map draws in software. Without it Linux shows the blocking message; Windows has a software adapter of its own and still draws, so the message cannot be shown on a Windows runner. | The first two launches of `startup.journey` |
| S-16 | Does the compiler set-up work? | TypeScript 7 builds, lint runs on TypeScript 6, the schema project compiles with `isolatedDeclarations` off, and React Compiler runs in electron-vite 6 (production build 1,547 ms against 869 ms without it, 4 CPUs). API Extractor is ADR-0035. | `tsc --build`, `compiler-pair`, `api-report` and the application build in `pnpm check` |
| S-19 | Do Greek plurals, choices and numbers format correctly? | Yes, by `i18next-icu` 2.7.1 with `i18next` 27.2.13; the plugin takes `intl-messageformat` below 13. | `i18n.test.ts` |
| S-20 | Does the check refuse a wrong kernel module? | Yes, by our own parser (ADR-0033). | `check-module.test.ts`; `pnpm kernels:build` |
| S-21 | Does mutation testing work with Vitest 5? | Yes: Stryker 10.1.1 with per-test coverage; a planted surviving mutant was reported as `Survived` with the test that covers it. | `pnpm tools mutation` runs on `domain` and fails a hot path without a score |

### Consequences
- Good, because a run no longer builds and starts thirteen experiments.
- Bad, because an answer that no kept check holds (the long press, the start times, `registerSource`) can change with an upgrade and nothing says so.
- Bad, because most of the platform canaries no longer run on an ordinary pull request (all but S-04, S-18 and the Node half of S-08). A change that breaks one shows at the full tier. A digest change in an Electron worker shows there too, until the digest matrix for engine paths exists (M2).

### Confirmation
`pnpm test:spikes` runs the canaries that Electron runs; `pnpm spike S-18` the offline one; `pnpm check` the Node half of S-08. The workflows `_pr-tier.yml` and `full.yml`.

## Pros and Cons of the Options
### Keep all 21
- Good, because nothing is lost.
- Bad, because most ask a question whose answer only a platform upgrade can change, and each costs a build and a start in every run.

## More Information
Task M00-T30. The code of the deleted spikes is in the history of the repository before that task.
