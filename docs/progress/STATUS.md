# Delivery status

Read at the start of every session (the SessionStart hook prints it). Update at the end of every task. Keep it under 60 lines: current state only; history is in git and the tasks files.

## Now
- Milestone: M2 Terrain analysis, in progress (Michael approved M1 and the start of M2 on 24 Dec 2026, 14:53 UTC). M1 is merged: PR 16, f5c2a4e
- Branch: milestone/m2
- Done: T01 to T21, and T27 (the GDAL that ships: `ci/gdal-app/README.md`). Stop A is answered by the owner on 24 Dec 2026: the GDAL stays, with GEOS as a file of its own that users can replace (19:03 and 19:04 UTC), and the application converts unsuitable elevation files itself (Q8, 19:29 UTC). The findings of T27's two independent reviews are fixed. `pnpm tools kernel:triplets` is a step of `pnpm check` (owner's card, 24 Dec 2026, 20:20 UTC). The kernel module may have 256 KB (owner's card, 24 Dec 2026, 21:15 UTC). The first test version was handed to the owner on 24 Dec 2026, 23:50 UTC. T28 (zipped packs) and T26 (new pack from files) are built and wait for the owner's answers on two cards of 25 Dec 2026, 00:03 UTC (one builder package for the tools and the application, with the lint rule `package-boundaries`; the new IPC channels); they make the second test version. T22 (better heights for a part of a pack) is built too; its two channels are on the second of those cards. A third card (25 Dec 2026) asks for the EGM96 sea-level grid: until it is answered, files with ellipsoid heights are refused. T30 (detail follows the screen) is built; its figures on the reference machine are open. T23: every budget of plan 5.1 has a case, and the counters of 5.5 gate; the wall-clock figures wait for the reference machine, where `terrain.viewshed.r2-2km` is the one at risk. T24 is done. T25: ADR-0060 to ADR-0070 (proposed until the owner approves M2), `docs/assumptions/terrain.md` and `docs/demos/M2-demo.md` are written; the baseline of the reference machine is open. Next: T29
- By card, 24 Dec 2026: the mockup of "New pack from files" and of opening a zip is approved as drawn (T26, T28); fixture-tiny was renewed with its analysis grid
- T29 is written (`docs/design/neighbouring-packs.md`) and Stop B is on a card of 25 Dec 2026, 03:27 UTC. The first pass of the independent review is done and its faults are fixed (b92f332). Left before the close: the owner's four cards, then the import rule and the lists that go with a shared builder, the gates group, `pnpm check:full` and the final review; `docs/progress/M2-report.md` lists what stays open
- M2 start: reconcile in `docs/progress/M2-reconcile.md`
- **On 25 Dec 2026** recheck Electron 45.8.2 and remove its release-age exception (`pnpm-workspace.yaml`, `ci/supply-chain.json`); recheck Node 26.15.1 (`ci/second-node-version`) the same day. i18next 27.2.16 may be taken from 27 Dec
- Open from M1, accepted by the owner: the laptop's figures (M01-T25, M01-T26 in part, M01-X06, M01-X07, M00-X09). The run is made when the owner says they are at the laptop, not before, and before M03-T14
- **No status check may be required on `main`**: no job reports one any more (ADR-0043)
- Models (Michael, 11 and 22 Dec 2026): Sonnet 5.6 at high effort writes most tasks; Opus 5.6 at high effort takes the Rust/Wasm kernels, simulation core, determinism and any task Sonnet fails twice; independent reviews on Fable. Each task's notes record the model used

## Gate 0: ready to start M0
- [x] GitHub repository `miltiadis` created, added to the project and made public (Michael, 10 Dec 2026); no real data ever enters it (foundation review P1)
- [x] `main` protected by a ruleset: pull request required, force push and deletion blocked (Michael, 10 Dec 2026); no required status checks (ADR-0043)
- [x] CI service: GitHub Actions until 23 Dec 2026, then none (ADR-0043): checks and builds run in the agent's session
- [x] Application name and identity: Miltiadis, npm scope `@miltiadis`, app id `gr.miltiadis.app`, database id "MLTD" (shared decisions 2.10); logo and icons: the folded map (Michael, 24 Dec 2026; `docs/design/logo/`)
- [x] Reference machine: Michael's PC (Ryzen 7 3700U, 4C/8T, Radeon Vega 10, Pop!_OS 22.04; budgets at 8 GB); Michael runs the M0 probe on it (10 Dec 2026)
- [x] Supported systems: Windows 10 21H2/22H2 (incl. LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later, x64 (10 Dec 2026)
- [x] Graphics: integrated graphics assumed; hardware WebGL2 is the floor (10 Dec 2026)
- [x] (10 Dec 2026, PR #5) Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks

## Open owner questions
- Foundation review (10 Dec 2026, `docs/reviews/2026-12-10-foundation/00-summary.md`): the 7 pre-M0 decisions are taken (shared decisions 2.10); later items are listed in its section 4 and decided at their milestone. The GreekArmy folder for the standards reconciliation is still not shared (optional)
- Taken on at Stop A, each due later:
  - M1: done (one instance, recovery of settings, and on 24 Dec 2026, by card, the messages for a background error and an unreadable map, with the event `diagnostics:fault` and the channel `app:restart`)
  - M2: Windows charges a shared memory when it is reserved (WASM-14), so the terrain memory class is one lower there
  - M8: decide on the speed targets that the laptop is estimated to miss (500 runs: about 16 minutes against 5)
  - Before the first release: refuse `--remote-debugging-port`; settle or replace the installer parts without a stated licence (WinShell, SpiderBanner, nsProcess, UAC) and the LGPL ones (`packages/tools/src/licences/installer-parts.json`)
- Open from M0: M00-X02, the journeys by touch never ran on Windows (accepted open by Michael, 23 Dec 2026); try them on a Windows touch screen when there is one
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
- 11 Dec 2026 (Michael): every dependency, action, crate, image and tool is checked for compromise before use (docs/security/supply-chain.md); results go in the task evidence
- 11 Dec 2026 (Michael, card): the ChainDrop incident entry blocks the exact compromised @cacheable versions, not the whole scope
- 11 Dec 2026 (Michael, card): T10 split. The cargo workspace lands now; cargo-deny 0.22.3 and cargo-about 0.9.3 are added about 16 Dec, when serde_json 1.0.157 and serde 1.0.230 are 7 days old (their locked sets carry serde_json 1.0.154 with RUSTSEC-2026-0649/0650/0659 and a yanked serde 1.0.229)
- 11 Dec 2026 (Michael, card): cargo deny runs on Linux only (ring and windows_* ship prebuilt objects linked on Windows)
- 22 Dec 2026 (Michael, cards): Node 24.24.0 and Electron 45.8.2 now, with a one-time exception to the 7-day rule for Electron 45.8.2 only; `@types/node` declared directly (it replaced the hand-written Node types of the tools)
- 23 Dec 2026 (Michael, card): four development packages allowed by name under licences outside the list of shared decisions 2.10: `argparse` (PSF-2.0), `prexit` and `truncate-utf8-bytes` (WTFPL), `spdx-exceptions` (CC-BY-3.0); ADR-0040
- 23 Dec 2026 (Michael, card): `@vitest/coverage-v8` added for the 80 % line floor of the engine packages (plan 10.1)
- 23 Dec 2026 (Michael): Node 26.15.1 for the known answers in CI before it was 7 days old, an exception for this version only
- 23 Dec 2026 (Michael, card): M0 goes on without the laptop's benchmark run; it is due before M1 closes, and M00-X09 stays open until then
- 23 Dec 2026 (Michael, cards): Stop A approved as recommended; the M8 speed targets stay until M8 can time them
- 23 Dec 2026 (Michael): no hosted CI; installers and portables are made in the agent's session (ADR-0043). It ends the rule of 11 Dec that CI makes a Linux build on every run. Michael tried both Windows builds of 623ec3e on a Windows PC: they work
- 23 Dec 2026 (Michael, card): `diagnostics.journey` may take 60 s and canary S-18 75 s (`longer` in `tests/budget.json`); on 24 Dec 2026 (card) also `measure.journey` and `navigate.journey` 60 s; no other test gets more time
- 23 Dec 2026 (Michael, cards): map sheet import is its own milestone, M15, after M2; "New pack from files" in the app at M2; ED50 and Greek Grid coordinates in M1 (ADR-0044)
