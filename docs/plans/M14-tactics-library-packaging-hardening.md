# M14 Tactics library, packaging and hardening: technical plan

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Part** (shared decisions 2.20, `map-projects.md`): tactical, except packaging and hardening, which concern both. Where this plan says scenario bundle or `.scn`, it means the project file.

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M14). It describes software only. No engagement model, capability value or doctrine content is designed here; recorded tactics are planning command scripts, and every sample tactic shipped is flagged fictional.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from the research files (4-core cloud VM, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by measurement, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M8 plans are complete; their names, paths, formats and signatures are reused (M0 build, fuses, thin installer, `budgets.json`, hardware probe, diagnostics; M1 geodesy; M3 command store, bundle and canonical writers; M4 graphics and plan records; M5 routes; M6 doctrine pack and movement legs; M8 run manifest and `0006_runs`). The M9 to M13 plans are being written at the same time. What M14 needs from them is stated as an assumption, marked "(assumed, M12)" and so on at first use, and collected in section 13.2. Two of them matter most: M12's clip export, which M14 reuses for rendered video, and M13's batch runner and `0008_batch`, which the certification run and the soak exercise.

Abbreviations: ADR (architecture decision record), ASAR (Electron's application archive), CAT (computer-assisted translation), COA (course of action), CSP (content security policy), E8 (integer units of 10^-8 degree, WGS 84, M3), FSD (Feature-Sliced Design), FTS (SQLite full-text search, FTS5), HS (seconds from H-hour, M4), ICU (the ICU message format), IPC (inter-process communication), LOS (line of sight), NSIS (the Nullsoft installer used by electron-builder on Windows), RSS (resident set size), SBOM (software bill of materials), UTM (Universal Transverse Mercator), VM (virtual machine), XLIFF (XML Localization Interchange File Format).

---


**Foundation review additions (10 December 2026).** Owner decisions in `00-shared-decisions.md` sections 2.10, 2.11 and 6 add these items to this milestone. The plan's first reconcile task folds them into its headings, work breakdown and exit checklist:
- The residue inventory and purge test: journals, import mounts, caches, clipboard, print temporary files (shared decisions 2.10, sensitive data e).

## 1. Outcome and scope

### 1.1 Goal

The build plan's goal is kept: **reuse tactics across terrain and ship installers.** At the end of M14 a planner records a sequence of planning edits as a tactic, saves it with tags and an optional video, finds it again by English or Greek search, applies it to another area, reads a per-step re-validation report (kept, adjusted with distance, failed) and confirms it as one undoable change. The owner installs the signed release on a clean machine with no network, reads the certification report produced on that machine class, and receives the release documentation set, the SBOM and the security review.

M14 has three strands with almost no shared code. The plan treats them as three tracks with their own review stop each (section 12): **A** tactics library and video, **B** packaging, translation and hardening, **C** certification and soak.

### 1.2 In scope

| # | Item | Track | Source |
|---|---|---|---|
| 1 | Tactic schema v1: symbols, anchors, steps, predicates, media, run links; the tactic bundle (folder and zip) | A | WP 1; SIM-REC-01, -02 |
| 2 | Recorder: tap the M3 command stream, net script, symbolisation | A | WP 2; SIM-EDT-01, SIM-REC-01 |
| 3 | Anchor transform (two-point and feature-relative), exact integer rules, the `batch` command | A | WP 2; SIM-REC-02 |
| 4 | Re-validation on the target area: inside pack, passable, routes re-planned, times recomputed, declared predicates, deterministic spiral search, per-step report | A | WP 2; SIM-REC-03 |
| 5 | Versioning (revision chain), tags, search with Greek folding, migration `0009_tactics`, tactic indexer | A | WP 3; DB-30, DB-58 |
| 6 | Tactics library and battle drills page (with M6's drill templates, read-only) | A | WP 3 |
| 7 | Live video (map or whole window) with optional narration; rendered video from a linked run through M12's clip export; codec availability on both systems | A | WP 4; SIM-REC-04 to -06 |
| 8 | Installers: NSIS for Windows x64, AppImage and deb for Linux x64; fuses; signing; `kernels.wasm` inside ASAR; no auto-update; installer checks; clean offline machine install test | B | WP 5; STD-SEC-10, -11; WASM-40 |
| 9 | Translation workflow (XLIFF 2.0 round trip, glossary), missing-key and argument-parity checks, pseudo-locale with a clipped-text check | B | WP 6; STD-I18N, STD-TEST-16 |
| 10 | Catalogue hardening: weekly integrity job, backup rotation, "Rebuild index" in settings | B | DB-21, DB-22, DB-58 |
| 11 | Security review checklist and report; SBOM (CycloneDX 1.7) | B | STD-DEP-05, -07; STD-SEC |
| 12 | Final performance certification on the owner's hardware: every budget in `budgets.json` re-measured; the 8-hour soak with leak detection | C | WP 7; PA-1; PERF-BLD-07, -08; PERF-MSR |
| 13 | Release checklist and documentation set | B | Build plan rules; STD-REPO |

### 1.3 Out of scope

Networking of every kind, including sharing tactics or update checks. Automatic tactic suggestion or any claim about a tactic's merit: a tactic is a stored planning script, and its re-validation checks geometry, passability, timing and declared sight lines only. Engagement outcomes. Editing a recorded command script step by step (a tactic is re-recorded instead; section 13.3, question 6). A doctrine pack structure editor (M6 question 6 stays open). Macintosh builds. H.264 output unless the owner accepts the licence position (SIM-REC-05). Bit-for-bit reproducible installers (R4 12.3): reproducibility is claimed for `kernels.wasm` and packs; installers carry recorded hashes.

### 1.4 What M14 receives and hands on

| From | What M14 uses |
|---|---|
| M0 | `budgets.json`, `bench-result`, `pnpm bench:gate`, hardware probe and `probe:report`, build manifest, fuses and the two flavours, `release:check-fuses`, `release:smoke`, offline test in three layers, licence report and `THIRD-PARTY-NOTICES.txt`, diagnostics record and export, i18n with ICU and typed keys, the Playwright `mouse` and `touch` projects |
| M1 | `PackFrame`, `gridMmFromGeodetic`, `geodeticFromGridMm`, `gridConvergenceAt`, `trueFromGrid`, `gridFromTrue`, `det-math` `atan2`, `Bam32` |
| M2 | `TerrainService.lineOfSight`, `losBatch`, the five-class LOS result (PA-9) |
| M3 | `ScenarioCommand`, `ScenarioStore`, canonical writers (`canonCompact`, CPF-1), bundle store and guarded zip (`main/storage/bundle-store.ts`, `zip.ts`), `foldText`, `search_fts`, `resolveBanner`, glossary file `docs/glossary/el-terms.csv` |
| M4 | Plan records and commands (graphic, phase, row, task), `analysisFrameOf(doc)`, the graphic catalogue, the XML tokenizer `domain/exchange/xml.ts` |
| M5 | `RouteV3`, `route/*` commands, `MobilityService.planLeg`, `snapToCell`, `MOB-SNAP-V1` |
| M6 | Movement legs, positions, fire control elements, drill assignments and their commands; doctrine pack and `template` rows of kind `battle_drill`; `features/manage-doctrine-pack` |
| M7, M8 | Rehearsal page and the run manifest (`manifestDigest`), `run` table, `run_manifest` index |
| M9 to M13 | (assumed) budgets added to `budgets.json`; M12 clip export and codec probe; M13 batch runner and `0008_batch`. Section 13.2 |

M14 hands on the release itself: installers, `SHA256SUMS` and signature, SBOM, licence report, certification report, soak report, security review, documentation set, and the baselines `M14.<machine>.json`.

### 1.5 Changes against the build plan, and why

Nothing in the build plan's M14 section is dropped.

| # | Build plan text | This plan | Why |
|---|---|---|---|
| 1 | "Recorder and apply-to-map with re-validation (`app:features/record-tactic`)" | Two slices: `features/record-tactic` and `features/apply-tactic` | Each has its own reason to change and its own consumer (STD-FSD-03). The build plan's slice names are destinations |
| 2 | "Data and schema: Tactic v1, linked to runs" | Adds migration `0009_tactics` (R5 DDL), a tactic indexer, a `batch` scenario command, settings, a certification report, a soak report, XLIFF files | Shared decisions 3.6 and 3.9 item 3 (a database at M14); one undoable apply needs one command |
| 3 | "Golden: none new" | Two goldens are added: the canonical bytes of the sample tactic file, and the ordered dump of the catalogue after rebuilding a fixture library with tactics | A file format is new at M14 (STD-SCHEMA-01, STD-TEST-06); DB-21 asks for the rebuild golden |
| 4 | "Performance gate: every budget re-measured on the owner's hardware" | Kept, and made exact: the certification runs every entry of `budgets.json`, fails on a missing result, and is run on the installed release artefact, not the unpacked build | PA-1; PERF-MSR-09. An unpacked build hides installer effects on cold start (ASAR, code cache) |
| 5 | Soak "8-hour" | Kept; gated on the slope of resident memory after warm-up, not on an end value; the catalogue is included | PERF-BLD-08; DB-58 |
| 6 | Installers "for Windows and Linux" | NSIS (Windows x64), AppImage and deb (Linux x64). M0 question 8 asked the owner; this is the proposal | AppImage runs on any distribution with no install rights; deb gives a read-only install location, which is where Linux integrity rests (STD-SEC-10) |
| 7 | "Video capture" | Live capture by `MediaRecorder` in WebM (VP9 or VP8 with Opus narration); rendered video only through M12's exporter; H.264 off by default | SIM-REC-04, -05: H.264 depends on the operating system and is patented |
| 8 | "Translation checks and pseudo-locale" | Adds an XLIFF 2.0 export and import in `tools` for the translator and argument-parity checks for ICU messages | STD-I18N-01, -02; a CAT tool reads XLIFF |
| 9 | Size L | L, split into three tracks with a review stop each | Three unrelated strands (build plan) |

---

## 2. Architecture

### 2.1 Packages and what each gains

| Package | Gains at M14 | Must not |
|---|---|---|
| `domain` | `tactic/`: schema, recorder (net script and symbolisation), anchors and reference points, transform, instantiation into commands, pure validators, spiral order, report, bundle writer, tactic migrations; the `batch` command recipe; pseudo-locale transform of ICU messages (pure) | Read a clock, call `Math` outside det-math, import a database, the DOM or Node |
| `terrain` | `tactic/revalidate.ts`: the re-validation job over `TerrainService` (LOS, passability, route re-plan); `MobilityService.passable` (TypeScript over existing cost tiles; no new kernel) | Format for people |
| `sim` | Nothing new. Its budgets are re-measured | |
| `symbology` | Nothing new | |
| `app` | Pages, features and widgets of section 2.3; main-process tactic bundle store, capture writer, permission and display-media handlers, tactic indexer, migration `0009`, maintenance jobs; IPC channels of section 7.4 | Let the renderer name a path or see SQL |
| `tools` | `release/` (installer build, checks, SBOM, clean-install harness, signing hooks); `i18n/` (XLIFF export and import, checks, pseudo-locale build); `bench/certify.ts` and `bench/soak/` | Open the catalogue |

No crate changes. `kernels.wasm` ships unchanged from M8 (or later), inside the ASAR archive (WASM-53, shared decisions 3.8).

### 2.2 Processes and threads on a 4-core machine

| Thread | M14 work | Note |
|---|---|---|
| Renderer main | Recorder bookkeeping, apply preview overlay, library page, capture compositing (map canvas to recording canvas, once per animation frame) | Compositing is one `drawImage` and one banner blit per frame [E 1 to 2 ms at 1280 × 720] |
| Terrain workers (1 on 4 cores, 3 on 6; M0 5.2) | Re-validation LOS batches, spiral candidates, route re-plans | Class `interactive` for the visible report, `background` for idle pre-checks (M2 `JobClass`) |
| Chromium media threads | `MediaRecorder` encoding | Outside our threads; its CPU cost is measured (budget `app.frame.capturing`) |
| Main | Tactic bundle store, capture writer (`fs.write` of chunks), permission handlers | No encoding in main |
| Database worker (in main) | Tactic indexer, tag queries, weekly maintenance | One `BEGIN IMMEDIATE` per tactic file (DB-18) |
| Rendering worker for clips | (assumed, M12) | M14 starts it through M12's API only |

No new long-lived thread. The thread plan of shared decisions 3.5 holds.

### 2.3 Module map

```
packages/domain/src/
  schemas/tactic.ts                 TacticV1, TacticManifestV1, Symbol, Anchor, Step, Predicate, Media (schema sub-project)
  tactic/record.ts                  netScript(), symbolise(), recordTactic()
  tactic/recordable.ts              RECORDABLE table: command kind -> id fields, coordinate fields, angle fields, time fields
  tactic/anchor.ts                  referencePoint(graphic, frame), anchorFrame(), AnchorBinding
  tactic/transform.ts               makeTransform(), transformPoint(), transformAngle(), IDENTITY detection
  tactic/instantiate.ts             bind symbols, allocate ids from target nextId, produce ScenarioCommand[]
  tactic/validate.ts                pure checks: inside pack extent, time origin, symbol compatibility
  tactic/spiral.ts                  SPIRAL-V1 candidate order (deterministic)
  tactic/report.ts                  ApplyReport model and status rules
  tactic/bundle.ts                  TacticDoc <-> files; manifest; contentHash
  tactic/migrations/index.ts        [] at v1 (explicit list, STD-SCHEMA-02)
  commands/recipes/batch.ts         the `batch` recipe
  i18n/pseudo.ts                    pseudoMessage(icuText): ICU-aware pseudo-localisation (pure; used by tools)
packages/terrain/src/
  tactic/revalidate.ts              revalidate(): TerrainJob<RevalidationResult>
  mobility/passable.ts              MobilityService.passable() over cost tiles
packages/app/src/
  main/storage/tactic-store.ts      folder and zip read, atomic save, media mount (reuses bundle-store.ts and zip.ts)
  main/storage/indexers/tactic-indexer.ts
  main/storage/migrations/0009_tactics.sql
  main/storage/maintenance.ts       weekly integrity, backup rotation, rebuild on request
  main/capture/capture-writer.ts    temp file per capture, chunk append, finalise (remux), discard
  main/capture/permissions.ts       media permission for narration; display-media handler (own window only)
  main/protocol/roots.ts            + roots `~tactic/<mountId>` and `~capture/<captureId>`
  ipc-contract/tactic.ts  capture.ts  maintenance.ts
  renderer/pages/tactics-library/   page: list, filters, detail, drill templates
  renderer/widgets/tactic-card/     card with name, tags, revision, anchors, media badge
  renderer/widgets/apply-report/    per-step report table and map overlay
  renderer/features/record-tactic/  start, stop, save dialog (name, tags, anchors, predicates)
  renderer/features/apply-tactic/   choose target COA, bind symbols and anchors, preview, confirm
  renderer/features/capture-video/  live capture controls, narration toggle, rendered video request
  renderer/features/manage-doctrine-pack/   moved from pages/plan (M6 section 2.2 note): second consumer is the library page
  renderer/entities/tactic/         tactic-store (open tactic document, selection), selectors
  renderer/shared/i18n/             + pseudo-locale loader (end-to-end flavour only)
packages/tools/src/
  release/builder-config.ts  check-installer.ts  sbom.ts  sums.ts  sign-windows.ts  sign-linux.ts
  release/clean-install/run.ts  windows.ps1  linux.sh
  i18n/export-xliff.ts  import-xliff.ts  check.ts  build-pseudo.ts
  bench/certify.ts  bench/certify-report.ts
  bench/soak/script.ts  sampler.ts  analyse.ts
packages/app/e2e/specs/  tactic-record-apply.spec.ts  tactics-library.spec.ts  capture.spec.ts  pseudo-locale.spec.ts
packages/app/e2e/soak/   soak.spec.ts (not in pull-request CI)
```

All indexers live in `main/storage/indexers/` (the name M1, M2, M8 and later plans use; M3, M4 and M6 were aligned to it in the reconcile pass of 10 December 2026).

### 2.4 Ports

| Port | Defined in | Adapters | Why |
|---|---|---|---|
| `TacticRepository` | `domain/src/tactic/bundle.ts` | IPC adapter in `shared/api`; file adapter in `tools` tests | Same shape as M3's `ScenarioRepository`; `domain` knows no file system |
| `TerrainOracle` | `domain/src/tactic/validate.ts` | `terrain/tactic/revalidate.ts` over `TerrainService`; an in-memory oracle in tests | The report logic is pure and tested without terrain |
| `ClipExporter` | (assumed, M12) `features/export-review` | M12's implementation | M14 calls it, never re-implements it |
| `MediaSink` | `features/capture-video/model/sink.ts` | IPC chunk writer; memory sink in component tests | Capture never builds a `Blob` URL (section 11) |
| `SqlDriver`, `Settings`, `Hasher` | M0 | unchanged | |

### 2.5 Data flow

**Record.** The planner presses "Record tactic". `record-tactic` takes `store.historyMark()` and the document at that revision (structural sharing makes this free). The planner works as usual. On "Stop", the feature asks `store.historySince(mark)` for the commands still applied above the mark (undone work is gone, coalesced drags are one command), and `recordTactic(doc0, commands, options)` returns a `TacticDoc` draft: symbols, anchors proposed from the graphics the script touched, steps, and a list of excluded commands with reasons. The save dialog names the tactic, adds tags, confirms anchors, and optionally declares predicates. Main writes the bundle atomically (M3 save rule) and the indexer adds it to the catalogue.

**Apply.** The planner picks a tactic in the library, opens the target scenario and COA, binds unit symbols (drag or long-press on the order of battle) and anchors (tap two points, or pick target graphics for feature anchors), and sets the time origin (default: the target H-hour). `instantiate` produces proposed commands; `revalidate` checks them on the target terrain and returns a report; the map shows kept steps solid, adjusted ones with a displacement arrow, failed ones in the failure colour and pattern. On "Apply", one `batch` command goes through `store.dispatch`: one undo entry, one journal line, normal validation.

**Capture.** Live: `capture-video` builds a `MediaStream` from the recording canvas (or from the own-window display source), adds the microphone track if narration is on, and pipes `MediaRecorder` chunks to main every second over `capture:chunk`. On stop, main finalises the file (duration and cues written) under `~capture/<id>/`, the preview plays from `app://`, and "Attach" moves it into the tactic's `media/` folder by SHA-256 name. Rendered: the feature calls `ClipExporter.render` (assumed, M12) for a linked run; the output joins `media/` the same way.

**Release.** `pnpm release` builds both flavours, runs the installer checks, writes `SHA256SUMS`, the SBOM and the licence report, and hands the artefacts to the signing job (hardware token, never in pull-request CI). The clean-install harness installs each artefact on a snapshot VM with no network adapter and runs the smoke and certification-entry specs.

**Certification.** On the owner's machine: `pnpm tools certify --artefact <installed path>` runs the hardware probe, then every budget case against the installed app (end-to-end flavour for Playwright, section 4.10), writes `certification-report.json` and its Markdown, and the soak runs for 8 hours with a sampler.

---

## 3. Data design

Every file has `kind` and an integer `schemaVersion` (STD-SCHEMA-01). Digested files are canonical (M3 section 3.1: compact form for hashing, CPF-1 on disk), integers only, no time stamp, path, host name or locale-formatted number (SIM-LOG-10). Each format gets a page in `docs/formats/`.

### 3.1 Tactic bundle v1

A tactic is a folder `<name>.tactic/` or a zip `<name>.tacticz` with the same entries, written and read by the M3 bundle machinery (`bundle-store.ts`, guarded `zip.ts`).

| Path | Class | Content |
|---|---|---|
| `manifest.json` | manifest | `kind: 'tactic-manifest'`, uid, revision, supersedes, file list with bytes and SHA-256, `contentHash`, `summary` (everything the indexer needs, section 3.5) |
| `script.json` | content | `TacticScriptV1`: source, anchoring, symbols, steps, predicates. The replayable part |
| `about.json` | descriptive | `TacticAboutV1`: name, description, tags, category, drill link, echelon, side, `fictional` |
| `attachments.json` | descriptive | `TacticAttachmentsV1`: media list and run links |
| `media/<sha256>.webm` | media | Video files, named by the SHA-256 of their bytes |
| `meta.json` | advisory | App version and wall-clock save time; not in the manifest, under no hash (M3 rule) |

`contentHash` is SHA-256 over the compact canonical form of `[["script.json", sha256hex]]`. Only the script defines a tactic's identity: renaming, retagging or attaching a video rewrites `about.json` or `attachments.json` and the manifest, keeps `contentHash`, and does not create a revision. Changing the script (re-recording, re-anchoring, editing predicates) writes a new revision: `revision + 1`, `supersedes` = the old `contentHash`, same `uid`. Descriptive files are listed in the manifest with their own SHA-256, so a torn save is detected.

The zip writer sorts entries, uses the fixed 1980 entry time, deflates JSON and **stores** media (already compressed). Limits on read (STD-SEC-09): at most 16 entries, JSON files 8 MiB each, `script.json` at most 400 steps, media at most 8 files of at most 1 GiB, total unpacked 4 GiB, no entry outside the root, no symbolic link.

### 3.2 Schemas (Zod sketches, `domain/src/schemas/tactic.ts`)

Strict objects in the schema sub-project; `.describe()` texts omitted for space (STD-CMT-21). `LatLonE8`, `UserText`, `Localised`, `AsciiKey`, `Hex32`, `Hex64`, `Echelon`, `Side`, `GraphicTypeKey`, `HS` are M3 and M4 names.

```ts
/** A symbol stands for an id that only exists once the tactic is applied. */
export const Sym = z.string().regex(/^\$(u|c|g|p|r|x|n)[1-9][0-9]{0,3}$/);
//   $u unit to bind   $c the target COA   $g existing graphic   $p existing phase   $r existing matrix row
//   $x existing exposure set (optional)   $n a record the tactic creates (id allocated on apply)
export const EntitySym = z.string().regex(/^\$u[1-9][0-9]{0,3}#[0-9]{1,3}$/);   // entity k of a bound unit, in its order
export const SymRef = z.union([Sym, EntitySym]);

export const FrameV1 = z.strictObject({                     // M1 PackFrame of the source's analysis frame (M4 4.2)
  utmZone: z.int().min(1).max(60), south: z.boolean(),
  originEastingM: z.int(), originNorthingM: z.int(),
});

export const AnchorV1 = z.strictObject({
  ordinal: z.int().min(0).max(15),                          // 0 = origin, 1 = axis, 2.. = feature anchors
  role: z.enum(['origin', 'axis', 'feature']),
  featureKind: GraphicTypeKey.nullable(),                   // graphic type the anchor must be bound to, or null for a free point
  srcGraphic: Sym.nullable(),                               // '$g2' when the source point came from a graphic
  refRule: z.enum(['point', 'line-midpoint', 'area-centroid']),   // section 4.4
  srcE8: LatLonE8,                                          // reference point in the source scenario
  label: UserText(40),
});
export const AnchoringV1 = z.strictObject({
  method: z.enum(['two_point', 'feature_relative']),
  anchors: z.array(AnchorV1).min(2).max(16),                // INVARIANT: ordinals are 0..n-1; 0 is 'origin', 1 is 'axis'
});

export const UnitNeedV1 = z.strictObject({
  sym: Sym, label: UserText(60), echelon: Echelon, side: Side,
  resolution: z.enum(['entities', 'aggregate']),
  entityTypeKeys: z.array(AsciiKey).max(256),               // the source unit's entity types in entity order
});
export const BoundNeedV1 = z.strictObject({
  sym: Sym, kind: z.enum(['coa', 'graphic', 'phase', 'row', 'exposure-set']),
  graphicType: GraphicTypeKey.nullable(), label: UserText(80),
  optional: z.boolean(),                                    // unbound optional refs degrade their steps (section 4.6)
});

export const StepV1 = z.strictObject({
  i: z.int().min(0).max(399),                               // INVARIANT: equals the array index
  anchor: z.int().min(0).max(15),                           // the anchor whose point is this step's origin (always 0 for two_point)
  kind: RecordableKind,                                     // z.enum over the keys of RECORDABLE (section 3.3)
  cmd: TemplatePayload,                                     // the command payload: ids as SymRef, positions as source E8,
                                                            // UTC times as seconds from the time origin (`relS`)
  creates: z.array(Sym).max(64),                            // $n symbols in the order the command allocates ids
});

const PointRef = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('record'), sym: SymRef, vertex: z.int().min(0).max(999) }),
  z.strictObject({ kind: z.literal('anchor'), ordinal: z.int().min(0).max(15) }),
]);
export const PredicateV1 = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('los'), id: z.int().min(1).max(32), label: UserText(120),
    from: PointRef, to: PointRef, observerHeightCm: z.int().min(0).max(10_000), targetHeightCm: z.int().min(0).max(10_000),
    accept: z.enum(['visible', 'visible-or-marginal']) }),             // PA-9 classes
  z.strictObject({ kind: z.literal('max-distance'), id: z.int().min(1).max(32), label: UserText(120),
    a: PointRef, b: PointRef, maxMm: z.int().min(1).max(50_000_000) }),
  z.strictObject({ kind: z.literal('route-time-max'), id: z.int().min(1).max(32), label: UserText(120),
    route: Sym, maxS: z.int().min(1).max(172_800) }),                  // compared with the re-planned nominal time
]);

export const TacticScriptV1 = z.strictObject({
  kind: z.literal('tactic-script'), schemaVersion: z.literal(1),
  commandSet: z.int().min(1),                               // version of the RECORDABLE table the steps follow
  source: z.strictObject({
    scenarioUid: Hex32, scenarioContentHash: Hex64,         // pinned (SIM-EDT-03): "unit 17" cannot silently rebind
    scenarioVersion: z.int().min(4),                        // document version the payloads follow (4 or 5)
    pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }).nullable(),
    frame: FrameV1,
    timeOrigin: z.enum(['h-hour', 'first-leg']),            // section 4.5
  }),
  anchoring: AnchoringV1,
  units: z.array(UnitNeedV1).max(64), bound: z.array(BoundNeedV1).max(64),
  steps: z.array(StepV1).min(1).max(400),
  predicates: z.array(PredicateV1).max(32),
});

export const TacticAboutV1 = z.strictObject({
  kind: z.literal('tactic-about'), schemaVersion: z.literal(1),
  name: UserText(120), description: UserText(4000),
  tags: z.array(UserText(40)).max(16),                      // INVARIANT: unique after foldText; stored in first-seen order
  category: z.enum(['tactic', 'battle_drill']),
  drill: z.strictObject({ id: z.string().regex(/^drill\.[a-z0-9.-]+$/), version: z.int().min(1) }).nullable(),
  echelon: Echelon.nullable(), side: z.enum(['friendly', 'enemy']), fictional: z.boolean(),
});

export const MediaV1 = z.strictObject({
  sha256: Hex64, bytes: z.int().min(1).max(1_073_741_824),
  kind: z.enum(['live-map', 'live-window', 'rendered']),
  video: z.enum(['vp9', 'vp8', 'av1']), audio: z.enum(['opus']).nullable(),
  widthPx: z.int().min(160).max(3840), heightPx: z.int().min(120).max(2160), fps: z.int().min(1).max(60),
  durationMs: z.int().min(1).max(14_400_000),               // at most 4 hours
  sourceRun: Hex64.nullable(),                              // manifest digest of the run a rendered clip shows
  banner: z.string().max(200),                              // the resolved banner text burned into every frame (M3 resolveBanner)
  label: UserText(120),
});
export const TacticAttachmentsV1 = z.strictObject({
  kind: z.literal('tactic-attachments'), schemaVersion: z.literal(1),
  media: z.array(MediaV1).max(8),
  runs: z.array(z.strictObject({ manifestDigest: Hex64, role: z.enum(['recorded_from', 'example']),
                                 label: UserText(120) })).max(32),
});
```

`TemplatePayload` is not hand-written: `templateSchemaFor(kind)` derives it from the command's own Zod schema by replacing each id field named in `RECORDABLE` with `SymRef` and each UTC field with a `relS` integer. A test asserts that every id-branded field of every recordable command is covered, so a later command change cannot leak a raw id into a tactic.

### 3.3 Recordable commands (`domain/src/tactic/recordable.ts`, `commandSet` 1)

| Kind | Ids that become symbols | Coordinates transformed | Angles | Times |
|---|---|---|---|---|
| `entity/place` | entity ids to `$uN#k` | each position | | |
| `unit/place-aggregate` | unit | position | `hdg` (grid Bam16) | |
| `graphic/add`, `graphic/set-geometry`, `graphic/update` | graphic (created or bound), `coa` | `points` | `an` (true Bam16, section 4.3) | |
| `phase/add`, `phase/update` | phase, coa | | | HS kept |
| `row/add` | row, coa, unit | | | |
| `task/add`, `task/update`, `task/move` | task, coa, row, phase, graphics | | | HS kept |
| `dp/add`, `dp/update`, `branch/add` | dp, branch, coa, phase; trigger operands (unit, graphic, phase) | `pos` | | HS kept |
| `route/add`, `route/update`, `route/set-waypoints` | route, waypoints, exposure set (`$x`, optional) | waypoint positions | | |
| `leg/add`, `leg/update` | leg, coa, unit, route, phase | | | `startUtcS`, `endUtcS` to `relS` |
| `position/add`, `position/update` | position, coa, holder, trps, fpl | `posE8` | sector `left`, `right` (grid Bam32) | |
| `fce/add`, `fce/update` | element, coa, owner unit, position | geometry | | `activeFrom`, `activeTo` to `relS` |
| `drill/assign` | assignment, coa, unit | | | |
| `taskorg/set-rows` | units, tasks | | | |

**Never recorded** (listed in the recording summary as excluded, with the reason code): `route/set-result` (`recomputed`: routes are re-planned on apply, never copied vertex by vertex, SIM-REC-03); `product/record` (`derived`); structure and data commands (`force/add-subtree`, `unit/*` other than placing, `entity/add`, `entity/delete`, `entity-type/*`, `captable/*`, `coa/*`, `plan/update`, `mobility/*`, `movement-type/*`, `observer/*`, `exposure-set/*`, `workflow/*`, `timeplan/*`, `mission/*`, `analysis/*`; code `not-recordable`); any delete of a record that existed before the mark (`deletes-existing`). A delete of a record the script itself created is compacted away together with the steps that only touched it (section 4.1).

### 3.4 Media files

Media are WebM: VP9 or VP8 video (AV1 only for rendered clips if M12 enables it), Opus audio for narration. A live file is finalised before it is attached: `MediaRecorder` writes WebM with no duration and no cue index, which makes seeking slow; `capture-writer.ts` rewrites the segment header with the duration and appends a cue index (section 4.8). Files are named by the SHA-256 of their final bytes. Before playback, the main process checks the EBML magic `1A 45 DF A3`, the DocType `webm`, and that every track's codec id is one of `V_VP9`, `V_VP8`, `V_AV1`, `A_OPUS`; anything else is refused with `media.rejected` (section 11). Video bytes are never under a golden hash (SIM-REC-06).

### 3.5 Catalogue: migration `0009_tactics`

R5's DDL, unchanged except the header comment; `PRAGMA user_version` becomes 9.

```sql
-- 0009_tactics (M14). See tech-plans/M14-tactics-library-packaging-hardening.md section 3.5 and R5 DB-58.
-- Every row is rebuildable from the tactic's manifest.json (DB-03). Tags come from the documents themselves.
CREATE TABLE tactic (                     -- [I] source of truth: the tactic file (tactic v1)
  item_pk         INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('tactic','battle_drill')),
  revision        INTEGER NOT NULL CHECK (revision >= 1),
  supersedes_hash BLOB CHECK (supersedes_hash IS NULL OR length(supersedes_hash) = 32),   -- previous revision
  echelon         TEXT,
  anchor_method   TEXT NOT NULL CHECK (anchor_method IN ('two_point','feature_relative')),
  n_steps         INTEGER NOT NULL,
  n_symbols       INTEGER NOT NULL,       -- units the tactic needs bound when applied
  n_predicates    INTEGER NOT NULL DEFAULT 0,
  source_scenario_hash BLOB CHECK (source_scenario_hash IS NULL OR length(source_scenario_hash) = 32)
) STRICT;
CREATE INDEX tactic_supersedes ON tactic(supersedes_hash) WHERE supersedes_hash IS NOT NULL;

CREATE TABLE tag (                        -- [I]
  tag_pk INTEGER PRIMARY KEY,
  tag    TEXT NOT NULL,                   -- as written
  folded TEXT NOT NULL UNIQUE             -- folded as for search (DB-30)
) STRICT;

CREATE TABLE item_tag (                   -- [I] tags come from the documents themselves
  item_pk INTEGER NOT NULL REFERENCES item(item_pk) ON DELETE CASCADE,
  tag_pk  INTEGER NOT NULL REFERENCES tag(tag_pk) ON DELETE CASCADE,
  PRIMARY KEY (item_pk, tag_pk)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_tag_tag ON item_tag(tag_pk, item_pk);

CREATE TABLE tactic_anchor (              -- [I]
  item_pk      INTEGER NOT NULL REFERENCES tactic(item_pk) ON DELETE CASCADE,
  ordinal      INTEGER NOT NULL,
  role         TEXT    NOT NULL,          -- 'origin', 'axis', or the control measure a step is relative to
  feature_kind TEXT,                      -- 'objective', 'phase_line', 'support_position' ...
  label        TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (item_pk, ordinal)
) STRICT, WITHOUT ROWID;

CREATE TABLE tactic_run (                 -- [I] runs a tactic was recorded from or demonstrated in
  item_pk         INTEGER NOT NULL REFERENCES tactic(item_pk) ON DELETE CASCADE,
  manifest_digest BLOB    NOT NULL CHECK (length(manifest_digest) IN (16,32)),   -- joins to run.manifest_digest
  role            TEXT    NOT NULL CHECK (role IN ('recorded_from','example')),
  PRIMARY KEY (item_pk, manifest_digest)
) STRICT, WITHOUT ROWID;
```

M8 fixed run digests at 32 bytes, so the indexer writes only 32-byte digests; the `IN (16,32)` check is R5's and stays, because a migration is never edited after release (DB-39). `tag` rows that no item uses any longer are deleted by the indexer in the same transaction (`DELETE FROM tag WHERE NOT EXISTS (SELECT 1 FROM item_tag WHERE item_tag.tag_pk = tag.tag_pk)`), so the tag list never shows a dead tag.

**Tactic indexer, version 1** (`main/storage/indexers/tactic-indexer.ts`). Reads `manifest.json` only (DB-03). One `BEGIN IMMEDIATE` per file (DB-18): `item` (kind `tactic`, uid, `content_hash` = `contentHash`, name, `sort_name` = `foldText(name)`, description, extent of the source anchors as `*_e7`), `tactic`, `tactic_anchor` (one row per anchor), `tag` and `item_tag`, `tactic_run`, and `search_fts` at rowid `item_pk * 2` with folded `title` = name, `body` = description plus anchor and unit labels, `tags` = folded tags joined by spaces (M0 convention). A manifest that fails its schema gets an `index_problem` row; a newer schema version gets status `newer_schema` (DB-41). `index_state` records `tactic` at version 1. M6's drill templates stay `template` rows of kind `battle_drill`; the library reads them, M14 does not copy them.

**Named queries** (DB-44, constant SQL, typed rows):

| Query | SQL shape | Index |
|---|---|---|
| `tactic.listLatest(order, cursor, limit ≤ 50)` | `item` join `tactic` where `kind = 'tactic'` and `NOT EXISTS (SELECT 1 FROM tactic t2 WHERE t2.supersedes_hash = item.content_hash)` | `item_kind_recent` or `item_kind_name`; `tactic_supersedes` for the probe |
| `tactic.byTags(tagPks[1..8])` | `SELECT item_pk FROM item_tag WHERE tag_pk IN (…) GROUP BY item_pk HAVING count(*) = :n` | `item_tag_tag`, covering (DB-33 query 19 generalised) |
| `tactic.revisions(uid)` | items with that uid, by `revision DESC` | `item_uid` |
| `tactic.byRun(manifestDigest)` | `tactic_run` scan by digest | primary key order; rows are few (at most 32 per tactic) |
| `tag.list(prefixFolded, limit)` | `tag` with use counts, `folded >= :p AND folded < :p || x'ff'` (a fixed SQL text, the prefix bound as a parameter) | `tag.folded` unique index |
| `catalogue:search` (M3) | unchanged, `kinds` includes `tactic` | `search_fts` |

Two revisions that both name the same `supersedes` (a fork after copying a file) are both "latest"; the card shows a "diverged" badge, and nothing merges them.

**Maintenance** (`main/storage/maintenance.ts`; DB-21, DB-22). Weekly, when idle (no run, batch, capture or apply in progress, and five minutes without input): `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, `INSERT INTO search_fts(search_fts) VALUES('integrity-check')`, then `VACUUM INTO '<userData>/catalogue/backup/catalogue-<n>.db'` from a maintenance connection; three backups are kept. Results go to `meta.last_quick_check_ms`, `meta.last_backup_ms` and one `catalogue.maintenance` diagnostics record. "Rebuild index" in settings runs the DB-21 rebuild into `catalogue.next.db` and swaps on success; class L rows are copied.

### 3.6 Certification and soak reports

```ts
// domain/src/schemas/certification.ts
export const CertResult = z.strictObject({
  budgetId: z.string(), stat: PerfBudget.shape.stat, unit: z.string(), gate: PerfBudget.shape.gate,
  budget: z.number().nullable(), compare: PerfBudget.shape.compare, since: z.string(),
  value: z.number().nullable(), baseline: z.number().nullable(),
  verdict: z.enum(['pass', 'fail', 'recorded', 'missing', 'not-applicable']),   // not-applicable: GPU budgets without a usable adapter
  note: z.string().max(400),
});
export const CertificationReportV1 = z.strictObject({
  kind: z.literal('certification-report'), schemaVersion: z.literal(1),
  appVersion: z.string(), commit: z.string(),
  artefacts: z.array(z.strictObject({ file: z.string(), sha256: Sha256Hex, flavour: z.enum(['release', 'e2e']) })),
  hardwareProfile: HardwareProfile,                          // embedded copy (M0 3.1)
  budgetsFileSha256: Sha256Hex, startedAtMs: EpochMs, finishedAtMs: EpochMs,
  kernelSet: z.enum(['wasm', 'ts']), kernelSelfTest: z.enum(['pass', 'fallback']),
  gpu: z.strictObject({ probe: GpuProbe, selfTest: z.enum(['pass', 'fail', 'not-run']) }),   // GPU-03; M5 gpu.selftest
  results: z.array(CertResult),
  totals: z.strictObject({ pass: z.int(), fail: z.int(), recorded: z.int(), missing: z.int(), notApplicable: z.int() }),
  soakReportSha256: Sha256Hex.nullable(),
  verdict: z.enum(['certified', 'not-certified']),           // certified: fail = 0, missing = 0, soak passed
});

// domain/src/schemas/soak.ts: one line of soak-samples.jsonl, every 60 s
export const SoakSampleV1 = z.strictObject({
  tS: z.int(), cycle: z.int(), step: SoakStep,               // closed union of the script's steps (section 4.11)
  procs: z.array(z.strictObject({ type: z.string().max(20), pidHash: z.int(),     // never a raw pid in a shared file
    workingSetKb: z.int(), privateKb: z.int(), handles: z.int().nullable() })),
  uaMemoryBytes: z.int().nullable(),                         // performance.measureUserAgentSpecificMemory()
  ledgerBytes: z.int(), gpuObjects: z.int(),                 // PERF-BLD-05 ledger; our GPU object registry (PERF-BLD-07)
  frameP95Ms: z.number().nullable(), tickP95Ms: z.number().nullable(),
  dbBytes: z.int(), walBytes: z.int(), diagErrors: z.int(),
});
export const SoakReportV1 = z.strictObject({
  kind: z.literal('soak-report'), schemaVersion: z.literal(1),
  durationS: z.int(), cycles: z.int(), warmupS: z.int(), samplesSha256: Sha256Hex,
  slopes: z.array(z.strictObject({ series: z.string(), perHour: z.number(), r2: z.number(), limit: z.number().nullable(),
                                   verdict: z.enum(['pass', 'fail', 'recorded']) })),
  frame: z.strictObject({ firstHourP95Ms: z.number(), lastHourP95Ms: z.number() }),
  heapGrowth: z.array(z.strictObject({ constructorName: z.string().max(80), counts: z.tuple([z.int(), z.int(), z.int()]) })).max(50),
  catalogue: z.strictObject({ quickCheck: z.enum(['ok', 'failed']), walMaxBytes: z.int(), dbGrowthBytes: z.int() }),
  crashes: z.int(), diagErrors: z.int(),
  verdict: z.enum(['pass', 'fail']),
});
```

Both reports hold sizes, times, counts and hardware names only (STD-LOG-02). `certify-report.ts` renders each as Markdown with one row per budget id, grouped by milestone (`since`).

### 3.7 Installer configuration and release artefacts

`packages/app/electron-builder.config.ts` (created at M0 task T17) is completed. Option names below follow electron-builder 26.18.0; any name not confirmed in M0's spike S-17 is settled at task B1 [U].

```ts
export default {
  appId: OWNER.appId, productName: OWNER.productName,            // M0 open question 1
  asar: true, asarUnpack: [],                                    // nothing unpacked: kernels.wasm stays inside (WASM-53); GDAL lies beside it in extraResources (M02-T27)
  electronFuses: RELEASE_FUSES,                                  // STD-SEC-10; e2e flavour flips nodeCliInspect only
  publish: null,                                                 // no update feed (STD-SEC-04)
  npmRebuild: false, nodeGypRebuild: false, buildDependenciesFromSource: false,   // no native module ships (DB-56)
  electronDist: MIRRORED_ELECTRON_DIR,                           // offline build (STD-DEP-02)
  files: ['out/**', 'build-manifest.json', 'THIRD-PARTY-NOTICES.txt', '!**/*.map', '!**/*.node'],
  win:   { target: [{ target: 'nsis', arch: ['x64'] }], signtoolOptions: { sign: 'tools/release/sign-windows.js' } },
  nsis:  { oneClick: false, perMachine: false, allowElevation: true, allowToChangeInstallationDirectory: true,
           deleteAppDataOnUninstall: false },                    // the user's library and catalogue survive an uninstall
  linux: { target: [{ target: 'AppImage', arch: ['x64'] }], category: 'Utility' },   // the deb is ours, by dpkg-deb (ADR-0055)
  afterPack: 'tools/release/after-pack.js',                      // fuse read-back; @electron/fuses fallback (M0 S-17)
};
```

```
release/<version>/
  <Product>-<version>-win-x64.exe            Authenticode-signed NSIS installer
  <Product>-<version>-linux-x86_64.AppImage
  <product>_<version>_amd64.deb
  SHA256SUMS  SHA256SUMS.asc                 sums of every file here; detached OpenPGP signature (STD-SEC-11)
  sbom.cdx.json  THIRD-PARTY-NOTICES.txt  licence-report.json
  build-manifest.json                        copy of the one inside the archive (M0 3.4)
  certification-report.<machine>.json .md    soak-report.<machine>.json
  release-notes.en.md  release-notes.el.md   "ASAR integrity is not checked on Linux" stated (STD-SEC-10)
```

### 3.8 SBOM

`tools/release/sbom.ts` writes CycloneDX 1.7 JSON (STD-DEP-05). `metadata.component` is the app (version, commit, `kernels.wasm` hash as a property). `components`: every npm package that ends up in the ASAR (purl `pkg:npm/<name>@<version>`, the lockfile's integrity hash, licence from the licence report); Electron, Chromium and Node as components with their versions from the build manifest; our own crates as one component `kernels.wasm` with its SHA-256 (shipped crates have zero dependencies, M0 11.4); data files that ship (fonts, the WMM coefficients, the sample doctrine pack and sample tactics, the sample terrain pack if M1 ships one) as `data` components with licence and hash. `dependencies` mirrors the production graph. The generator reads both documents of pnpm's lockfile (STD-DEP-05 pitfall) and cross-checks the result against the ASAR: every `package.json` found inside the archive must appear in the SBOM, and every SBOM npm component must be inside the archive. A Zod schema of the emitted subset validates the file offline; a networked, non-blocking job also runs the official CycloneDX validator.

### 3.9 Translation files

The source of truth stays `shared/i18n/locales/<locale>/<namespace>.json` (M0 3.11). Two files are added per locale:

- `locales/el/.source-hashes.json`: for each key, the first 16 hex digits of SHA-256 of the English text the Greek was translated from. When the English changes, the Greek is **stale** and the check fails until it is re-translated or confirmed.
- `locales/en/.notes.json` (optional per key): a note for the translator (where the string appears, what each argument holds).

**XLIFF 2.0 exchange.** `pnpm tools i18n:export el` writes `i18n-exchange/el.xlf`: one `<file id="<namespace>">` per namespace, one `<unit id="<key>">` per key with `<notes>` from `.notes.json` and the argument list, and one `<segment state="initial|translated|reviewed|final">` holding the English ICU text as `<source>` and the Greek as `<target>`. ICU syntax is passed through as text: CAT tools see `{count, plural, one {…} other {…}}` and the notes explain it. `pnpm tools i18n:import <file>` reads with M4's tokenizer (`domain/exchange/xml.ts`, DOCTYPE rejected), runs every check of section 4.9 on the incoming targets, and writes canonical JSON (keys sorted) plus updated source hashes. Doctrinal terms are taken from `docs/glossary/el-terms.csv` (M3); the import reports any provisional term in a target.

**Pseudo-locale `en-XA`.** Generated at build time into the end-to-end flavour only, from `en`, by `pnpm tools i18n:build-pseudo` (section 4.9). It never ships in the release flavour.

### 3.10 Settings and diagnostics events added

```ts
'tactic.apply.scale':            z.enum(['locked', 'free']),          // default 'locked' (SIM-REC-02)
'tactic.apply.searchRadiusM':    z.int().min(0).max(500),             // default 100; 0 = no spiral search
'capture.source':                z.enum(['map', 'window']),           // default 'map'
'capture.preset':                z.enum(['720p30', '1080p30', '720p15']),   // default '720p30'
'capture.codec':                 z.enum(['auto', 'vp9', 'vp8']),      // default 'auto' (section 4.8)
'capture.narration.default':     z.boolean(),                         // default false
'catalogue.maintenance.weekly':  z.boolean(),                         // default true
```

Diagnostics events (closed union, M0 3.5) with their allowed keys: `tactic.recorded` (`steps`, `excluded`), `tactic.applied` (`steps`, `kept`, `adjusted`, `failed`, `ms`), `tactic.indexed` (`ms`), `capture.started` (`codec`, `preset`, `source`, `narration`), `capture.finished` (`bytes`, `durationMs`, `chunks`), `capture.failed` (`code`), `media.rejected` (`code`), `catalogue.maintenance` (`check`, `result`, `ms`), `soak.sample` (end-to-end flavour only). No name, tag, path or coordinate is logged.

### 3.11 Versions

| Axis | Before M14 | After M14 |
|---|---|---|
| Tactic manifest, script, about, attachments | | 1 each |
| `commandSet` (RECORDABLE table) | | 1; bumped when a recordable command's payload changes, with a tactic migration |
| Scenario document | 5 (M11, assumed) | 5; `batch` adds a command kind, not a file change |
| Catalogue `user_version` | 8 (M13, assumed) | 9 |
| Tactic indexer | | 1 |
| Certification report, soak report | | 1 each |
| `budgets.json` | 1 | 1 (format unchanged; M14 adds entries) |

A tactic recorded against scenario version 4 applies to a version 5 scenario: `scenarioVersion` tells the instantiator which payload shapes the steps follow, and `domain/src/tactic/migrations/` holds forward-only payload migrations (an empty list at v1). A tactic whose `commandSet` is newer than the app's opens read-only with status `newer_schema`.

---

## 4. Algorithms and kernels

No Rust kernel is added: nothing in M14 is on the kernel language table (shared decisions 3.1). Every algorithm below is TypeScript; the tactic ones live in `domain` under the determinism lint (no `Math` outside det-math, no `**`, no clock). The transform uses `BigInt`, which is exact and allowed: this is not a hot path (SIM-REC-02 pitfall).

### 4.1 Recorder (`tactic/record.ts`)

1. **Net script.** `store.historySince(mark)` returns the commands of the undo entries above the mark, oldest first. Undone work is absent and a coalesced drag is one command (SIM-EDT-02), so the list is exactly what changed the document. If the undo stack dropped the mark (500-entry cap, M3 4.4) or the user undid past it, recording ends with `mark-lost` and nothing is saved. The recorder caps a recording at 400 steps.
2. **Filter.** Each command is looked up in `RECORDABLE` (section 3.3); others go to the excluded list with a reason code.
3. **Compaction.** For each `$n` record the script creates and later deletes, the creating step, the delete and every step whose only target is that record are removed. A step that also touches other records keeps its other effects; if it cannot be split, compaction stops and the delete is kept. O(steps × fields).
4. **Symbolisation.** Walk the steps in order with a map `id → symbol`. An id allocated by a step becomes `$n<k>` (k in allocation order). An id that existed in `doc0` becomes a bound symbol by its kind: units `$u`, the COA `$c1` (a tactic writes into one COA; a script that touches two is refused with `multi-coa`), graphics `$g`, phases `$p`, rows `$r`, exposure sets `$x`. Entity ids become `$uN#k`, where k is the entity's index in its unit's `entities` order in `doc0`; an entity whose unit is not otherwise referenced adds its unit as a `$u` need. A row whose unit is a `$u` symbol is recorded as `$r` bound with `optional: true`: on apply it binds to the target COA's existing row for the bound unit, or the step creates one.
5. **Times.** The time origin is the source H-hour (`TimePlanV4.hHourUtcS`, else M4 `PlanHeader.hHour.utcS`); with neither, it is the earliest leg start in the script and `timeOrigin = 'first-leg'`. UTC fields become `relS = utcS - origin`. HS fields are already relative and are kept.
6. **Anchors proposed.** If the script touches graphics, the two largest by grid extent become origin and axis proposals, with `refRule` from their draw rule; otherwise the first and last placed positions. The planner can replace either by tapping a point. Every graphic the steps reference by `$g` may be promoted to a feature anchor. Origin and axis points closer than 10 m are refused (`anchor-degenerate`).
7. **Units.** Each `$u` need records echelon, side, resolution and entity type keys from `doc0`.

**Pure and total.** `recordTactic(doc0, commands, opts): Result<TacticDraft, RecordError>` reads nothing else; the same inputs give the same bytes (golden G-T1).

### 4.2 Anchor transform (`tactic/transform.ts`)

Points are taken to grid millimetres with M1's `gridMmFromGeodetic`: source points in the source frame (`script.source.frame`), target points in the target's `analysisFrameOf(doc)` (M4 4.2). Write points as complex numbers. Source axis `a = A1 - A0`, target axis `b = B1 - B0`; for a step with anchor `k`, `d = p - A_k`.

| Mode | Image of `d` | With `c = ax·bx + ay·by`, `s = ax·by - ay·bx` |
|---|---|---|
| Similarity (scale free) | `d · b / a` | `x' = (dx·c - dy·s) / |a|²`, `y' = (dx·s + dy·c) / |a|²` |
| Rigid (scale locked, default) | `d · (b / a) · |a| / |b|` | same numerators, denominator `D = isqrt(|a|²·|b|²)` |
| Mirrored (explicit option, never inferred) | `conj(d) · a · b / |a|²` (rigid: denominator `D`) | `c_m = ax·bx - ay·by`, `s_m = ax·by + ay·bx`; `x' = (dx·c_m + dy·s_m) / ·`, `y' = (dx·s_m - dy·c_m) / ·` |

Then `p' = B_k + (x', y')`, and the target E8 point is `geodeticFromGridMm` rounded to E8 (M1 rule: nearest, halves toward plus infinity).

- **Integers.** All terms are `BigInt`. Each output coordinate is rounded once: `divRound(n, d) = floorDiv(2n + d, 2d)` for `d > 0`. Coordinates are bounded by M4's 300 km frame rule (3 × 10^8 mm), so products reach 9 × 10^16 and exceed 2^53 [A]; `BigInt` removes the question.
- **Identity.** If the method is `two_point` or `feature_relative`, mirror is off, the target frame equals the source frame, and every target anchor's E8 point equals its source E8 point, the transform is the identity map and the instantiator copies the source E8 values unchanged. This is not an optimisation: E8 to grid to E8 can move a point by one E8 unit (M1 4.4), so without this rule "record then apply on the same anchors reproduces the commands" would hold to 1.1 mm and not byte for byte. With it, the build plan's property holds exactly (`INVARIANT`, test P-T1).
- **Rigid error.** `isqrt` floors; the relative error is below `1 / D`, under 10^-12 for 1 km axes [A]. Grid scale differences between two frames are below 0.11 % at four degrees from the central meridian (M1 4.4); the report states the target's scale error when it exceeds 0.05 %.
- **Complexity.** O(points). A 400-step tactic of about 2,000 points takes about 4 ms [E: 2 µs per point for `BigInt` arithmetic and two projections].

### 4.3 Angles

Stored angles are bearings, clockwise from grid north, while the complex rotation of 4.2 is counter-clockwise; working in bearings avoids the sign trap. The axis bearings `βa = atan2(ax, ay)` and `βb = atan2(bx, by)` (det-math, M1 4.1) are converted once each to `Bam32` (`round(β / 2π × 2^32)`, wrapped). A grid angle `α` (entity and aggregate `hdg` in Bam16, position sectors in Bam32) becomes `α + (βb - βa)` in rigid and similarity modes and `βa + βb - α` when mirrored, all mod 2^32. Example: `a` due east, `b` due north, heading north (0) becomes 270 degrees (rigid) or 90 degrees (mirrored); test A-4. True angles (graphic `an`, Bam16 true) are converted to grid at the source point with `gridFromTrue(…, gridConvergenceAt(src))`, rotated, and converted back with the target point's convergence. Bam16 values are rounded from Bam32 by `(x + 0x8000) >>> 16`, wrapped. Sector width is preserved exactly: only `left` is rotated and `right = left + (right - left)` mod 2^32; mirrored, the edges swap (`left' = m(right)`, `right' = m(left)`) so the sector stays clockwise.

### 4.4 Reference points of feature anchors (`tactic/anchor.ts`)

All in grid millimetres of the scenario's frame, `BigInt`, one rounding at the end.

| `refRule` | Graphic draw rules (M4 3.4) | Rule |
|---|---|---|
| `point` | point, fan, circle | The first control point |
| `line-midpoint` | line, direction, arrow | The point at half the polyline's length; segment lengths by `isqrt` of squared differences; interpolation inside the segment by integer ratio |
| `area-centroid` | area | Polygon centroid by the shoelace formula: `Cx = Σ (xi + xi+1)(xi·yi+1 - xi+1·yi) / (6A)`; a ring with zero area is refused (`degenerate-area`) |

Binding a feature anchor to a target graphic requires the same graphic type key unless the planner overrides it (the report then lists `anchor-type-differs`).

### 4.5 Instantiation (`tactic/instantiate.ts`)

`instantiate(script, target, binding): Result<Proposed, InstantiateError>`:

1. Check binding: every required `$u`, `$c`, `$g`, `$p` is bound; unit sides match the tactic's side; echelon and entity counts are compared (fewer entities than the highest `#k` used makes those steps `failed: entity-missing`; different type keys give `warning: entity-type-differs`).
2. Allocate `$n` ids consecutively from `target.nextId`, in step order and, within a step, in `creates` order. M3's recipes check exactly this contiguity, so a mismatch is caught by the recipe, not trusted.
3. For each step, substitute symbols, transform coordinates and angles, and turn `relS` into `origin + relS`, where `origin` is the target H-hour or the start time the planner typed. A step whose times would leave the `UtcS` range fails with `time-range`.
4. `route/set-waypoints` and `route/add` carry transformed waypoints; their results are produced by re-validation (4.6), never copied.

Output: the proposed command list, a dependency graph (step i depends on step j when it references a `$n` that j creates), and the transformed points per step for display.

### 4.6 Re-validation (`terrain/tactic/revalidate.ts`, rules in `domain/tactic/validate.ts`) (SIM-REC-03)

| Check | Applies to | Method | Cost |
|---|---|---|---|
| Inside pack | every transformed point | Target pack extent in grid mm | O(points) |
| Passable | entity and aggregate positions, fighting positions, waypoints | `MobilityService.passable(moveClass, cells)` on level-0 cost tiles; movement type: the route the unit's legs use, else `foot` | Tiles via `ensureTiles('cost')` (M5) |
| Routes | every route the script creates | `planLeg` per leg (M5), class `interactive`; results become `route/set-result` commands with their `inputsHash` | M5 budgets |
| Times | legs | Leg duration against the re-planned time range; shorter than `timeS.min` gives `warning: leg-faster-than-route` (M7's conflict rule) | O(legs) |
| Predicates | declared `los`, `max-distance`, `route-time-max` | `lineOfSight` (M2) with the declared heights; exact integer distance; the re-planned nominal time | One `losBatch` |
| Doctrine | `drill/assign` | Drill id and version exist in the target's doctrine pack | O(1) |

**Spiral search, `SPIRAL-V1`** (a named, versioned assumption). For a point that fails `inside` or `passable`, or is the `from` or `to` of a failing `los` predicate: candidates are the level-0 cell centres of the target pack (snapped by M5's `MOB-SNAP-V1`) within `tactic.apply.searchRadiusM`, ordered by squared distance, then clockwise angle from grid north (compared exactly by quadrant and cross product), then row and column. Cheap checks run on every candidate in order; the first 1,024 candidates that pass them go into one `losBatch` call for the point's predicates; the first candidate that passes everything wins. At 100 m and 1 m cells that is about 31,400 candidates [A: π × 100²]. At most 16 points per apply are searched; more give `failed: too-many-adjustments`.

**Status per step.** `kept` (every check passed at the transformed position), `adjusted` (moved by the spiral, with distance in mm; or an optional symbol was unbound: `exposure-set-unbound` makes the route `fastest`), `warning` (applied as transformed, with codes), `failed` (outside pack, nothing within radius, no route, failed predicate, missing entity, unknown drill, unbound required symbol). A failed step and every step that depends on it are unchecked in the report; the planner may uncheck others. The report is a pure function of the proposal and the oracle's answers, so it is identical on every machine with the same kernel set.

### 4.7 The `batch` command (`domain/commands/recipes/batch.ts`)

`{ kind: 'batch', label: 'tactic.apply', origin: { tacticUid, contentHash } | null, commands: ScenarioCommand[] }`, at most 2,000 commands, no nested `batch`. The recipe runs each command's recipe in order on the same draft; the first `CommandRefused` refuses the whole batch with the failing index, and the draft is discarded. It is not `absolute`, so it never coalesces. One undo entry, one journal line, one revision (M3 4.4). Apply builds the batch from the checked steps plus the `route/set-result` commands computed in 4.6, whose `inputsHash` matches by construction, so applied routes are not shown out of date.

### 4.8 Video

**Live capture** (`features/capture-video`, SIM-REC-04). Source `map` (default): a 2D recording canvas at the preset size; in the map adapter's new `onAfterRender` callback, which runs inside MapLibre's render event while the drawing buffer is valid (SIM-REC-06 pitfall), the feature draws the map canvas, the banner strips (`resolveBanner`, top and bottom), the plan clock and a pointer marker. `recordingCanvas.captureStream(fps)` feeds `MediaRecorder`. Source `window`: `getDisplayMedia` answered in main by `setDisplayMediaRequestHandler` with this window's own source only (`desktopCapturer` source whose id equals `win.getMediaSourceId()`); on a Wayland session main refuses the window source (the system picker could hand over another window, SIM-REC-04) and the setting falls back to `map`. Narration adds one microphone track from `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })`.

**Codec choice.** `auto` takes the first of `video/webm;codecs=vp9,opus` and `video/webm;codecs=vp8,opus` (or the same without `opus`) that `MediaRecorder.isTypeSupported` accepts **and** that M12's offline codec probe recorded on this system (assumed, M12). Which one is first is decided at task A9 by `app.frame.capturing` on the reference machine: VP9 is preferred for size; VP8 is cheaper to encode [E]. Bit rates: 2.5 Mbit/s at 720p30, 5 Mbit/s at 1080p30, Opus 64 kbit/s: about 19 MB and 38 MB per minute [A: 2.564 × 60 / 8; 5.064 × 60 / 8].

**Writing.** `recorder.start(1000)`: one chunk per second (about 320 KB at 720p30 [A]) goes to main through `capture:chunk` and is appended to `<userData>/capture/<captureId>.part`. No `Blob` URL is created (section 11). On stop, main **finalises**: it writes the segment duration and a cue index by remuxing without re-encoding, through M12's WebM muxer if it can read and rewrite (assumed, M12), else through `main/capture/webm-finalise.ts`, a small EBML rewriter (about 250 lines [E]) tested on fixtures from both systems. The finished file is hashed and served from `app://bundle/~capture/<captureId>/<sha>.webm` for preview; "Attach" moves it into the tactic's `media/`.

**Built in M2 (25 December 2026, ADR-0080):** the encoder, the file writers, the saving in pieces and the map at a fixed size (M02-T101 to T103). A11 calls them, by way of M12.

**Rendered video** (SIM-REC-06). A tactic with a linked run offers "Render video": `ClipExporter.render(request, sink, signal)` (assumed, M12) with the run's manifest digest, tick range, frame rate, size, camera script and view. M14 adds no encoding code. The output passes the same media check (3.4).

### 4.9 Translation checks and the pseudo-locale (`tools/i18n`)

`pnpm tools i18n:check` (runs in `pnpm check`) fails on: **K1** a key in `en` missing or empty in `el`; **K2** a key in `el` not in `en`; **K3** a message that does not parse as ICU in either locale; **K4** a different set of argument names or argument types (`plural`, `select`, `number`, `date`) between the two; **K5** a `select` whose Greek options differ from the English ones, or a `plural` without Greek `one` and `other` (STD-I18N-04); **K6** a stale translation (source hash differs, 3.9); **K7** a key used in code and missing from `en`, or a key built at run time (M0 static check, kept); **K8** a provisional glossary term not on the accepted list (M3 glossary report); **K9** markup inside a message (STD-I18N-02).

**Pseudo-locale.** `pseudoMessage(text)` in `domain/i18n/pseudo.ts` parses the ICU message and transforms literal text only: Latin vowels and selected consonants take accents (a→á, e→é, o→ö, c→ç, n→ñ), each literal block is padded with `·` to 140 % of its length (at least two characters), and the whole message is wrapped in `⟦…⟧`. Arguments, `plural` and `select` keys are untouched, so the message still formats. The 140 % factor is a working figure for Greek against English [E]. Any visible text without `⟦` in the pseudo run is a hard-coded string.

**Clipped-text check** (`pseudo-locale.spec.ts`). For every screen and dialog in `e2e/fixtures/screens.ts`, at 1366 × 768 and 1920 × 1080: every element that holds text and has `overflow` other than `visible`, or `text-overflow: ellipsis`, fails if `scrollWidth > clientWidth + 1` or `scrollHeight > clientHeight + 1`. Elements marked `data-truncate="allowed"` are exempt only if the full text is reachable by focus or tap (a details panel or an accessible name), never by hover alone.

### 4.10 Certification procedure (`tools/bench/certify.ts`)

1. **Kit.** The release tag of the repository, the archived pnpm store and Node 24 from the offline toolchain, the release and end-to-end installers. Nothing is downloaded.
2. **Machine state.** Mains power, the operating system's high-performance power plan, no other user programs; the report records both.
3. **Probe** (M0 4.9) on the installed app; `probe:report` restates the budgets; if any budget changes, the owner signs the table before step 4 (PA-1).
4. **Release artefact, no Playwright.** `app.cold-start.first-map-frame` over five launches from the `READY <ms>` line, plus the first launch after install recorded as `app.cold-start.first-after-install`; `release:smoke`; the offline test's outside layers.
5. **End-to-end artefact** (one fuse apart, M0 11.2). Every `ref-machine` case of `budgets.json` through the harness of M0 5.5 (Playwright for renderer cases, the utility-process host for `electron-utility` cases, Node 24 child processes for CLI cases).
6. **Counters and ratios.** Every `counter` case must equal its committed value; every `ci-ratio` case runs against the M13 baseline with the 15 % rule.
7. **GPU.** The M5 GPU self-test runs and its record is copied (R4 section 14 M14 line); GPU budgets are `not-applicable` only when the probe says no usable adapter.
8. **Verdict.** A wall-clock case that fails is re-run once in a fresh session; both values are recorded and the second decides. A budget id with no result is `missing` and fails certification. `certified` needs zero `fail`, zero `missing` and a passing soak.

The list of budgets is read from `budgets.json`, never hard-coded; section 5.2 lists the ids the run must contain, and a test asserts that every listed id is in the file.

### 4.11 Soak and leak detection (`tools/bench/soak/`; PERF-BLD-07, -08)

**Script.** One session of the end-to-end flavour, 8 hours, repeating a cycle of about 12 minutes [E]: open `T-synth-20k` and `F-1000-typical`; pan and zoom 60 s; viewshed drag 30 s; route drag 30 s; generate the nine draft range cards; rehearse at 1x and 10x for 60 s each; simulate at 60x for 120 s (assumed, M9); open the run in Review and scrub to 50 seeded ticks (assumed, M12); a 20-run batch of `F-platoon` (assumed, M13); search the tactics library, apply the sample tactic, undo; capture 30 s of live video and discard it; close the scenario. About 40 cycles [A: 480 / 12].

**Sampler.** Every 60 s (480 samples [A]): `app.getAppMetrics()` per process; `performance.measureUserAgentSpecificMemory()` in the renderer (available under isolation); the memory ledger total (PERF-BLD-05); the GPU object registry count; handle counts read from outside by the harness (`Get-Process` handle count on Windows, the number of entries in `/proc/<pid>/fd` on Linux); frame and tick p95 over the last minute; catalogue and WAL file sizes; diagnostics error count.

**Analysis.** Samples after a 30-minute warm-up are fitted by least squares (Float64 in `tools`, not an engine). Limits [E]: total resident memory slope at most 5 MB per hour and each process at most 5 MB per hour (PERF-BLD-08), renderer JavaScript memory at most 3 MB per hour, handles at most 50 per hour, GPU objects equal at the same script step of the first and last full cycle, WAL never above 32 MiB, frame p95 of the last hour at most 1.1 times the first hour, zero crashes and zero error records. Three renderer heap snapshots at the same step of cycles 10, 20 and 30: a constructor whose count grows by at least 10 per ten cycles is listed and fails the soak unless it is on `soak-allow.json` with a reason (a bounded cache still filling, for example). Arithmetic: 5 MB per hour over 8 hours is 40 MB, 1.2 % of the 3.3 GB resident budget [A]. The same script with `--duration 30m` is the nightly loop from M9 (PERF-BLD-08).

### 4.12 Installer checks and the clean offline install (`tools/release`)

`check-installer.ts` runs on the unpacked output and again on the installed tree inside the clean VM: fuse read-back (M0 `release:check-fuses`); `kernels.wasm` inside `app.asar` with the SHA-256 of the build manifest; no `app.asar.unpacked`; zero `.node` files (DB-58); no updater package in the archive and no `app-update.yml` in resources; `THIRD-PARTY-NOTICES.txt` present; the file list matches `release/allow-list.json`, the GDAL programs, libraries and data of M2 included, each with the SHA-256 of the build manifest (ADR-0057); installer sizes against their budgets; on Windows the Authenticode signature is valid and time-stamped; on Linux the deb's files are owned by root under `/opt/<Product>` and `chrome-sandbox` has the mode the Electron sandbox requires [U].

`clean-install/run.ts` drives one snapshot VM per system, each with **no network adapter** (Windows 10 22H2 x64, Windows 11 x64 and Ubuntu 22.04 LTS x64: the supported floor set at Gate 0, shared decisions 2.9). Per artefact: revert the snapshot; attach the artefacts as a read-only disk image; install silently (NSIS `/S`; `apt-get install --no-download ./<deb>`; AppImage copied and marked executable); start; wait for `READY`; read the diagnostics file and assert `kernel.selftest` passed, `storage.migrated` reached 9, zero `net.blocked` and zero `csp.violation`; check the installed tree; make a small pack from files with the built-in GDAL and open a zipped pack; uninstall and confirm the user's data folder remains. An **upgrade** case installs the M13 thin installer, creates a scenario, upgrades to M14, and asserts a backup was written before `0009` ran and the scenario still opens.

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json` (M0 format, `since: "M14"`)

Fixture **F-tactic-60**: a fictional tactic recorded on `T-synth-20k` (M2) from the M6 platoon fixture: 60 steps, 8 bound units, 12 graphics, 4 routes of 3 legs, 6 positions, 3 `los` predicates; applied to a second area of the same pack 6 km away, rotated 120 degrees, so that exactly two points need the spiral search.

| Id | Measured as | Budget | Gate | Basis |
|---|---|---|---|---|
| `tactic.record.stop` | Stop to draft ready, 400-step script | p95 50 ms | ci-ratio | [E] O(steps × fields) |
| `tactic.transform.400` | `instantiate` of a 400-step, 2,000-point script | p95 20 ms | ci-ratio | [A on E] 2,000 × 2 µs = 4 ms |
| `tactic.apply.report` | F-tactic-60, "Preview" to report drawn, cost tiles cold | p95 2,000 ms | ref-machine | Arithmetic below |
| `tactic.apply.commit` | "Apply" to the batch dispatched and the map updated | p95 50 ms | ci-ratio | [E] about 80 commands; M3 dispatch is 2 ms for 34 placements |
| `tactic.open` | 400-step tactic, dialog closed to card shown | p95 150 ms | ref-machine | [A on P] about 2,000 objects × 681 ns (Zod `jitless`, PERF-IO-09) = 1.4 ms; the rest is IPC and React |
| `tactics-library.open` | Navigation to first page of 50 cards drawn | p95 300 ms | ref-machine | [E] chunk load; DB-33 query 2 is 47 µs [P] |
| `tactic.search` | Greek prefix query, 500 tactics | p95 20 ms | ci-ratio | DB-33 query 7, 9 to 14 ms worst case [P] |
| `app.frame.capturing` | F-1000-typical rehearsal at 1x, live capture `map` 720p30, 120 s | p95 16.7 ms | ref-machine | [E] M7's 9 ms frame plus 1 to 2 ms compositing; encoding runs on Chromium's media threads |
| `capture.chunks.dropped` | Same run | 0 | counter, eq | Every second's chunk reaches the file |
| `app.cold-start.first-after-install` | First launch after a clean install | recorded | ref-machine | Code cache is empty on the first launch (PERF-BLD-02) |
| `release.installer.bytes.win`, `.appimage`, `.deb` | Artefact size | first green build + 10 % | counter, max | [E] Electron is 124 to 159 MB zipped [F, R4]; our code and data about 25 MB; the GDAL of M2 comes on top, with the size that M02-T27 records |
| `i18n.missing-keys`, `i18n.clipped-elements`, `i18n.untranslated-visible` | K1 to K9; the pseudo run | 0 | counter, eq | STD-TEST-16 |
| `soak.rss-slope`, `soak.js-slope`, `soak.handles-slope` | Section 4.11 | 5 MB/h, 3 MB/h, 50/h | ref-machine | PERF-BLD-08 [E] |

**Apply arithmetic [E unless marked].** Transform 4 ms. Passability over about 300 points 1 ms. Routes: the first leg pays the cold cost tiles (M5 `route.leg.2km`, 200 ms); the other 11 legs reuse them at about 50 ms each: 750 ms on one terrain worker (4 cores), about 300 ms on three (6 cores). Predicates: three sight lines, under 1 ms. Spiral: per point about 31,400 cheap checks at 20 ns (0.6 ms) plus one `losBatch` of 1,024 pairs at about 50 µs (51 ms); two points 105 ms. Report and overlay 30 ms. Total about 0.9 s on 4 cores against 2 s. The worst case allowed (16 spiral points) adds 0.8 s and still fits.

**Memory [A].** Recording canvas 1280 × 720 × 4 = 3.7 MB (1080p: 8.3 MB). `MediaRecorder` buffers stay small because chunks leave every second (about 320 KB). Preview video decode about 50 MB while playing [E]. A 400-step tactic in memory under 1 MB. The library list is virtualised (PERF-UI-05). The re-validation uses the M5 work-heap leases and the M2 tile pool, both registered in the ledger. Nothing changes the 3.3 GB resident budget.

### 5.2 Budgets the certification run re-measures

The run takes every entry of `budgets.json`. The ids below are the ones the M0 to M8 plans add; `certify.test.ts` asserts each is present in the file, so none can be dropped quietly. Counter families (`.ops.*` and the context-block slots) are re-checked for equality.

| Milestone | Budget ids |
|---|---|
| M0 | `app.cold-start.first-map-frame`; `app.frame.empty-map` (p95, p99); `app.bundle.entry-chunk`; `kernels.wasm.bytes`; `hash.sha256-64k.blocks`; `kernel.checksum-u16.words`; `kernel.stack-probe.reads`; `hash.sha256-64k.ts`, `.wasm`, `.node`; `kernel.attach.worker`; `storage.open-and-migrate`; `ipc.settings-get.roundtrip`; `probe.buffer.*`, `probe.ranged-read.*`, `probe.workers.knee` |
| M1 | `map.pan-zoom.base-layers` (p95, p99); `pack.open.first-full-frame`; `measure.drag.input-latency`; `map.r1000.path-a.frame`, `map.r1000.path-b.frame`; `map.r1000.path-a.update-turnaround`; `geo.tm.forward`, `geo.mgrs.format`, `geo.geodesic.inverse`; `geo.mgrs-grid.view-8x5km-100m`; `pack.open.header-reads`; `map.idle.frames-in-5s`; `map.r1000.path-b.draws-per-frame`; `map.r1000.path-b.upload-bytes-per-tick`; `mgrs-grid.fixture-view.vertices`; `pack.fixture.tiles` |
| M2 | `terrain.los.point-2km`; `terrain.viewshed.r2-800m`, `.r2-2km`, `.first-preview`; `terrain.profile.drag`; `app.frame.viewshed-running`; recorded: `terrain.viewshed.r2-5km-bands`, `terrain.viewshed.r3-800m`, `terrain.slope.tile`, `terrain.tile.decode-u16`, `terrain.pack.coarse-tier`, `terrain.cache.thrash-64`; counters slots 8 to 31 |
| M3 | `m3.unit-layer.frame-ms`, `.frame-ms.dense`; `m3.geojson-path.frame-ms`; `m3.unit-layer.publish-ms`, `.render-cpu-ms`; `m3.hit-test-us`; `m3.compile-ms`; `m3.command.dispatch-ms`; `m3.scenario.open-ms`, `.save-ms`; `m3.atlas.cold-fill-ms`; `m3.captable.import-ms`; `m3.catalogue.search-ms`, `.index-scenario-ms`; the counters of M3 5.2 |
| M4 | `m4.vertex-drag.frame-ms`; `m4.rerender-200-ms`; `m4.preview-latency-ms`; `m4.matrix.scroll-frame-ms`, `.edit-ms`; `m4.coa.duplicate-ms`; `m4.coa-page.open-ms`; `m4.import.parse-ms`; `m4.export-ms`; `m4.validity.full-ms`, `.vertex-us`; `m4.pick-us`; `m4.scenario.open-ms`; the counters of M4 5.4 |
| M5 | `route.leg.2km`, `.20km`; `exposure.3obs-800m`; `route.drag.preview`; `app.frame.route-drag`; `route.cache-hit`; recorded: `mobility.layers.window-5km`, `route.exposure-seconds.2km-3obs`, `route.cost-field.2km`, `lc-summary.sweep-20km`, `gpu.exposure.3obs-800m`, `gpu.selftest`; counter slots 32 to 47 |
| M6 | `m6.products.range-cards-9`; `m6.products.package`, `.package-warm`; `m6.workflow.event`; `m6.timeplan.compute`; `m6.stale.after-drag`; `app.frame.package-generating`; recorded: `m6.products.range-cards-9-cold`, `m6.print.window-create`, `m6.print.pdf-25-pages`, `m6.products.package-90deg` |
| M7 | `app.rehearse.frame`, `.scrub`, `.publish-to-upload`; `sim.rehearsal.tick`, `.tick.platoon`, `.load`, `.preroll`, `.gc`, `.ops.*` |
| M8 | `sim.tick.f1000-typical.p50`, `.p99`; `sim.tick.f1000-dense.p50`, `.1t.p50`; `sim.run.f-platoon.full`; `sim.tick.f-platoon.log-only.mean` (gated from M13); `sim.start.f1000-typical`; `sim.snapshot.f1000`, `sim.restore.f1000`; `sim.rebuild.f1000-dense`; `sim.gc.f1000-typical`; `sim.ops.<fixture>.<counter>`; `sim.ratio.vis.wasm-vs-ts` |
| M9 to M13 (assumed; exact ids come from those plans) | M9: frame time at 1x and 10x with 1,000 entities (16.7 ms p95), input latency at 60x (50 ms). M10: tick 8 ms typical with modules. M11: 200 rules over 100 units in 0.5 ms. M12: scrub to any tick in 50 ms, open a run in 1 s. M13: 500 runs in 5 minutes on 6 workers, scaling at least 0.8 per added worker |
| M14 | Section 5.1 |

### 5.3 Patterns and measurement

PERF-BLD-07 and -08 (soak and leaks), PERF-BLD-05 (ledger in every sample), PERF-MSR-01 to -05 and -09 (the harness unchanged; certification is its last run), PERF-UI-01, -05 (no tactic data or capture state in React per frame; virtualised library), PERF-IO-09 (Zod only when a tactic file or XLIFF file is read), PERF-WASM-02 (one `losBatch` per spiral point), PERF-BLD-01 (`tactics-library` is its own page chunk; the capture feature loads on first use, IMP-22). Operation counters: `tactic.losBatchCalls` (at most one per spiral point plus one for predicates), `tactic.planLegCalls` (equal to the number of legs), `react.commitsPerCaptureFrame` (0), `capture.blobUrls` (0).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| Command (STD-PAT-02) | A tactic is a command script; apply submits one `batch` command | Undo, journal, validation and logging need nothing new (SIM-REC-01) | No hand-written inverse; no second command system for tactics |
| Composite | `batch` holds commands and applies them as one | One undo entry for one apply | Not nested: a batch cannot hold a batch |
| Interpreter (light) | `instantiate` reads a template payload and binds symbols | Steps stay data, never script (STD-SEC) | No expression language, no user code |
| Strategy (STD-PAT-03) | Transform modes (rigid, similarity, mirrored); `ClipExporter` and the live recorder as two `MediaSource` producers | One interface per concern | Codec choice is a table lookup, not classes |
| Specification | Declared predicates and the per-step checks | Each check is a named, testable rule | Not user-extensible in v1 |
| Ports and adapters | `TerrainOracle`, `TacticRepository`, `MediaSink` | Pure report logic, tested without terrain or files | |
| Repository (STD-PAT-11) | Tactic queries in the database thread | As M3 | |
| Observer | `store.onCommand` for the recorder | The recorder never wraps `dispatch` | No global event bus |
| Flyweight (STD-PAT-01) | The graphic catalogue and compiled mobility tables are reused by re-validation; one `tag` row per folded tag shared by every tactic (`item_tag` holds only keys); the `RECORDABLE` table and derived template schemas are built once per process | Shared intrinsic data is costly to build and never changes | Not for steps or symbols: each tactic's are its own extrinsic data, few and short-lived. Not for video chunks |
| Template Method | Certification and soak steps share the harness's setup, run, measure, report | M0 harness unchanged | |
| State | Capture (`idle`, `arming`, `recording`, `finalising`, `ready`, `failed`), apply (`binding`, `checking`, `reviewed`, `applying`) as unions with pure transitions | Illegal states cannot be represented | |
| Builder | `aTactic()`, `aBinding()` in `domain/testing` | Short tests | Never in production code |

---
## 7. Interfaces

```ts
// domain (named exports)
export function recordTactic(doc0: ScenarioDoc, commands: readonly ScenarioCommand[], o: RecordOptions): Result<TacticDraft, RecordError>;
export function makeTransform(src: AnchorSet, tgt: AnchorBinding, o: { scale: 'locked' | 'free'; mirror: boolean }): Result<Transform, TransformError>;
export function transformPointE8(t: Transform, anchor: number, p: LatLonE8): Result<LatLonE8, TransformError>;
export function transformBearing(t: Transform, a: Bam32): Bam32;
export function referencePoint(g: Graphic, frame: PackFrame, rule: AnchorV1['refRule']): Result<GridPointMm, AnchorError>;
export function instantiate(s: TacticScriptV1, target: ScenarioDoc, b: TacticBinding): Result<Proposed, InstantiateError>;
export function spiralOrder(centre: GridCell, radiusCells: number, out: Int32Array): number;   // SPIRAL-V1; returns count
export function buildReport(p: Proposed, answers: OracleAnswers): ApplyReport;
export function toBatch(p: Proposed, report: ApplyReport, checked: ReadonlySet<number>): ScenarioCommand;   // kind 'batch'
export function readTactic(files: RawBundle): Result<TacticDoc, DataError>;
export function writeTactic(doc: TacticDoc, sha256: Sha256): BundleFiles;
export function pseudoMessage(icu: string): string;
export interface TerrainOracle {
  inside(points: Int32Array): Uint8Array;
  passable(moveClass: number, cells: Int32Array): Promise<Uint8Array>;
  planLegs(reqs: readonly RouteLegRequest[]): Promise<readonly RouteLegResult[]>;
  los(pairs: readonly LosPairSpec[]): Promise<readonly LosClass[]>;
}

// app:entities/scenario, additions to M3's ScenarioStore
historyMark(): HistoryMark;
historySince(mark: HistoryMark): Result<readonly ScenarioCommand[], 'mark-lost'>;
onCommand(listener: (e: { op: 'do' | 'undo' | 'redo'; kind: ScenarioCommand['kind']; revision: number }) => void): () => void;

// terrain, addition to M5's MobilityService
passable(moveClass: number, cells: Int32Array, out: Uint8Array, o?: JobOptions): TerrainJob<void>;
export function revalidate(svc: TerrainService, p: Proposed, o: JobOptions): TerrainJob<OracleAnswers>;

// app:shared/map-adapter, addition to M0/M1's MapAdapter
onAfterRender(listener: (gl: { canvas: HTMLCanvasElement }) => void): () => void;   // inside MapLibre's render event
```

**IPC channels** (Zod on both sides, sender checked, no path from the renderer; STD-SEC-06):

| Channel | Request | Response |
|---|---|---|
| `tactic:open` | `{ via: 'dialog' }` or `{ via: 'item', itemPk }` | `{ handle, files }` (JSON files only; media are mounted, not sent) |
| `tactic:save-begin`, `tactic:save` | as M3's scenario channels | `{ contentHash, filesWritten }` |
| `tactic:media-mount` | `{ handle }` | `{ baseUrl: 'app://bundle/~tactic/<mountId>/' }` |
| `tactic:attach-media` | `{ handle, captureId \| clipId }` | `{ sha256, bytes }` |
| `tactic:list`, `tactic:by-tags`, `tactic:revisions`, `tag:list` | section 3.5 queries | rows |
| `capture:begin` | `{ source, preset, codec, narration }` | `{ captureId }`; arms the permission and display-media handlers |
| `capture:chunk` | `{ captureId, seq, bytes ≤ 4 MiB }` | `{}`; a gap in `seq` fails the capture |
| `capture:end`, `capture:discard` | `{ captureId }` | `{ url, sha256, durationMs, bytes }`; `{}` |
| `maintenance:status`, `maintenance:rebuild-index` | `{}` | last check and backup times; progress events |

**Commands** (`pnpm tools <command>`): `tactic:check <file>` (schema, limits, symbol closure), `tactic:apply <tactic> <scenario> --binding <json>` (headless apply and report, used by golden tests), `i18n:export`, `i18n:import`, `i18n:check`, `i18n:build-pseudo`, `release` (build, checks, sums, SBOM), `release:check-installer <artefact>`, `release:clean-install --vm <name> <artefact>`, `certify --release <installer> --e2e <installer>`, `soak [--duration 8h]`, `soak:analyse <samples>`.

---

## 8. User interface

**Screens.** "Tactics library and battle drills" (approved mock-up list, build plan) as `pages/tactics-library`: a filter column (search box, tag chips with counts, category, echelon, side), a virtualised card grid (`widgets/tactic-card`: name, tags, revision, anchor method, units needed, video badge, "fictional" badge), and a detail panel (description, anchors drawn on a small map preview, units needed, predicates, revisions, linked runs, video player, "Apply…", "Render video"). A second tab lists the doctrine pack's battle drills (M6 templates, read-only) with the tactics that illustrate each. The Plan page gains a **Record** button with a red recording indicator and step counter, and **Apply tactic** opens a side panel: target COA, symbol binding list (drag a unit from the order of battle, or tap the symbol and then the unit), anchor binding (tap two points, or tap target graphics for feature anchors), time origin, scale lock, mirror, then "Check". The report (`widgets/apply-report`) is a table of steps with status, distance and reasons, linked to the map overlay. Capture controls (source, preset, narration, timer) sit in a small floating bar.

**Stores.** `entities/tactic/model/tactic-store` (open tactic, selection), `features/apply-tactic/model/apply-machine` (State pattern, section 6), `features/capture-video/model/capture-machine`. Preview geometry is drawn by the map adapter's transient layer, never through React per frame (PERF-UI-01).

**Mouse and touch.** Every binding works by drag and by tap-then-tap; long-press on a report row centres the map on that step; anchors are dragged with 44-pixel handles; nothing is hover-only (STD-A11Y-03).

**Languages.** Namespaces `tactics-library`, `record-tactic`, `apply-tactic`, `capture-video`, `apply-report`, `tactic-card`, plus status and reason codes in `errors`. Tags are user text: they are shown as written and matched folded (DB-30).

**Accessibility.** The report is a table with row headers; status is never colour alone (icon and word); the recording state is announced (`aria-live="polite"`); the video player has keyboard controls; axe-core runs on every new screen.

---

## 9. Standards and comments

### 9.1 Rules that bite at M14

| Rule | Where | Enforced by |
|---|---|---|
| SIM-DET-02, shared decisions 3.2 | `domain/tactic/*`: det-math only, `BigInt` for products, one rounding per output | Lint; vectors A-1 to A-6 |
| STD-SCHEMA-01, -02 | Tactic files, reports | Schema tests; `migrations/index.ts` explicit |
| STD-SEC-05, -09 | Capture permissions; tactic zip and media | Section 11 tests |
| STD-DEP-03 | No new run-time dependency is planned; the WebM rewriter is our own unless M12's muxer covers it | Admission note if that changes |
| STD-I18N-01 to -04 | Every new string; K1 to K9 | `i18n:check` in `pnpm check` |
| STD-LOG-02 | No tactic name, tag or coordinate in diagnostics | Type of the event union |
| STD-REPO-03 | Each choice below gets a record | Documentation check |

### 9.2 Files added

- `README.md` for `features/record-tactic`, `features/apply-tactic` and `features/capture-video` (their contracts do not fit an `index.ts` header); `AGENTS.md` updates in `domain` (tactic rules: never copy a route result; the identity rule), `app` (capture permissions are armed only by `capture:begin`) and `tools` (release and certification commands, "ask the owner before signing").
- `docs/formats/`: tactic bundle, certification report, soak report, XLIFF mapping. `docs/assumptions/SPIRAL-V1.md`.
- `docs/release/checklist.md`, `docs/security/review-M14.md`, `docs/user/` (user guide and installation guide in English and Greek), `docs/admin/` (data folders, backup, "Rebuild index", diagnostics export), `docs/demos/M14-demo.md`.
- **Decision records** (MADR, numbered in merge order, M0 9.5): tactic format v1 with source coordinates and computed anchor frames; integer anchor transform and the identity rule; the `batch` command; live capture path, codec order and no H.264 by default; installer formats, signing and no auto-update; XLIFF workflow and the pseudo-locale; certification and soak gates; SBOM generator written in-house.

### 9.3 Example of well-commented code

```ts
// packages/domain/src/tactic/transform.ts
//! Pattern: Strategy (rigid, similarity, mirrored). Pure; no clock; det-math only (SIM-DET-02).

/**
 * Maps a source point of a tactic step into the target scenario.
 *
 * @param t      Transform from {@link makeTransform}; holds both frames and the integer axis terms.
 * @param anchor Ordinal of the step's anchor (0 for `two_point`).
 * @param p      Source position, E8 (10^-8 degree, WGS 84).
 * @returns The target position in E8, or `transform.out-of-frame` if it leaves M4's 300 km frame.
 *
 * INVARIANT: if `t.identity`, returns `p` unchanged. E8 -> grid -> E8 may move a point by one unit
 *   (M1 4.4), and the build plan requires "record then apply on the same anchors" to reproduce the
 *   commands exactly (test P-T1).
 * UNITS: all intermediate values are integer millimetres in a grid frame, held as BigInt.
 */
export function transformPointE8(t: Transform, anchor: number, p: LatLonE8): Result<LatLonE8, TransformError> {
  if (t.identity) return ok(p);
  const s = t.srcMm(p);                                   // source frame, nearest-mm rounding (M1 rule)
  const dx = BigInt(s.x) - t.srcAnchorMm[anchor].x;
  const dy = BigInt(s.y) - t.srcAnchorMm[anchor].y;
  // DETERMINISM: products reach 9e16 > 2^53 within the 300 km frame, so Number would round silently.
  //   BigInt is exact; this runs once per point on apply, never per frame (PERF: bench tactic.transform.400).
  const nx = t.mirror ? dx * t.c + dy * t.s : dx * t.c - dy * t.s;
  const ny = t.mirror ? dx * t.s - dy * t.c : dx * t.s + dy * t.c;
  const x = t.tgtAnchorMm[anchor].x + divRound(nx, t.den); // one rounding per coordinate: halves toward +inf
  const y = t.tgtAnchorMm[anchor].y + divRound(ny, t.den);
  return t.tgtE8(x, y);                                   // range-checked; out-of-frame is an error, not a clamp
}
```

`t.c` and `t.s` hold `c_m` and `s_m` when `t.mirror` is set (section 4.2); `t.den` is `|a|²` or `isqrt(|a|²·|b|²)`.

---
## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 40 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

Names are sentences (STD-TEST-03); no retries except one for end-to-end in CI (STD-TEST-11).

| Id | Test | Expected |
|---|---|---|
| A-1 | Rigid: `a = (1000, 0)`, `b = (0, 1000)`, `B0 = (5000, 5000)`, `d = (100, 50)` mm | `(4950, 5100)` |
| A-2 | Same, mirrored | `(5050, 5100)` |
| A-3 | `b = (0, 2000)`: similarity; rigid | `(4900, 5200)`; `(4950, 5100)` (`D = isqrt(4·10^12) = 2·10^6`) |
| A-4 | Bearings for A-1: heading 0, Bam16 | Rigid 49,152 (270 degrees); mirrored 16,384 (90 degrees) |
| A-5 | `divRound(5, 2)`, `(-5, 2)`, `(7, 3)` | 3, -2, 2 |
| A-6 | Centroid of the square (0,0) (1000,0) (1000,1000) (0,1000); midpoint of the line (0,0) (300,0) (300,400) | `(500, 500)`; `(300, 50)` |
| P-T1 | Record, then apply on the same anchors with the same binding, 200 seeded scripts | Commands byte-identical (compact canonical); document bytes equal |
| P-T2 | Pure translation in one frame | Every pairwise distance within 2 mm of the source |
| P-T3 | Mirror twice; rotate then apply the inverse rotation | Within 2 mm of the source |
| P-T4 | Report with 1, 2 and 3 terrain workers, Wasm and TypeScript kernel sets | Identical |
| P-T5 | Apply, undo | Bundle bytes equal to before (SIM-EDT-02) |
| P-T6 | `spiralOrder` for random radii | A permutation of the disc, sorted by squared distance then angle |
| R-1 | Script with an undo past the mark; script deleting a pre-existing graphic; script touching two COAs | `mark-lost`; excluded `deletes-existing`; refused `multi-coa` |
| R-2 | Every id-branded field of every recordable command | Covered by `RECORDABLE` (no raw id can reach a tactic) |
| G-T1 | `recordTactic` on the M6 platoon fixture script | `script.json` equals the committed golden |
| G-T2 | Delete the catalogue, rebuild from the fixture library with tactics | Ordered dump of every class I table equals the golden (DB-21) |
| D-1 | Migration 8 to 9 on the frozen `catalogue.v8.db`; migrated equals fresh | Schema fingerprints equal; backup written first |
| D-2 | Tags "Ενέδρα" and "ΕΝΕΔΡΑ"; `byTags` with two tags; a forked revision | One `tag` row; intersection correct; both forks listed as latest |
| I-1 | K1 to K9 fixtures, each must fail with its code | Named failures |
| I-2 | `pseudoMessage('{count, plural, one {# step} other {# steps}}')` | Still formats with `count = 2`; literal text accented and padded; wrapped in `⟦…⟧` |

**End-to-end** (both `mouse` and `touch` projects, Windows and Linux): `tactic-record-apply.spec` (record on area A, save with two tags, apply to area B 6 km away rotated 120 degrees; the report lists exactly two adjusted steps and none failed for F-tactic-60, which is SIM-REC-03's test; apply; undo); `tactics-library.spec` (the Greek query "ενεδ" finds a tactic tagged "Ενέδρα"; tag chips; revision list); `capture.spec` (10 s live capture of the map: the file passes the media check, its duration is within 200 ms, a seek to 5 s works; narration through Chromium's fake audio device, a switch added by the end-to-end launcher only); `render-video.spec` (assumed, M12: frame count equals the script); `pseudo-locale.spec` (section 4.9). **Release suite:** `check-installer`, the clean-install and upgrade cases on both systems, the offline test in three layers on the installed release artefact, fuse read-back. **Benchmarks:** every case of 5.1 in the registry; the certification run is itself the final benchmark.

---

## 11. Security and offline

| Surface added | Control | Check |
|---|---|---|
| Tactic files from other machines | Schema, limits and zip rules of 3.1; symbols cannot carry a raw id; steps are data (no script) | `tactic:check` fuzz over 1,000 mutated bundles; zip escape, oversize and symlink fixtures |
| Video files from other machines | EBML magic, DocType and codec ids checked in main before mounting; played only in the sandboxed renderer through `app://` ranged reads | An MP4 renamed `.webm`, a WebM with an H.264 track, and a truncated file are each rejected with `media.rejected` |
| Microphone | The permission handler grants `media` with audio only, only to the main frame of `app://bundle`, only between `capture:begin { narration: true }` and `capture:end`; denied otherwise (STD-SEC-05) | Unit test of the handler; end-to-end denial when not armed |
| Screen capture | Display-media handler returns this window's source only; refused on Wayland | Unit test; `capture.spec` |
| CSP | `media-src 'self'` added; no `blob:` anywhere, because capture never creates a `Blob` URL | S-11 check rerun; counter `capture.blobUrls = 0` |
| Installer and update | No updater, `publish: null`, no `app-update.yml`; signing key on a hardware token in a manual release job, never in pull-request CI (STD-SEC-11) | `check-installer`; CI secrets audit |
| Supply chain | SBOM cross-checked against the archive; licence report; offline build | `sbom.ts` checks; M0 jobs |

**Security review** (`docs/security/review-M14.md`): every STD-SEC rule with its test; OWASP ASVS 5.0 chapters that apply (STD-DEP-07; requirement numbers read from the standard when cited); the IPC surface and bridge API report diff since M0; every file parser and its limits (packs, zipped packs, the inputs that the built-in GDAL reads, with the advisories of its libraries, scenarios, CSV, GeoJSON, KML, GPX, XLIFF, doctrine packs, tactics, media); fuses per artefact; permissions; diagnostics content; Linux statement on ASAR integrity; open findings with owner decisions. The review is signed by the owner before release.

**Cross-reference: map import (M1 Addition A1, M4 part 2, shared decisions 3.10).** The review adds the map-sheet parsers (pdf.js, image and TIFF decoding, the SVG subset, MBTiles) and the sandboxed import window with its session blocking and watchdog, and the external LibreOffice or Inkscape run (IMPT-72), including the minimum LibreOffice version then current. Installer: pdfjs-dist adds about 4.5 MB; no converter is bundled, which `check-installer` asserts (no `soffice`, `inkscape` or libcdr file in the archive or beside it; GDAL ships since M2, ADR-0057). The clean-install case imports the fixture PDF sheet on a machine without LibreOffice. The documentation set gains `docs/user/import-map-sheets.md`, the export guide for CorelDRAW and LibreOffice Draw, in English and Greek.

---

## 12. Work breakdown

One branch `milestone/m14`; each task is one pull-request-sized commit series with `pnpm check` green on both systems.

| Task | Content | Needs |
|---|---|---|
| A1 | Schemas, `RECORDABLE`, template schemas, bundle read and write, `tactic:check` | |
| A2 | Store additions (`historyMark`, `historySince`, `onCommand`) and the `batch` recipe | |
| A3 | Recorder, compaction, symbolisation; G-T1 | A1, A2 |
| A4 | Transform, anchors, angles; A-1 to A-6, P-T1 to P-T3 | A1 |
| A5 | Instantiation, time origin, binding checks | A3, A4 |
| A6 | `passable`, `revalidate`, `SPIRAL-V1`, report; `tactic:apply`; P-T4 | A5 |
| **Stop 1** | Owner reviews a headless apply report on two fixture areas | A6 |
| A7 | Record and apply UI, report widget, map overlay; P-T5; end-to-end spec | A6 |
| A8 | `0009_tactics`, indexer, queries, maintenance jobs, "Rebuild index"; D-1, D-2, G-T2 | A1 |
| A9 | Library page and drill tab; search; codec order decided by `app.frame.capturing` | A8 |
| A10 | Live capture, permissions, chunk writer, finalise, media check | A1 |
| A11 | Rendered video through M12's exporter | A10, M12 |
| B1 | Builder configuration, signing hooks, release folder, sums | |
| B2 | `check-installer`, allow-list, size budgets | B1 |
| B3 | Clean-install harness, upgrade case | B2 |
| **Stop 2** | Owner installs both systems' artefacts from the harness output | B3 |
| B4 | SBOM generator and cross-check | B1 |
| B5 | `i18n:check` K1 to K9, XLIFF export and import, source hashes | |
| B6 | Pseudo-locale build and clipped-text spec; fix every clipped element | B5 |
| B7 | Greek for M14 namespaces; glossary report empty or accepted | B5 |
| B8 | Security review and fixes | A10, B2 |
| C1 | `certify` and report rendering; `certify.test.ts` | |
| C2 | Soak script, sampler, analysis, allow-list; nightly 30-minute loop | C1 |
| C3 | Certification and 8-hour soak on the owner's machine | all |
| **Stop 3** | Owner reads both reports and the release checklist | C3 |
| D1 | Documentation set, release notes in both languages, demo script, baselines `M14.<machine>.json` | all |

Effort [E]: 30 to 40 working days for one engineer: track A about 18, B about 12, C about 6, plus the certification days on the owner's machine.

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| R-1 | AppImage cannot start Chromium's sandbox where unprivileged user namespaces are restricted (Ubuntu 24.04 AppArmor policy) [U] | deb is the supported Linux format; AppImage is documented as portable where allowed. Never ship `--no-sandbox` |
| R-2 | Live VP9 encoding costs frame time on 4 cores | VP8; then 15 frames per second; then `map` source at 720p only |
| R-3 | Wayland whole-window capture hands over another source | Window source refused on Wayland (4.8) |
| R-4 | M12's muxer cannot rewrite WebM | `webm-finalise.ts` (our own EBML rewriter) |
| R-5 | M12's exporter differs from the assumed `ClipExporter` | A thin adapter in `features/capture-video`; rendered video waits for M12 if missing |
| R-6 | A budget fails on the owner's machine at certification | PA-1 made this unlikely. The case is profiled (`03-performance.md` section 7); a fix, or a restated budget signed by the owner with an ADR. Never silently widened |
| R-7 | Leak found in a third-party library during the soak | Isolate by the soak's step series; work around (re-create the object); else document and allow-list with the owner |
| R-8 | No signing certificate in time | Release unsigned for the owner's machines only, with `SHA256SUMS` signed; the release checklist blocks wider distribution |
| R-9 | Tactics applied across UTM zones show scale error | Reported above 0.05 %; "scale free" mode exists; rigid is the default |
| R-10 | Greek translation not delivered | Release blocked by K1; pseudo-locale still proves layout |

### 13.2 Assumptions about M9 to M13

M9: the Simulate page, 60x runs in the renderer worker and their budgets. M10, M11: their tick and rule budgets exist in `budgets.json`; scenario version 5 adds enemy COAs. M12: a `ClipExporter`-shaped API in `features/export-review` taking a run digest, tick range, frame rate, size, camera script and view; an offline codec probe recorded per system; a WebM muxer (Mediabunny under MPL-2.0 if its licence was accepted, else hand-written); the Review page with scrubbing for the soak. M13: the batch runner in a utility process callable from the app; `0008_batch` applied, so `0009` is the next migration; the `F-platoon` batch budgets and baselines.

### 13.3 Open questions for the owner

1. Code-signing certificate (Windows) and the OpenPGP key for Linux sums: who holds them, and when?
2. Deb, AppImage or both (M0 question 8): *answered 24 December 2026, both; the deb is built since M1, without electron-builder's target (ADR-0055).* *Supported Windows and Linux versions answered 10 December 2026 (Gate 0, shared decision 2.9): Windows 10 21H2 and 22H2 (including Enterprise LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later LTS, x64; the clean-install VMs are those of section 4.12 (Windows 10 22H2, Windows 11, Ubuntu 22.04).*
3. H.264: is the licence position accepted, so MP4 can be offered where the system provides it?
4. Is microphone narration wanted, and should recordings ever leave the tactic folder?
5. Which machine, and which days, for the certification and the 8-hour soak?
6. Should a step editor for tactics follow this release, or is re-recording enough?
7. Who translates, with which CAT tool, and who marks glossary terms final?

---

## 14. Exit checklist

The build plan's exit, "installers pass on both systems", in full:

- [ ] `pnpm check` green on Windows and Linux, including `i18n:check` (zero missing, stale or mismatched keys) and every counter gate.
- [ ] Tactic tests A-1 to A-6, P-T1 to P-T6, R-1, R-2, G-T1, G-T2, D-1, D-2 green; end-to-end specs green in both projects on both systems.
- [ ] The pseudo-locale run shows zero clipped elements and zero untranslated visible strings.
- [ ] Installers built offline; `check-installer` passes; clean-install and upgrade cases pass on both systems with no network adapter; offline test passes on the installed release artefact.
- [ ] Signatures and `SHA256SUMS.asc` verify; the SBOM cross-check passes; licence report clean.
- [ ] `certification-report.<machine>.json` says `certified`: zero `fail`, zero `missing`; the soak report says `pass`.
- [ ] Security review signed; release checklist complete; documentation set, release notes (English and Greek), decision records and `docs/demos/M14-demo.md` merged; three review stops held.

**Demo script** (about 30 minutes). 1. On a clean machine with no network, install the release; start it and open "About and diagnostics": version, kernel hash, fuses. 2. Open the platoon scenario on area A; record a tactic (place the platoon, draw an objective and a support-by-fire position, plan a route, add legs); save it with the tags "ambush" and "Ενέδρα"; declare "support position sees the objective". 3. Record 20 seconds of narrated map video and attach it. 4. In the library, search "ενεδ"; open the card and play the video. 5. Open area B, apply the tactic: bind the units, tap two anchors; read the report (two adjusted steps with distances); apply; undo; apply again. 6. Open the certification report and the soak report together, budget by budget.
