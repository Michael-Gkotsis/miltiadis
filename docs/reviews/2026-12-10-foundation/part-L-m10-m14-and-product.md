# Part L: M10 to M14 and whole-product completeness

Reviewer slice: adjudication machinery (software only), opposing force, replay and review, batch analytics, tactics library, packaging and hardening, R7, `04-sources.md`, and product-level gaps. Written 10 December 2026. M10 is discussed as interfaces, data slots, determinism and testability only.

## 1. What we have

- **A complete, testable adjudication contract.** Slot list and state definitions as data, one resolver interface, the manual-equals-stochastic property by construction (`ADJ-LOOKAHEAD-V1`), a 12-check contract kit with broken-module fixtures, a vector runner and a hash-chained validation log (M10 3.2 to 4.10, 10.2).
- **R7's family B and the manual procedure fit today.** `chance` slots with up to 8 outcomes, per-candidate effect lists, and `choose` or `override` with author and reason host outcome tables and umpire rulings without engine change.
- **Honest placeholder handling.** A fixed banner that cannot be switched off, a `fictional` flag in every record and summary, wording lint, and status keyed by content hash (M10 8.4, M13 4.11).
- **Rules as data with explanation.** M11's bytecode rules, `rule/fired` with facts read, "why not", and a side-agnostic engine. The red-cell proof replaces the renderer process and so holds by construction.
- **Replay and branching on solid formats.** `GZM-V1` members, `replay.idx` outside digests, a stored `.scn.zip`, a branch that re-simulates at most 64 ticks, and a per-side leak suite that includes catalogue IPC and exports (M12).
- **Batch identity is designed in.** One runner core for CLI and app, an index-ordered stop rule, exact integer moments, identical results for 1, 2 and N workers, two kinds of spread kept apart (M13).
- **Release hygiene basics.** No updater, no `crashReporter`, a closed diagnostics union with no scenario content, `newer_schema` refusal, migrations with backup, an SBOM cross-checked against the archive, clean-install VMs with no network adapter, an upgrade case (M0, M3, M14 4.12).
- **Capability tables as files.** One values CSV and one history CSV per table, tolerant import (semicolon, decimal comma), "validated needs a source", formula leads rejected (M3 3.4).
- **Cross-plan seams are named.** Each plan lists its assumptions about neighbours with a fallback (heading 13.2), and the README records ten reconciled points.

## 2. Gaps

Fields per item: impact; evidence; gap; fix; land by; owner decision.

### M10 against R7

**L1. Critical. M10 has not absorbed the R7 decision, and nobody is assigned the module forms.**
Evidence: no mention of R7, attrition, suppression or families in `M10-adjudication-machinery.md` or `M10.tasks.json` (grep: zero). M10 13.4 question 1 still asks when the slot list will arrive. M10 1.3 says every model form is the owner's. R7's header says the owner has no models of his own. R7 section 5 adopts A, B and C. R7 is absent from shared decisions section 1 and from the repository.
Gap: an agent starting M10 builds three echo placeholders and stops. The owner slot list, the table templates, and the structural modules (rate lookup, outcome table with modifiers, suppression counter) have no task, no size and no author.
Fix: copy R7 into `docs/plans/research/` and the sources table. Add an M10 1.4 change row and tasks: owner slot list for A, B, C; table templates with every cell `placeholder`; three structural modules flagged placeholder, with vectors. Regenerate the tasks file. State who writes the structure code.
Land by: decisions before M8 review stop A (L2 to L5 touch M8 formats); tasks at M10 start. Owner decision: yes.

**L2. Critical. No trigger can host a sustained per-pair rate process (family A).**
Evidence: M10 3.2 allows triggers `command`, `follow-up` and `periodic`. Periodic iterates actors only, with no subject selection (4.2). `order/act` is one request. M11 rules fire on selection change, not while true (`RULE-SEM-V1`, M11 1.6 item 6), with subject "nearest fresh track" (3.5). Follow-up chains stop at depth 8 (M10 4.6).
Gap: "an event at a rate while the pair is exposed" cannot be expressed. A scripted opposing force would request once and never again. M11 was written with M10 only partly readable (M11 preamble).
Fix: add a pair trigger, or a `subjectSelector` on periodic slots. It iterates M8 pair-table rows that are visible and in arc for actors in an "engaging" state, in stable-id order, capped per tick, under a named assumption with the selection rule as data. Add snapshot coverage and a renumbering test.
Land by: design before M8 freezes the pair table; build at M10. Owner decision: yes (the selection rule is a model assumption).

**L3. High. Exposure for rate slots is one tick's visible time only.**
Evidence: `geom.visible-ms` reads M8's `visMs`, "visible milliseconds in the last interval", a `u16` kept stale for pairs not due (M8 3.8 pair record, 4.8.3). M10 4.11 expects rate outcomes per sim-second to agree across tick lengths.
Gap: a rate slot evaluated every N seconds uses one tick of exposure. The result then depends on period and tick length, which the step-size study is meant to exclude.
Fix: a provider that accumulates visible time per (actor, subject, slot) since that pair's last request, reset on request and stored in the snapshot. Add "period varied, tick fixed" to the step-size study.
Land by: M10 (reserve the field at M8). Owner decision: no.

**L4. High. Parameters and providers cannot express a table keyed by runtime classes.**
Evidence: M8 4.6 binds each declared parameter to one fixed (table, row, column). `type.class` returns `sensorClass` or `moveClass` (M10 4.2). There is no entity type key, no range-band lookup, and no shared helper to renormalise modified weights to exactly 2^32 (only `table-echo` does it internally, 4.9).
Gap: R7 A needs a matrix by actor class, subject class and range band. R7 B needs a row selector and modifier columns. Neither can be declared without listing every cell at build time.
Fix: a table-valued parameter declaration (dense integer array, row from a provider value, column from a band), a `type.key` provider, and `detmath` helpers (`bandIndex`, `mulPermille`, `normaliseWeights`). Extend kit check K8 to table completeness.
Land by: M8 for the API shape, M10 for use. Owner decision: no.

**L5. High. Per-pair requests break the tick, log and batch arithmetic.**
Evidence: M10 5 assumes 150 requests per tick at 1,000 entities and 5 records per request (about 2.3 µs and 600 bytes). M13 5.2 allows 0.02 ms per tick for modules at platoon size inside a 0.16 ms budget. Pending table 8,192; slot cap 4,096 (M10 3.2, 3.4).
Gap: 40 engaged pairs per tick cost about 0.09 ms, more than half the 4-core batch budget. 20,000 visible pairs (F-1000-typical) cost about 47 ms against the 8 ms gate and overflow the pending table.
Fix: make the compact per-slot `adj/batch` record (today a fallback, M10 R3) the default for rate slots. Log non-events as counts, since they are re-derivable from the draw address. Add an engaged-pairs fixture and restate both budgets.
Land by: M10, before goldens are cut. Owner decision: no.

**L6. Medium. Family C needs two things the op set lacks.**
Evidence: subjects are fixed by the request (16 at most) and follow-ups carry parent roles only (M10 3.4). R7 C itself flags a missing "fire received" provider [U]. Each follow-up costs one tick, so an A to B to C chain takes three ticks.
Fix: a deterministic "entities within radius of subject 0" selector on follow-ups, or a written limit that the counter reaches the subject only. Take M10's own fallback R6 (same-tick ruling for slots that never allow manual mode).
Land by: M10. Owner decision: yes (limit or selector).

**L7. Medium. Areas are large and no adopted family uses them.**
Evidence: M10 4.8 and task 8: overlay tiles, an impassable plane, a new Rust kernel with a TypeScript twin, parity, dense budgets. Not in the build plan's M10 scope. Families A, B and C need none of it.
Fix: keep the op codes and snapshot section reserved, defer the kernel work until a slot needs it, and spend the time on L2 to L5.
Land by: M10 start. Owner decision: yes.

### M11 to M13

**L8. Medium. Red-cell proof effort and journey counts.**
Evidence: heap snapshots of every worker through CDP are unverified (M11 13.3), while the PID proof already holds and the scenario file on disk holds both sides (M11 11). M10 lists 4 end-to-end flows against an allowance of 2; M11 lists 5 against 3. STATUS.md records this overrun for M1 to M8 only.
Fix: gate on PID exit, IPC tap and DOM canary; run the heap canary nightly. Merge journeys now.
Land by: M10, M11. Owner decision: no.

**L9. Medium. Video is over-built.**
Evidence: an in-house WebM muxer, AV1, and optional H.264 with a second MP4 writer (M12 4.11); live capture with microphone, window capture and an EBML finaliser (M14 1.2 item 7, R-2 to R-4).
Fix: the first release ships rendered VP9 WebM only. Defer live capture, narration, AV1 and H.264. This frees roughly 6 to 10 days [E] for L11, L13 and L14.
Land by: M12 start. Owner decision: yes (M12 question 3, M14 questions 3 and 4).

**L10. Medium. M13 lacks the family D cross-check and the collector it needs.**
Evidence: no "Lanchester" in M13. The closed collector set (3.3) has `state-at-end` but no value at fixed sim times.
Fix: add a `state-at-times` collector and a `stats` report that compares mean counter curves with the aggregate solution, labelled analysis. Ship OAT and nested designs first. Morris and LHS (about 110 minutes each on 4 cores, 5.2) can follow once real values exist.
Land by: M13. Owner decision: no.

### Whole product

**L11. Critical. No data-handling posture for sensitive content.**
Evidence: the only marking is an 80-character app setting, `export.banner` (M3 3.13), and a per-sheet `marking` text (M1). Real capability values with named sources will sit unencrypted in every scenario bundle, run store (`.scn.zip`, `bind.json`), journal, `catalogue.db` and export. No plan mentions at-rest encryption, sanitised export or an export log (grep). M11 11 calls side separation "screen discipline".
Gap: a real planning aid will hold controlled values. The plans do not say what protects them, what marks them, or what may leave the machine.
Fix: one decision record with the owner. (a) The regime; the simplest is "host full-disk encryption is a precondition", shown in About. (b) A marking field per scenario that travels in the manifest and outranks the app banner on every print, report, clip, chart and CSV. (c) An append-only, hash-chained export and import log (the validation log pattern). (d) A "release copy" export that replaces values by placeholders and drops sources, notes, authors and wall times. (e) An inventory and purge of residue: journals, import mounts, caches, clipboard, print temp files.
Land by: decision M0; marking M3; log and precedence M6; release copy M12; residue test M14. Owner decision: yes.

**L12. High. Signing and offline trust are contradictory and late.**
Evidence: M14's exit asks for "installers built offline" and a "valid and time-stamped" Authenticode signature (4.12). electron-builder ignores timestamp servers in offline mode ([electron.build](https://www.electron.build/docs/features/code-signing/code-signing-win)). Certificates are capped at 460 days since 1 March 2026 ([DigiCert](https://www.digicert.com/blog/understanding-the-new-code-signing-certificate-validity-change)), so an untimestamped signature expires with them. Disconnected Windows machines do not receive trusted roots automatically ([Microsoft](https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/configure-trusted-roots-disallowed-certificates)). The certificate is M14 question 1, yet a thin installer exists from M0. The unreleased electron-builder v27 replaces `win.signtoolOptions` with `win.sign`.
Fix: split the release job into an offline build and a networked sign-and-timestamp step on the token machine. Test install on a VM that has never been online. Document offline verification of `SHA256SUMS.asc`. Choose a public certificate or the organisation's own PKI. Pin electron-builder 26.
Land by: decision M0; first signed thin installer M1. Owner decision: yes.

**L13. High. No validation with representative users.**
Evidence: one line, "Expert review ... opinion", in `02-simulation-accuracy.md` section 2. No exit checklist in M10 to M14 holds a user task.
Fix: three scripted sessions on fictional data with a platoon leader or staff officer: after M6 (plan and products), M10 (simulate and umpire) and M12 (review). Findings go to `docs/validation/` and are triaged into the next milestone. Add them to those exit lists.
Land by: plan at M3. Owner decision: yes (who, when).

**L14. High. User documentation and training are one unsized task.**
Evidence: M14 task D1 and 9.2 (`docs/user/`, English and Greek). M14's 30 to 40 day estimate covers three other tracks. There is no in-app help. R7 F says the missing umpire piece is a written procedure.
Fix: each milestone exit adds a user-guide chapter built from its demo script, with screenshots from the e2e journey. Bundle the guide offline behind Help. Ship a fictional walkthrough scenario and the umpire procedure. Greek goes through the M14 XLIFF flow.
Land by: from M1, about one day per milestone. Owner decision: no.

**L15. High. Exchange between machines is undefined.**
Evidence: zip bundles exist for scenarios, tactics and runs, and M12 treats run folders from other machines as untrusted input. No plan defines a hand-off package, a rule for one scenario edited on two machines, or mixed app versions (`newer_schema` only refuses). Capability sets live inside each bundle (M3 3.1), and I found no command that applies one set across scenarios.
Fix: a parent content-hash pointer per save, to tell fast-forward from fork. "Export for hand-off" (scenario, sheets, chosen runs, notes, pack identity, marking). "Replace capability set in selected scenarios" with history lines.
Land by: lineage M3; hand-off M6; set replace M10. Owner decision: yes (scope).

**L16. High. The owner's data-entry workflow stops at import.**
Evidence: M10 4.9: `compile.ts` silently fills missing rows with equal weights marked placeholder. `source` is free text (M3 3.4).
Gap: the owner cannot see which cells a module needs or how complete a table is.
Fix: `tools captable template --module <id>` writes a blank CSV with every required row, column, unit and range. A completeness figure per module in the assumptions panel. An import diff preview. A source register (key, title, date, marking) referenced from `source`.
Land by: register and preview M3; templates M10. Owner decision: no.

**L17. Medium. Hardening is stacked in M14.**
Evidence: M14 holds installers, SBOM, security review, XLIFF, certification and soak beside the tactics library. The upgrade case covers M13 to M14 only (4.12). There is no offline update procedure and no in-app check of an installer file.
Fix: move the clean-install harness, SBOM and signing to M0 or M1 and run them at every milestone close. Add an upgrade chain from every released installer and a "verify update file" action.
Land by: M1. Owner decision: no.

**L18. Medium. Accessibility for field use.**
Evidence: "One dark theme" (design-system README). No display-scale or reduced-motion gate found.
Fix: a light, high-contrast theme through the existing token themes list. An e2e run at 150 % scale. An accessibility statement that gives the screen-reader scope for the map honestly.
Land by: tokens M0; statement M14. Owner decision: yes.

**L19. Medium. Content licensing and sources are incomplete.**
Evidence: `04-sources.md` stops at 9 December and has nothing for R6, R7 or M10 to M14 topics. R7's OGL v3.0, CC BY 3.0 and ODC-BY sources carry attribution duties if any text or data ships. Clip and report overlays (M12 4.10, 4.11) list no pack attribution line.
Fix: `docs/licences/content-register.md` for non-code content. Attribution on every map-bearing export. One appended sources file.
Land by: M6, M12. Owner decision: no.

**L20. Low. No resume journey for a long manual session.**
Evidence: a crashed run is `incomplete` (M9 2.6). Branching from it is possible (M12 7.2), but no flow or test resumes an umpire or red-cell session.
Fix: "Resume from last snapshot" on incomplete runs, with one property test.
Land by: M12. Owner decision: no.

## 3. No-regret improvements

- Put R7 in the repository and the shared sources table. Cost: minutes.
- Reserve at M8 the fields L2 to L4 need (pair engagement state, accumulated exposure, table parameter shape), even if unused until M10. Cost: under a day; avoids a format bump.
- Add a marking field to the scenario manifest at M3, before any export exists. Cost: hours.
- Write the user-guide chapter from each demo script as part of milestone close. Cost: a day per milestone.
- Sign and clean-install the thin installer from M1 on a never-online VM. Cost: 2 to 3 days once; removes the largest M14 unknown.
- Generate blank capability templates from module declarations. Cost: about a day at M10.
- Record the electron-builder major (26) and its signing option names in the M0 version table. Cost: minutes.
- Add M10 and M11 to the journey-overrun line in STATUS.md. Cost: minutes.
