# Delivery status

Read at the start of every session (the SessionStart hook prints it). Update at the end of every task. Keep it under 60 lines: current state only; history is in git and the tasks files.

## Now
- Milestone: M0 Foundations, in progress (Michael's go, 11 Dec 2026)
- Branch: milestone/m0
- Last task done: M00-T29 (trial report, laptop probe; its benchmark run is postponed to M1 by the owner)
- Next: Stop A, on cards since 23 Dec 2026, with the [M0 review document](https://claude.ai/artifact/Lwbej5JDz9CZufYN2SCEgd). Then M00-T30, prepared meanwhile. In the thread "Finish building M0 foundations"
- 23 Dec 2026: independent review before Stop A: the first run (on c6d67cc) found six gaps, all closed; the second (on 92b34e2) says READY FOR OWNER REVIEW, 0 failures. Not covered, because not due: the laptop run, M00-T30, and the first run of the full tier (touch on Windows), which comes with the `ci:full` label on the milestone's pull request
- 22 Dec 2026: age and safety recheck on resume clean (c8bb20d). Then Node 24.24.0, Electron 45.8.2 and `@types/node` as a direct dependency (Michael, cards). **On 25 Dec 2026** recheck Electron 45.8.2 and remove its release-age exception (`pnpm-workspace.yaml`, `ci/supply-chain.json`); recheck Node 26.15.1 (`ci/second-node-version`) the same day
- 15 Dec 2026: 7-day recheck of the cargo-deny exception crates done, all clean; exception closed
- Waiting for the owner: Stop A; required status checks on `main`
- Due before M1 closes: the benchmark run on the laptop (M00-T29 note; exit item M00-X09), after a fix of the cold-start case there
- Models (Michael, 11 and 22 Dec 2026): Sonnet 5.6 at high effort writes most tasks; Opus 5.6 at high effort takes the Rust/Wasm kernels, simulation core, determinism and any task Sonnet fails twice; independent reviews on Fable. Each task's notes record the model used.

## Gate 0: ready to start M0
- [x] Private GitHub repository `miltiadis` created and added to the project (10 Dec 2026)
- [x] Repository made public for free CI and rulesets (Michael, 10 Dec 2026); no real data ever enters it (foundation review P1)
- [x] `main` protected by a ruleset: pull request required, force push and deletion blocked (Michael, 10 Dec 2026); required status checks are added once M00-T02 creates CI; agents merge their own PRs once checks pass
- [x] CI service: GitHub Actions (free on the public repository); Linux jobs in an `ubuntu:22.04` container on `ubuntu-24.04`, Windows on `windows-2022` (shared decisions 2.10; workflow built in M00-T02)
- [x] Application name and identity: Miltiadis, npm scope `@miltiadis`, app id `gr.miltiadis.app`, database id "MLTD" (shared decisions 2.10); icon still open
- [x] Reference machine: Michael's PC (Ryzen 7 3700U, 4C/8T, Radeon Vega 10, Pop!_OS 22.04; budgets at 8 GB); Michael runs the M0 probe on it (10 Dec 2026)
- [x] Supported systems: Windows 10 21H2/22H2 (incl. LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later, x64 (10 Dec 2026)
- [x] Graphics: integrated graphics assumed; hardware WebGL2 is the floor (10 Dec 2026)
- [x] (10 Dec 2026, PR #5) Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks
- [ ] GreekArmy repository or folder shared for standards reconciliation (optional for M0)

## Open owner questions
- Foundation review (10 Dec 2026, `docs/reviews/2026-12-10-foundation/00-summary.md`): the 7 pre-M0 decisions are taken (shared decisions 2.10); later items are listed in its section 4 and decided at their milestone. M0 asks at stop A: reference-machine route and Windows gating (M0 question 9)
- Also for M0 stop A (from the build and the two reviews):
  - Licences in the installers: LGPL parts ship (libfuse in the AppImage, StdUtils and Nsis7z in the Windows installer, libffmpeg in Electron) and four NSIS plug-ins state no licence (WinShell, SpiderBanner, nsProcess, UAC). The shipped list has no LGPL, and the licence check does not hold installer parts to it (`packages/tools/src/licences/installer-parts.json`)
  - The release build accepts `--remote-debugging-port`; the AppImage where unprivileged user namespaces are restricted (`--no-sandbox` or a `deb`)
  - Gates added since T14 to confirm: offline job, licence check, export lists, line floor, 80 % for changed lines of hot paths (the plan gives no number), Node 26 step, `tier` input
  - Decision records 0032 to 0040 are `proposed`
  - Windows charges a shared memory when it is reserved (WASM-14; measured in CI): by M2's plan the terrain memory class is then one lower on Windows. The probe journey caps its buffers at 4 GiB, not the 512 MiB of plan 10.5 (T22 note)
- Raised by the reconcile pass (docs/plans/README.md, plans' heading 13); each is decided at its milestone, none blocks M0:
  - M2: "both kernel sets" exit item vs test strategy C4; M5/M8/M10 run counts above C8's 100 cases
  - M6: terrain worker count on 4 cores (reference tier ~4.2 s vs 5 s package budget)
  - M7: kernel ABI number for `sk_store_checksum`
  - M9: accept the `SimHost` port; M12: `RUNID-V1` vs `BRANCHID-V1` for branches
  - M1-M8: e2e flows above the journey allowance (merge or release reserve)

## Decisions taken during the build
- 10 Dec 2026: lean test strategy adopted (docs/plans/test-strategy.md): test budget and guard tags from M0
- 10 Dec 2026: M0 end-to-end = 3 journeys (startup, map-input, diagnostics), the 5 earlier specs merged with every assertion kept (Michael's card; M0 plan 10.5)
- 10 Dec 2026: Gate 0 answers in docs/plans/00-shared-decisions.md 2.9 (machine, graphics, systems, contrast fixes)
- 10 Dec 2026: foundation review applied ("apply all with defaults"): shared decisions 2.10, 2.11 and section 6; M0 plan amended (CI design 11.6, names, React Aria, tokens T31, fonts, probe loops, stop A); kit fixed (Stop hook, edit guard, permissions, `Mxx-Close` owner stops, root AGENTS.md)
- 11 Dec 2026 (Michael): CI produces a Linux build on every run (app from T13, installer from T17), not only on the full tier
- 11 Dec 2026 (Michael): every dependency, action, crate, image and tool is checked for compromise before use (docs/security/supply-chain.md); results go in the task evidence
- 11 Dec 2026 (Michael, card): the ChainDrop incident entry blocks the exact compromised @cacheable versions, not the whole scope
- 11 Dec 2026 (Michael, card): T10 split. The cargo workspace lands now; cargo-deny 0.22.3 and cargo-about 0.9.3 are added about 16 Dec, when serde_json 1.0.157 and serde 1.0.230 are 7 days old (their locked sets carry serde_json 1.0.154 with RUSTSEC-2026-0649/0650/0659 and a yanked serde 1.0.229)
- 11 Dec 2026 (Michael, card): cargo deny runs on Linux only (ring and windows_* ship prebuilt objects linked on Windows)
- 22 Dec 2026 (Michael, cards): Node 24.24.0 and Electron 45.8.2 now, with a one-time exception to the 7-day rule for Electron 45.8.2 only; `@types/node` declared directly (it replaced the hand-written Node types of the tools)
- 23 Dec 2026 (Michael, card): four development packages allowed by name under licences outside the list of shared decisions 2.10: `argparse` (PSF-2.0), `prexit` and `truncate-utf8-bytes` (WTFPL), `spdx-exceptions` (CC-BY-3.0); ADR-0040
- 23 Dec 2026 (Michael, card): `@vitest/coverage-v8` added for the 80 % line floor of the engine packages (plan 10.1)
- 23 Dec 2026 (Michael): Node 26.15.1 for the known answers in CI before it was 7 days old, an exception for this version only
- 23 Dec 2026 (Michael, card): M0 goes on without the laptop's benchmark run; it is due before M1 closes, and M00-X09 stays open until then
- (one line each, with the ADR number)
