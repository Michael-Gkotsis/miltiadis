# M12 Replay and after-action review: technical plan

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Part** (shared decisions 2.20, `map-projects.md`): tactical; clips reuse the exporter of the studio, which is the map part's. Where this plan says scenario bundle or `.scn`, it means the project file.

**Views.** A bookmark of a replay holds the values of a named view of the map part ([`map-finish.md`](map-finish.md) section 4), and adds the tick and the filter.

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M12). It describes software only. Replay shows what a run recorded; it computes no outcome, and the outcome modules of M10 stay the owner's. Every export carries the banner and the placeholder line of M3's `resolveBanner`.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from R2 to R4 (4-core cloud VM, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M8 plans are complete; their names, paths, formats and signatures are reused, above all M8's run folder, canonical log, `TRK1` track, `SNP1` snapshots, content-addressed objects, chain, run summary and `0006_runs`, and M7's display buffer, keyframe ring, pacing shell and time slider. The M9, M10 and M11 plans are being written at the same time. What M12 assumes from them is marked "(assumed, M9)", "(assumed, M10)" or "(assumed, M11)" at first use and collected in section 13.2, each with the fallback M12 takes if the assumption fails.

Abbreviations: AAR (after-action review), COA (course of action), FSD (Feature-Sliced Design), IPC (inter-process communication between Electron main and the renderer), LRU (least recently used), KAT (known-answer test), ADR (architecture decision record), CLI (command-line interface), JSONL (JSON Lines), EBML (Extensible Binary Meta Language, the container syntax of WebM), FTS (full-text search), GC (garbage collection), bam16 (16-bit binary angle), RIX (replay index), GZM (gzip member layout).

---


**Foundation review additions (10 December 2026).** Owner decisions in `00-shared-decisions.md` sections 2.10, 2.11 and 6 add these items to this milestone. The plan's first reconcile task folds them into its headings, work breakdown and exit checklist:
- The "release copy" export: capability values replaced by placeholders; sources, notes, authors and wall times dropped (shared decisions 2.10, sensitive data d).

## 1. Outcome and scope

### 1.1 Goal

Review any run instantly and branch from any moment. At the end of M12 a planner opens a stored run from the catalogue and sees its first frame within 1 s; drags the time slider and sees any tick within 50 ms; switches between ground truth and what each side knew without ever seeing in a side view what that side did not detect; reads the key events, filters the event list, sets bookmarks and draws annotations; compares the plan with what happened on the map and in a table; exports a printable report and a video clip, both bannered; and creates a branch at any tick that shares the parent's log byte for byte up to that tick, re-simulates at most 64 ticks, and continues as a live run on the Simulate page.

### 1.2 In scope

| # | Item | Build-plan source | Section |
|---|---|---|---|
| 1 | Replay reader over `TRK1` objects with a binary seek sidecar (`replay.idx`, the "log index file") and ranged reads of gzip members | WP 1; data line | 3.2, 3.3, 4.1 to 4.3 |
| 2 | Replay state equals simulation state at every tick; random scrub order equals a linear pass | Tests | 4.4, 10 |
| 3 | Key-event extraction and queries, indexed in `run_key_event`; user flags | WP 2; scope "key-event flags" | 3.5, 4.6 |
| 4 | Review page, scrubber with lanes and flags, bookmarks and annotations in `notes.json`, filters | WP 3; data line | 3.4, 4.7, 8 |
| 5 | Plan-against-outcome overlay and table | WP 4 | 4.8 |
| 6 | Per-side replay passing the view-leak test, catalogue IPC included | Verification; DB-23 | 4.5, 10.3 |
| 7 | Branching from a snapshot: shared content-addressed prefix, byte-identical log to the branch tick, at most 64 ticks re-simulated, model-version mismatch handling | WP 5; risks line | 3.6, 4.9 |
| 8 | Report export and clip export with banner; offline codec choice and verification; deterministic rendered frames | WP 6; technical choices | 3.7, 4.10, 4.11 |
| 9 | Gates: scrub 50 ms, open 1 s, frame 16.7 ms during playback | Gate | 5 |
| 10 | Aggregate-company fixture replays (milestone rule) | Rules for every milestone | 10.5 |

### 1.3 Out of scope

Batch statistics and charts (M13); tactic recording and live screen video (M14, which reuses the clip path, section 7.6); any evaluation of outcomes or model behaviour beyond showing logged records; networked review; editing a recorded run (a run is immutable; only `notes.json` changes); evaluation of decision-point triggers on recorded state (shown only if the log carries a record for it, section 13.2).

### 1.4 Changes against the build plan, and why

Nothing in the build plan's M12 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | "Replay reader over track and log index" becomes a reader over M8's content-addressed `TRK1` and log objects plus one binary sidecar per run, `replay.idx` (`RIX1`), which is outside every digest and rebuildable | SIM-LOG-08 puts the per-tick seek table in a binary sidecar; R5 D2 keeps it out of SQLite | SIM-LOG-08; DB-06; R5 D2 |
| 2 | Objects are several gzip members (`GZM-V1`: one member per 64-tick block, member sizes in a header extra field) instead of one member. **Built at M8** (M8 3.1, reconcile pass 10 December 2026): M8's sink and M9's writer write members from the start; M12 adds the block reader | One member cannot be read from the middle; per-block members make a block one ranged read and one inflate. Names and digests cover uncompressed bytes, so nothing digested changes | Shared 3.3 (codec may change); PERF-IO-02, -04 |
| 3 | The runner stores the scenario bundle it ran as a content-addressed object `<contentHash>.scn.zip` (**built at M8**, M8 3.1; M12 reads it for branching) | Branching and `sim:verify` must not depend on an editable bundle that may have changed since the run | SIM-LOG-07 pitfall; DB-03 |
| 4 | The run summary carries the key events and the run manifest carries `lineage` outside the digested `inputs`. The fields are **defined at M8** (M8 3.2, 3.7) and filled here, so M12 adds no summary or manifest version (final numbers: M8 3.11; v2 of both is M10's) | Catalogue rebuild never scans logs (R5 D10); a branch keeps the parent's inputs, so no new input reproduces the parent's digest | R5 D10; SIM-LOG-07 test |
| 5 | A branch continues as a live run on the Simulate page (M9), paused at the branch tick, and by default inherits the parent's later orders | A branch needs new orders; inheriting makes "no new input gives the parent's digest" testable | Build plan demo; SIM-LOG-07 |
| 6 | Clip export renders frames from replay deterministically (not real-time capture), encodes VP9 in WebM through WebCodecs, and muxes with an in-house WebM writer; H.264 only when a run-time check passes and the owner enables it | Reproducible frames; VP9 is royalty-free and bundled; Mediabunny is MPL-2.0, outside the licence allow-list | SIM-REC-05, -06; STD-DEP-03, -04 |
| 7 | Report export produces a PDF through M6's print pipeline plus canonical `report.json` and a key-event CSV | M6 hands on its print port; machine-readable output diffs cleanly (SIM-LOG-10) | M6 1.5; SIM-LOG-10 |
| 8 | The open gate is defined with the scenario's pack already mounted; open with a cold pack and index rebuild are recorded, not gated | M1's pack-open budget alone is 2 s; the build plan's 1 s cannot include it | M1 gate (pack open 2 s); PA-1 |
| 9 | Added: "regenerate for review" of runs recorded `log-only` | M13 keeps summaries only and must "open the median run" | M13 build-plan tests |
| 10 | Added: CLI commands `replay:index`, `replay:frame`, `replay:check`, `run:branch`, `review:key-events`, `fixtures:s9000` | Goldens and the S-9000 fixture need headless paths (STD-SCHEMA-03) | Section 7.7 |

Effect on size: the build plan says L. Items 2, 3, 6 and 9 add about 10 % [E].

### 1.5 What M12 receives and hands on

| From | Used for |
|---|---|
| M0 | `app://bundle` root registry with ranged reads; `defineChannel`; `Hasher`; `budgets.json`; Playwright mouse and touch projects; diagnostics record |
| M1 | `MapAdapter` (`camera`, `onIdle`, `live`, `createGeoJsonOverlay`), mount ids, frame bus |
| M3 | `resolveBanner(setting, facts, locale)`; canonical writers; command store pattern and autosave journal (IMP-19); scenario content hash; canonical zip writer; folding for search |
| M4, M5 | COA graphics and routes drawn in plan style |
| M6 | `PrintPort`, `PNode`, `toHtmlString()`, `main/print/print-service.ts` (hidden window, `printToPDF`, banner in header and footer) |
| M7 | Display buffer (`sim.ctrl`, three `sim.display` slots, `SEEK_TICK`, `SEEK_GEN`, `SEEK_ACK`), `SlotPublisher`, `readDisplayPair`, `LiveUnitFrameSource`, pacing shell, `KeyframeRing`, plan compiler for planned positions, `widgets/time-slider` |
| M8 | Run folder and object store, `RunManifestV1`, log envelope and descriptors (`log-types.ts`), chain, `TRK1`, `SNP1`, `RunSummaryV1`, `createSimulation`, `restore`, `sk_vis_rebuild`, `RunSink`, `sim:dump`, `0006_runs` with `parent_item_pk`, `parent_digest`, `branch_tick`, `n_key_events`, `n_notes` |
| M9 | Run lifecycle, Simulate page, per-side projectors and filtered display buffers, main's view state, event inspector widget, run writer in main, runs beside the scenario (assumed, M9) |
| M10 | `0007_review` (`event_type`, `run_key_event`, `run_note`), key-event record types and descriptor fields (assumed, M10) |
| M11 | Opposing COA and red-cell handover guard (assumed, M11) |

| To | Part |
|---|---|
| M13 | `openForReview({ kind: 'regenerate' })` for `log-only` runs; `KeyEventExtractor` over binary records, usable as batch measures; record-table queries |
| M14 | Clip pipeline: `ClipSpecV1`, `renderClip`, `MapAdapter.beginFixedRender`, `FrameTimeSource`, banner compositor, WebM muxer, codec probe (rendered video reuses it, build plan); record-table query for `cmd/issued` input records (tactic recording) |

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M12 | New or changed |
|---|---|---|
| `domain` | `RIX1` codec; run notes schema and note operations; branch-id rule; upcaster registry (the `GZM-V1` codec, `KeyEventTupleV1` and `BranchLineageV1` are M8's); key-event type registry; filter specification; report and clip schemas; frame-time arithmetic; compatibility check | Changed |
| `sim` | Replay reader (track decoder, log reader, record table, block cache, facts), replay projector, replay host in the sim worker, index writer and rebuilder, key-event extractor and queries, branch preparation and parent command source, replay probe for tests | Changed |
| `terrain` | None (plan overlay uses M7's mask path) | Unchanged |
| `crates/*` | None: track decoding is TypeScript plus native inflate (R4 kernel table: "It is the implementation") | Unchanged |
| `app` | Main: `~runs` mount, review service, notes store, indexer v2, clip file writer (the GZM writer is M8's). Renderer: `pages/review`, five feature slices, `widgets/time-slider` lanes, event inspector data source, map-canvas overlays, `shared/video`, `shared/worker-client/replay-client.ts`, `MapAdapter.beginFixedRender` | Changed |
| `tools` | `replay:*`, `run:branch`, `review:key-events`, `fixtures:s9000`, benchmarks | Changed |

FSD slices (STD-FSD-03 "pages first"; a slice moves down a layer only when a second consumer exists): `pages/review` (new); `features/scrub-timeline`, `features/filter-events`, `features/annotate-run`, `features/branch-run`, `features/export-review` (new; the build plan names the first and last); `entities/run` (M9, extended with the review read model and notes); `widgets/time-slider` (M7, gains lanes and flags; widgets cannot import widgets, so the timeline is not a second widget); `widgets/event-inspector` (M9, gains a review row source); `widgets/map-canvas` (plan overlay, trails, annotations, key-event markers); `shared/video` (new segment: encoder wrapper, codec probe, WebM muxer, compositor).

### 2.2 Processes and threads

| Host | Thread | Work in M12 |
|---|---|---|
| Main | Main | Mount run stores under `app://bundle/~runs/<mountId>/`; review service with view filtering; notes apply and atomic save; branch folders; clip file writes; print service |
| Main | Database worker (M0) | Run indexer v2: `run_key_event`, `run_note`, `search_fts`, branch columns |
| Renderer | Main | React, MapLibre, frame callback reading display slots; clip frame loop and encoder |
| Renderer | Sim worker (M7) | Replay host: ranged reads, inflate, decode, projection, event windows, key events, trails, plan overlay, branch preparation. Never replay and a live simulation at once |
| Renderer | Terrain workers | Mask tiles for the plan overlay (M7 path) |
| Utility process | Main (M8) | Regenerate `log-only` runs for review; index rebuild for CLI runs |

On four cores this is shared decision 3.5's plan unchanged: the review mode reuses the sim worker, which is idle when no run is live. The video encoder uses Chromium's own encoder threads during clip export only.

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

| Port | Purpose | Worker adapter | Node and test adapter |
|---|---|---|---|
| `RunByteSource` | Ranged reads of run files and objects | `fetch` with `Range` through `app://bundle/~runs/<mountId>/` (M0 4.6) | `FileHandle.read` positional (PERF-IO-04); recording fake counting reads by stream |
| `InflatePort` (M2) | Inflate one deflate body into a buffer | `DecompressionStream('deflate-raw')` | `node:zlib` `inflateRawSync` |
| `ReplaySink` | Receive decoded frames | `ReplayProjector` over M7's `SlotPublisher` | Array collector; `ReplayProbe` comparator |
| `CommandSource` (M8) | Commands for a branch | `ParentCommandSource` merged with M9's UI queue | Arrays |
| `HasherFactory` (M0) | Verify object digests and chain values | `sha256-wasm` | `sha256-node` |
| `FrameTimeSource` | Interpolation time for the unit layer | Wall clock (live) or clip clock (export) | Fake |
| `VideoEncoderPort` | Encode frames | WebCodecs `VideoEncoder` | Recording fake (frame hashes only) |

### 2.4 Module map

```
packages/domain/src/
  run/replay-index.ts          RIX1 encode/decode: header, sections, views (section 3.3)
  run/lineage.ts               + branchRunId (BRANCHID-V1); BranchLineageV1 is M8's
  run/run-notes.ts             RunNotesV1, NoteOp, applyNoteOps, canonical writer
  run/upcast.ts                upcaster registry by (type, v) (SIM-LOG-05); empty chains at v1
  review/key-event-types.ts    KEY_EVENT_TYPES registry, lanes, KEYEV-V1 parameters
  review/filter-spec.ts        ReplayFilterV1 (Specification as data), compileFilter
  review/compat.ts             checkBranchCompat(manifest, installed) -> CompatReport
  review/report.ts             AarReportV1, canonical JSON, CSV writer
  review/clip-spec.ts          ClipSpecV1, frameTick(i) exact arithmetic
packages/sim/src/
  replay/track-decoder.ts      TRK1 block view, seek and step (section 4.2)
  replay/block-cache.ts        LRU by bytes over decoded parts
  replay/log-reader.ts         parts -> lines -> records, upcast, vis filter
  replay/record-table.ts       scans of the RIX1 record table
  replay/facts.ts              display-fact keyframes and changes
  replay/replay-reader.ts      ReplayReader facade
  replay/replay-projector.ts   frame -> display slot (truth, side, plan ghosts)
  replay/replay-host.ts        sim-worker message handling, pacing, seek control words
  replay/index-writer.ts       RIX1 sections while a run is recorded (after the tick)
  replay/index-rebuild.ts      RIX1 from objects (SIM-LOG-08)
  review/key-events/extract.ts KEYEV-V1 over a RecordView (binary arena or parsed line)
  review/key-events/query.ts   key events by type, side, unit, tick range
  branch/prepare-branch.ts     compat check, restore, re-simulate, verify, seed the writer
  branch/parent-command-source.ts
  testing/replay-probe.ts      captures truth and side rows per tick during a run
packages/app/src/
  main/protocol/run-range.ts           ~runs mount, path allow-list, ranges
  main/review/review-service.ts        review:* channels, view state, branch folders
  main/review/notes-store.ts           apply ops, atomic save, journal
  main/storage/indexers/run-indexer.ts v2 (key events, notes, lineage)
  main/review/clip-file-writer.ts      streamed writes of encoded chunks to the chosen file
  renderer/pages/review/{ui,model,index.ts}
  renderer/features/{scrub-timeline,filter-events,annotate-run,branch-run,export-review}/
  renderer/entities/run/model/{review-read-model.ts,notes-model.ts}
  renderer/widgets/time-slider/        + lanes, flags, playhead line
  renderer/widgets/event-inspector/    + ReviewRowSource
  renderer/widgets/map-canvas/review/  plan-overlay.ts, trails.ts, annotations.ts, key-event-markers.ts
  renderer/shared/video/               encoder.ts, codec-probe.ts, webm-muxer.ts, compositor.ts, render-clip.ts
  renderer/shared/worker-client/replay-client.ts
  renderer/shared/map-adapter/fixed-render.ts
  workers/sim.worker.ts                + replay mode wiring
packages/tools/src/cli/
  replay-index.ts, replay-frame.ts, replay-check.ts, run-branch.ts, review-key-events.ts, fixtures-s9000.ts
```

### 2.5 Data flow

**Record (M8 runner, extended).** After each tick, besides encoding the log, `index-writer.ts` appends the tick row and one record-table row per record from the same binary arena, and `extract.ts` feeds key events. At segment close M8's GZM writer stores each object as members (section 3.2). At finish the runner writes `replay.idx` and fills the summary's key-event and index fields (M8 3.7); M8's runner already stored the `.scn.zip` object at start.

**Open.** The Review page asks main for the run (`review:open`, an opaque catalogue item id). Main resolves the run store root, mounts it, reads `run.json`, `summary.json`, `notes.json` and the `replay.idx` header, filters key events and notes for the window's view (DB-23), and answers with the mount id and the filtered facts. The renderer posts `replay-open` to the sim worker, which reads the index sections it needs, fetches the first block, publishes tick 0 and answers `replay-ready`. Plan-overlay preparation and the record-table load continue in the background.

**Scrub.** As M7: the slider writes `SEEK_TICK`, bumps `SEEK_GEN` and `WAKE`; the replay host finds the block, takes it from the cache or reads and inflates one member, decodes the rows at the tick, projects into a slot with `DISCONTINUITY`, and writes `SEEK_ACK`.

**Play.** M7's pacing shell steps replay ticks; the decoder adds one delta per column per tick.

**Branch.** `features/branch-run` asks main to prepare a child folder; the sim worker restores the snapshot at or before the branch tick, re-simulates at most 63 ticks while comparing bytes with the parent, seeds the child's writer with the shared prefix, and hands the live simulation to M9's run session, paused at the branch tick.

**Export.** Report: composed in the renderer, printed by main (M6). Clip: frames rendered through `beginFixedRender`, encoded with WebCodecs, muxed to WebM, streamed to main.

---

## 3. Data design

All binary files are little-endian; all text files are canonical (M3 section 3.1: UTF-8, LF, final newline, integers only, keys in UTF-16 code-unit order). Nothing added here is under a run digest: `replay.idx`, `notes.json`, the summary's key events, `lineage` and exports are derived or user data (SIM-LOG-08, SIM-LOG-10).

### 3.1 Run folder after M12

```
<store>/                                   M9 keeps one store beside each scenario (assumed, M9: "<scenario>.runs/")
  objects/<aa>/<sha256>.log.gz             M8; GZM-V1 members (section 3.2)
  objects/<aa>/<sha256>.trk.gz             M8; GZM-V1, one member per block
  objects/<aa>/<sha256>.snp.gz             M8; GZM-V1, one member
  objects/<aa>/<contentHash>.scn.zip       M8: the scenario bundle as run (M3 canonical zip, content-class files only)
  runs/<runId>/run.json                    M8; `lineage` set when the run is a branch (section 3.6)
  runs/<runId>/chain.jsonl                 M8
  runs/<runId>/summary.json                M8; key events and index filled here (section 3.5)
  runs/<runId>/meta.json                   M8
  runs/<runId>/replay.idx                  NEW: RIX1 seek and query sidecar (section 3.3)
  runs/<runId>/notes.json                  NEW: bookmarks and annotations (section 3.4); absent until the first note
```

The `.scn.zip` object is named by M3's scenario content hash (SHA-256 over the sorted list of content-class file digests), not by the SHA-256 of the zip bytes, because zip container bytes are not part of M3's byte-stability promise. A reader recomputes the content hash from the unpacked files and refuses a mismatch. It is written once per distinct content hash, by the runner, before tick 0 (M8 3.1).

### 3.2 `GZM-V1`: gzip members with a part table

Built at M8 (M8 3.1: codec in `domain/src/run/gzip-members.ts`, writer in M8's sink and M9's run writer); the byte table below is the format's definition, kept here beside the reader that depends on it.

Each object is split at writer-chosen boundaries into parts; each part is one gzip member (RFC 1952). Concatenated, the members inflate to exactly the object's bytes, so any multi-member gzip reader still works and the object name (SHA-256 of the uncompressed bytes) is unchanged.

| Object | Parts |
|---|---|
| Log segment | 4 parts at the first byte of ticks `256 i + 64 j` (fewer in a short last segment) |
| `TRK1` segment | Part 0: header (64 bytes) and block table (`8 × blockCount`); parts 1 to 4: one block each, in block-table order |
| `SNP1` | One part |

**Member 0 header** (every byte fixed, so the same deflate output gives the same file):

| Byte | Size | Value |
|---|---|---|
| 0 | 2 | `1f 8b` |
| 2 | 1 | CM = 8 (deflate) |
| 3 | 1 | FLG = `0x04` (FEXTRA only) |
| 4 | 4 | MTIME = 0 |
| 8 | 1 | XFL = 0 |
| 9 | 1 | OS = 255 |
| 10 | 2 | XLEN = `8 + 8 n` |
| 12 | 2 | SI1 `T` (0x54), SI2 `K` (0x4B) |
| 14 | 2 | LEN = `4 + 8 n` |
| 16 | 1 | GZM version = 1 |
| 17 | 1 | reserved = 0 |
| 18 | 2 | n = part count (1 to 8,191) |
| 20 | `8 n` | per part j: `memberBytes u32` (whole member: header, deflate body, 8-byte trailer), `rawBytes u32` |

Members 1 to n − 1 have FLG = 0 and a 10-byte header. The writer deflates parts 1 to n − 1 first, then part 0, whose own `memberBytes` is `20 + 8 n + deflateLen + 8`. Member j starts at `Σ memberBytes[0..j−1]`. Compression is `deflate-raw` level 1 (as M8), CRC-32 by `zlib.crc32`. A reader that finds no `TK` field treats the object as one part (any single-member object, such as one written by an external tool; section 4.1). `docs/formats/gzm-v1.md` documents it; `sim:dump --members` prints the table.

### 3.3 `replay.idx` (`RIX1`)

Written by the runner at finish from data it already holds (section 4.6), rebuilt by `replay:index` or silently on open when missing or stale (SIM-LOG-08). The header names the chain value it describes; if it differs from the last `chain.jsonl` line the index is stale and rebuilt. If index and objects disagree, the objects win.

**Header, 128 bytes.**

| Byte | Type | Field |
|---|---|---|
| 0 | 4 bytes | magic `52 49 58 31` ("RIX1") |
| 4 | `u16` | version = 1 |
| 6 | `u16` | flags: bit 0 run complete, bit 1 record table present, bit 2 facts present, bit 3 built by rebuild |
| 8 | `u32` | ticks recorded (`lastTick + 1`) |
| 12 | `u32` | tick length, ms |
| 16 | `u32` | segment count |
| 20 | `u32` | stream count (1 truth + up to 4 sides) |
| 24 | `u32` | record count |
| 28 | `u32` | section count |
| 32 | 32 bytes | last chain value `h(last)` |
| 64 | 32 bytes | manifest digest |
| 96 | `u16` | key-event rule version (`KEYEV-V1` = 1) |
| 98 | `u16` | type-table length |
| 100 | 28 bytes | reserved, 0 |

Then a section table of 16-byte entries (`id u32`, `offset u32`, `length u32`, `count u32`), then the sections in id order. Sections 1 to 6 sit in the first part of the file so that one ranged read of `offset(7)` bytes opens a run.

| Id | Section | Entry | Content |
|---|---|---|---|
| 1 | `streams` | 8 bytes | `kind u8` (0 truth, 1 side), `side u8` (255 truth), `reserved u16`, `maxRows u32` (largest block row count, for buffer sizing) |
| 2 | `objects` | 48 bytes | `segment u32`, `kind u8` (1 log, 2 trk, 3 snp), `stream u8`, `memberCount u16`, `firstMember u32`, `tick u32` (segment `t0`, or the snapshot tick), `digest` 32 bytes |
| 3 | `members` | 16 bytes | `memberOffset u32`, `memberBytes u32`, `rawOffset u32`, `rawBytes u32` |
| 4 | `types` | 40 bytes | log type name (ASCII, zero-padded, 32 bytes), `v u8`, `lane u8`, `keyType u16`, `subjectField u8`, `factCol u8` (255 none), `reserved u16`; in the order of M8's descriptor table, which is the record's `typeIdx` |
| 5 | `keyEvents` | 32 bytes | `seq u32`, `tick u32`, `keyType u16`, `side i8` (−1 none), `vis u8`, `subject u32` (entity stable id, or `0x8000_0000 \| localTrack`), `xMm i32`, `yMm i32`, `aux i32` (type-specific, for example lateness in ms), `flags u32` |
| 6 | `ticks` | 16 bytes | `logRawOffset u32` (within the segment's log object), `firstSeq u32`, `recordCount u32`, `stateHash u32` (M8 `ticks.h32` value when present, else 0) |
| 7 | `records` | 16 bytes | `lineRawOffset u32`, `typeIdx u16`, `vis u8`, `kind u8` (bits 0 and 1: input, derived, note; bit 2 key), `subject u32`, `cause u32` (`0xFFFF_FFFF` none); `seq` is the entry index |
| 8 | `facts` | variable | Per truth block: `u8` keyframe per fact column and row, then changes `{ tickOffset u16, col u8, value u8, row u32 }` sorted by (tickOffset, row, col) |

A record's tick comes from a binary search of `firstSeq`; its line is `[lineRawOffset, next lineRawOffset)` in its segment's log object. `subject` is the type's declared subject field (M8 descriptors gain `subjectField`, additive).

Size for S-9000 (F-1000-typical, 9,000 ticks) [A on E]: sections 1 to 5 about 30 KB; `ticks` 144 KB; `records` at 100,000 to 400,000 records 1.6 to 6.4 MB; `facts` under 0.2 MB. Total under 7 MB against about 50 MB of stored objects (M8 5.3). F-platoon: about 0.4 MB.

### 3.4 Bookmarks and annotations: `notes.json`

```ts
// domain/src/run/run-notes.ts
export const NoteGeometryV1 = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('point'), at: LatLonE8 }),
  z.strictObject({ type: z.literal('line'), at: z.array(LatLonE8).min(2).max(256) }),
  z.strictObject({ type: z.literal('area'), at: z.array(LatLonE8).min(3).max(256) }),
]);
export const RunNoteV1 = z.strictObject({
  uid: z.string().regex(/^n[1-9][0-9]{0,5}$/),        // from nextNoteId; never a clock or random value (M3 rule)
  kind: z.enum(['bookmark', 'annotation']),
  tick: z.int().min(0), untilTick: z.int().min(0).nullable(),   // annotation shown in [tick, untilTick]; null = 60 s of sim time
  vis: z.int().min(0).max(15),                         // view it was written in: 0 umpire, else 1 << side (DB-23)
  author: z.string().max(80), text: z.string().max(4_000),
  seq: z.int().min(0).nullable(),                      // a log record this note flags as key ("user flag")
  geometry: NoteGeometryV1.nullable(),                 // stored in WGS 84 like every M4 graphic; analysed in grid mm
  colour: z.int().min(0).max(7),                       // index into a fixed accessible palette
  camera: CameraPoseV1.nullable(),                     // a bookmark restores the view
  filter: ReplayFilterV1.nullable(),                   // a bookmark may restore the event filter
  createdAtMs: z.int(), updatedAtMs: z.int(),          // wall times: allowed, the file is under no digest
});
export const RunNotesV1 = z.strictObject({
  kind: z.literal('run-notes'), schemaVersion: z.literal(1), runId: Hex32,
  nextNoteId: z.int().min(1),
  notes: z.array(RunNoteV1).max(10_000),               // sorted by uid number
});
export type NoteOp =
  | { op: 'add'; note: Omit<RunNoteV1, 'uid' | 'createdAtMs' | 'updatedAtMs'> }
  | { op: 'update'; uid: string; patch: Partial<Pick<RunNoteV1, 'text' | 'tick' | 'untilTick' | 'geometry' | 'colour' | 'camera' | 'filter'>> }
  | { op: 'delete'; uid: string }
  | { op: 'share'; uid: string; vis: number };          // umpire view only; widens vis after confirmation
export function applyNoteOps(doc: RunNotesV1, ops: readonly NoteOp[], view: ViewMask, nowMs: number): Result<RunNotesV1, NoteOpError>;
```

The renderer never writes the file. It sends operations; main applies them to the full file (which the renderer has only seen filtered), saves atomically through M3's bundle-store code, journals the operations for crash recovery (IMP-19) and re-indexes the run's notes in one transaction. `applyNoteOps` refuses an operation on a note whose `vis` the view cannot see and any `add` whose `vis` is not the view's own mask (`note.vis-forbidden`). Undo and redo run in the renderer over inverse operations (M3 command pattern, SIM-EDT-01).

`ReplayFilterV1` (Specification as data, STD-PAT-12): `{ types: string[] | null, lanes: LaneId[] | null, sides: number[] | null, subjects: number[] | null, tickRange: [number, number] | null, keyOnly: boolean, text: string | null }`; `compileFilter` turns it once into a predicate over record-table rows (section 4.7).

### 3.5 Run summary key events and key-event types

The summary fields `keyEvents` (`KeyEventTupleV1[]`, at most 20,000), `keyEventRule`, `lineage` and `index` are defined at M8 (M8 3.7, folded there at the reconcile pass, 10 December 2026), so M12 adds no summary version; v2 of the summary is M10's (M8 3.11). M12 fills them: `keyEventRule = ['KEYEV-V1', 1]`, `index = { version: 1, bytes }`.

```ts
// domain/src/run/run-summary.ts (M12 addition)
export function withKeyEvents(s: RunSummary, ev: KeyEventTupleV1[], idx: { version: 1; bytes: number }): RunSummary;
```

A summary with `keyEventRule: null` (runs made before M12) is filled by main after the first index build and rewritten atomically, because the summary is derived data. Key-event types are a registry in `domain/src/review/key-event-types.ts`; M12 ships generic types only:

| Key | Produced from | Lane | Vis |
|---|---|---|---|
| `run.start`, `run.end` | `run/start`, `run/end` | none | all |
| `contact.first` | First `per/track-new` of side s in the run | `detections` | side s |
| `contact.lead` | Side s's first contact precedes side r's; `aux` = lead in ms | `detections` | 0 (umpire) |
| `track.lost` | `per/track-drop` | `detections` | side |
| `order.refused` | `cmd/refused` | `orders` | issuer's side |
| `leg.late` | `move/arrived` with `actualMs − plannedMs ≥ 120,000`; `aux` = lateness ms | `movement` | own side |
| `move.held` | An entity continuously blocked for 60,000 ms (`move/blocked` without `move/unblocked`) | `movement` | own side |
| Declared | Any record whose descriptor declares `key` (M10 rulings and overrides, M11 rule firings) (assumed, M10, M11) | Descriptor `lane` | Record's `vis` |

Thresholds belong to `KEYEV-V1` and are listed in `docs/assumptions/review.md`; a change is a new version and the index rebuilds. Lanes: `orders`, `movement`, `detections`, `engagements`, `decisions`, `comms`, `other` (the mock-up's rows); M10 and M11 assign their own types to lanes. User flags are notes with `seq` set; the timeline merges them with key events, and they are indexed in `run_note`, not in `run_key_event`.

### 3.6 Manifest lineage and branch identity

`BranchLineageV1` and the manifest's `lineage` field (outside the digested `inputs`, `null` except for branches) are defined at M8 (M8 3.2, folded there at the reconcile pass), so M12 adds no manifest version; v2 of the manifest is M10's (M8 3.11). M12 defines what the fields mean and sets them: `snapshotTick = 64 × floor(branchTick / 64)`; `sharedSegments = k = floor(branchTick / 256)`, segments 0 to k − 1 being the parent's objects; `sharedChainHex = h(k − 1)`, or the manifest digest when k = 0; `inherit` selects which of the parent's later orders the branch keeps; `uiSourceSeqBase` is the parent's largest `sourceSeq` plus 1.

`inputs` is copied from the parent unchanged, so `manifestDigest`, `h(-1)` and the shared chain values are the parent's, and a branch with no new input and `inherit: 'all'` has the parent's run digest (SIM-LOG-07 test). `lineage`, like `provenance`, is outside the digest; it is informative, and `sim:verify` checks it against the chain.

**`BRANCHID-V1`** (pending the owner question in `README.md` on `RUNID-V1` versus `BRANCHID-V1`). M8 derives `runId` from the manifest digest, which a branch shares with its parent, so a branch takes `runId = hex(SHA-256("TKBRANCH\x01" ‖ parentRunId(16 bytes) ‖ u32le(branchTick) ‖ u32le(n)))[0..32]`, where n is 1 plus the number of existing branch folders of that parent at that tick (main checks the folder and increments n until it is free). If M9 defines a rule for repeated interactive runs with equal inputs, M12 uses that rule instead (section 13.2). Such a rule now exists as M8's `RUNID-V1` (folded from M9), whose random form covers `origin: 'branch'`; which rule branches use is an open question in the README until the owner decides.

### 3.7 Report and clip records

```ts
// domain/src/review/report.ts
export const AarReportV1 = z.strictObject({
  kind: z.literal('aar-report'), schemaVersion: z.literal(1), locale: z.enum(['en', 'el']),
  view: ViewIdV1,                                        // { kind: 'umpire' } | { kind: 'side', side: 0..3 }
  run: z.strictObject({ runId: Hex32, runDigest: Hex64.nullable(), manifestDigest: Hex64, seedHex: Hex16,
    scenario: z.strictObject({ uid: Hex32, contentHash: Hex64, coaIds: z.array(CoaId) }), simVersion: z.string(),
    modules: z.array(z.tuple([z.string(), z.string(), z.string(), z.enum(['placeholder', 'supplied'])])),
    assumptionHash: Hex64, placeholder: z.boolean(), lineage: BranchLineageV1.nullable() }),
  banner: z.array(z.string()).min(1),                    // resolveBanner output; the placeholder line cannot be removed
  window: z.tuple([Count, Count]),
  keyEvents: z.array(KeyEventTupleV1), notes: z.array(RunNoteV1),        // both filtered for the view
  legs: z.array(z.strictObject({ unit: Count, leg: Count, plannedStartMs: z.int(), plannedEndMs: z.int(),
    actualStartMs: z.int().nullable(), actualEndMs: z.int().nullable() })),
  images: z.array(z.strictObject({ tick: Count, file: z.string().regex(/^img-[0-9]{3}\.png$/), sha256: Hex64 })),
});
// domain/src/review/clip-spec.ts
export const CameraPoseV1 = z.strictObject({ center: LatLonE8, zoomQ8: z.int().min(0).max(24 * 256),
  bearingBam16: z.int().min(0).max(65_535), pitchDeg: z.int().min(0).max(60) });
export const ClipSpecV1 = z.strictObject({
  kind: z.literal('clip-spec'), schemaVersion: z.literal(1), runId: Hex32, view: ViewIdV1,
  t0: Count, t1: Count,                                  // ticks, t0 < t1
  fps: z.union([z.literal(24), z.literal(25), z.literal(30)]),
  simMsPerVideoS: z.int().min(250).max(3_600_000),       // 1,000 = real time; 60,000 = 60x
  size: z.enum(['1280x720', '1920x1080']), codec: z.enum(['vp9', 'av1', 'h264']), bitrateKbps: z.int().min(500).max(20_000),
  camera: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('fixed'), pose: CameraPoseV1 }),
    z.strictObject({ kind: z.literal('keyed'), keys: z.array(z.strictObject({ tick: Count, pose: CameraPoseV1 })).min(2).max(64) }) ]),
  layers: z.strictObject({ plan: z.boolean(), trails: z.boolean(), annotations: z.boolean(), keyEvents: z.boolean(), labels: z.boolean() }),
});
```

The report folder holds `report.pdf`, `report.json` (canonical `AarReportV1`), `key-events.csv` (RFC 4180, UTF-8 with BOM for spreadsheet tools, decimal point, ISO tick times) and the PNG frames it cites. A clip writes `<name>.webm` (or `.mp4`) and `<name>.clip.json`: the spec, the run identity, the codec string actually used, frame count, the banner lines and the SHA-256 of the video file (a record, never a golden).

### 3.8 Database

No migration. M10 applies `0007_review` with R5's DDL for `event_type`, `run_key_event` and `run_note` (assumed, M10); `0006_runs` already has the branch and count columns. M12 raises the run indexer to version 2, which re-indexes every run once (M4's version-bump mechanism) in one `BEGIN IMMEDIATE` transaction per run (DB-18):

| Table | Filled from |
|---|---|
| `event_type` | Key-event registry and declared types (`type_key`, `is_key = 1`), inserted on first use |
| `run_key_event` | `summary.json` `keyEvents`: `seq`, `tick`, `type_pk`, `vis`, `side`, `entity_id` (subject when it is a stable id; null for track ids), `x_mm`, `y_mm` |
| `run_note` | `notes.json`; `search_fts` row `note_pk × 2 + 1` with the folded text in `body` (R5 DB-30 folding) |
| `run` | `n_key_events`, `n_notes`, `has_track`, and for branches `parent_item_pk` (parent found by its run id), `parent_digest` = `sharedChainHex` bytes, `branch_tick` |

Statements served to the renderer (prepared, typed, DB-23): the handler takes the view from main's own run-view state (assumed, M9), never from the request, and uses a different statement per view kind, so a side statement cannot select `entity_id`:

```sql
-- review.keyEvents.side   (:mask = 1 << side)
SELECT k.seq, k.tick, t.type_key, k.side, k.x_mm, k.y_mm
FROM run_key_event k JOIN event_type t ON t.type_pk = k.type_pk
WHERE k.item_pk = :run AND (k.vis & :mask) <> 0 ORDER BY k.seq;
-- review.keyEvents.umpire
SELECT k.seq, k.tick, t.type_key, k.side, k.entity_id, k.x_mm, k.y_mm
FROM run_key_event k JOIN event_type t ON t.type_pk = k.type_pk WHERE k.item_pk = :run ORDER BY k.seq;
-- review.runsWithEvent: runs of a scenario where a key event happened before a tick (index run_key_event_type)
SELECT DISTINCT k.item_pk FROM run_key_event k JOIN run r ON r.item_pk = k.item_pk
WHERE k.type_pk = :type AND k.tick < :beforeTick AND r.scenario_item_pk = :scenario AND (k.vis & :mask) <> 0;
-- review.notes.search (side view; umpire omits the vis term)
SELECT n.note_pk, n.item_pk, n.tick, n.kind FROM search_fts f JOIN run_note n ON n.note_pk = (f.rowid - 1) / 2
WHERE search_fts MATCH :q AND f.rowid % 2 = 1 AND (n.vis & :mask) <> 0 ORDER BY bm25(search_fts) LIMIT 50;
```

R5 measured the first query at 0.2 ms and notes by tick at 59 µs (DB-33 queries 15, 16).

### 3.9 Versions

| Thing | Version | Rule |
|---|---|---|
| `GZM-V1` | 1 (M8) | Reader accepts single-member objects as one part |
| `RIX1` | 1 | Derived; a reader that finds an unknown version rebuilds |
| `run-notes` | 1 | Zod strict; newer refused (STD-SCHEMA-02) |
| `run-summary` | Unchanged (v1 M8, v2 M10; M8 3.11) | Key-event and index fields filled; rewritten by main after indexing |
| `run-manifest` | Unchanged (v1 M8, v2 M10; M8 3.11) | `lineage` set for branches; `inputs` unchanged |
| `KEYEV-V1` | 1 | Thresholds and rules; a change rebuilds indexes and summaries |
| `BRANCHID-V1` | 1 | Not under any digest |
| `aar-report`, `clip-spec` | 1 | Export records |
| Log upcasters | empty at v1 | A frozen fixture per released log version, read by the current reader forever (SIM-LOG-05) |
| Catalogue | run indexer v2 | No migration |

---

## 4. Algorithms and kernels

Everything is TypeScript. Track decoding is integer additions and native inflate, which R4's kernel table assigns to TypeScript ("it is the implementation"); no Rust kernel and no ABI change are added. Replay reads recorded bytes and never calls a model, so it needs no determinism rules beyond exact integer decoding; branching re-runs M8's engine unchanged.

### 4.1 Locating and reading a block

Input: stream s, tick t. `seg = floor(t / 256)`, `blk = floor((t mod 256) / 64)`, `k = t mod 64`. The `objects` section gives the `TRK1` object of (seg, s) and its member range; member `1 + blk` is the block. Steps: (1) block cache lookup by (object digest, part); (2) on a miss, one ranged read of `memberBytes` at `memberOffset` through `RunByteSource`; (3) parse the 10-byte member header (or member 0's longer one), hand the deflate body to `InflatePort`, check the CRC-32 and length from the trailer (`replay.corrupt` on mismatch, naming the object); (4) insert into the cache. Part 0 (header and block table) is read once per object and cached with it. Single-member objects (written before GZM-V1) are inflated whole on first touch and split at the block table. Complexity O(block bytes); about 100 to 150 KB compressed [E] and 467 KB raw at 1,000 entities [A: 64 × 7 × 1,000 + 11 × 1,000 + 8,000].

**Cache.** `BlockCache` holds decoded parts keyed by object digest and part, LRU by bytes, cap 64 MiB in review mode (140 truth blocks at 1,000 entities, nearly all of S-9000). Compressed bytes are not cached; the operating system's page cache is the second level (PERF-IO-04). **Prefetch.** During play, at `k = 48` the host requests the next block at low priority; a seek cancels pending prefetches (latest wins).

### 4.2 Track decoding: seek and step (`replay/track-decoder.ts`)

A `TrackBlockView` wraps one decoded block without copying: typed-array views over row ids, keyframe columns, presence bits, per-row deltas and escapes (layout from M8 3.5). Two operations fill a caller-owned `ReplayRows` buffer (`id u32`, `x i32`, `y i32`, `heading u16`, `state u8`, `present u8`, capacity `maxRows`):

- **Seek** `decodeAt(view, k, out)`: for each row r, start from the keyframe and apply deltas 0 to k − 1: `x += dx`, `y += dy`, `h = (h + dh) & 0xFFFF`; a delta of −32,768 means "take the escape entry (r, j)", found by a cursor over the escape list, which is sorted by (row, tick offset); `state` is the stored value at k; presence is bit r of tick k. Cost O(rows × k): at most 63 × 1,000 × 3 = 189,000 additions [A].
- **Step** `advance(view, out)`: from tick k to k + 1, one addition per column per row; across a block boundary the next block's keyframe is copied.

Determinism note: decoding is exact integer arithmetic; the result for (stream, t) is independent of the seek history because `decodeAt` starts from the keyframe every time and `advance` is checked against `decodeAt` in checked builds every 64th step (the "random scrub equals linear pass" property, section 10.2). Reference: `sim:dump --track` (M8) is the slow, obvious decoder used as the test oracle.

### 4.3 Log reader, record table and event windows

The `records` section answers every list and filter without parsing JSON: a filter is compiled once to a predicate over `(typeIdx, vis, kind, subject)` plus a tick range turned into a seq range by binary search of `ticks` (section 4.7). The event inspector asks for windows of rows; the host finds the window through per-filter checkpoints (one per 4,096 matches), parses only the window's lines with `JSON.parse` (edge, not hot path; PERF-IO-08), upcasts them (SIM-LOG-05), and posts compact rows as transferred typed arrays plus a string table. Records whose `vis` lacks the view's bit are never parsed in a side view (section 4.5). Full scan cost: 400,000 rows × about 2 ns = 0.8 ms [E].

**Facts.** For display-relevant state that the track does not carry (an entity's condition class from M10, assumed), the `facts` section holds a keyframe per truth block and a change list; `factsAt(t)` copies the keyframe and applies changes with `tickOffset ≤ k`. Without declared fact columns the section is empty and the map shows track state only.

### 4.4 "Replay state equals simulation state"

Defined precisely, because the track is derived data (SIM-LOG-09 pitfall). For every tick t of a recorded run:

1. Truth rows from `decodeAt` equal the store at the end of tick t: stable id, `posX`, `posY`, `heading`, the M8 truth state byte, presence; in ascending stable id.
2. Each side's rows equal that side's picture and own units as `record.emit` wrote them: local ids, positions, refreshed bit and age class.
3. Facts equal the corresponding store columns.
4. At every snapshot tick, `SNP1` restored into a fresh simulation and re-encoded gives identical bytes, and its state columns equal the store's.

`testing/replay-probe.ts` is a `KeyframeSink`-shaped probe attached to `record.emit` in test runs; it copies items 1 to 3 every tick into an in-memory table. `replay:check <runDir>` re-simulates the run from `run.json`, the `.scn.zip` object and the input records with the probe attached, then opens the stored run with the reader and compares all ticks, in order and then in a random order (section 10.1).

### 4.5 Per-side replay without leaks

The view is a capability, not a flag (SIM-PER-02). `ReplayReader.open(run, view)` returns a reader bound to one view: `{ kind: 'umpire' }` may read every stream; `{ kind: 'side', side }` holds only the side stream's object list and a record filter with `vis & (1 << side) ≠ 0`, and has no method that names another stream. Switching view disposes the reader, purges the block cache of other streams, clears all three display slots (`SlotPublisher.clear()`, M7) and opens a new one, so the renderer sees a blank frame between views (SIM-PER-03). Own units are projected by stable id and tracks by `0x8000_0000 | localId` with M9's generic track symbol and age class (assumed, M9). Main filters every catalogue answer by its own view state (DB-23). The plan overlay in a side view shows only that side's COA; the opposing side's plan (M11) appears only in the umpire view. A run made in red-cell mode opens in the side that last held the screen, and the umpire view needs M11's handover confirmation (assumed, M11).

### 4.6 Index writing and key-event extraction

**While recording.** `index-writer.ts` runs in `record.emit` after the log encoder, over the same binary arena (M8 3.3): per tick one `ticks` row (offset known from the encoder), per record one `records` row; at segment close the GZM writer returns member tables for the `objects` and `members` sections. No string is built; rows go into growable typed arrays outside the tick's zero-allocation scope, which ends at commit (IMP-10 applies to systems, section 9.1). **Rebuild** (`index-rebuild.ts`): inflate each object once, split log lines, parse each line's envelope fields only (a small scanner for `"seq"`, `"tick"`, `"type"`, `"v"`, `"vis"`, `"kind"`, `"cause"` and the subject field), and rebuild every section; the result must equal the written index byte for byte except header flag bit 3 (SIM-LOG-08 test).

**`KEYEV-V1` extractor.** One pure state machine over a `RecordView` (binary arena row or parsed line; same code for both paths), in seq order, with per-run state: first-contact tick per side, blocked-since tick per entity (a `Uint32Array` by slot), and nothing else. It emits `KeyEventTupleV1` rows for the table in section 3.5 and for any record type whose descriptor declares `key`. Cost O(records). Output order is seq order, so the extractor is deterministic and the summary is byte-stable. M13 can run it in `log-only` batch mode over the same arena to turn key-event times into measures.

### 4.7 Filters and queries

`compileFilter(spec, typeTable)` produces a `RecordPredicate` with precomputed bitsets: a 64-bit mask over type indices (two `u32` words per 64 types), a lane mask, a side mask, a sorted subject list (binary search), a seq range, and `keyOnly`. Text filters apply only to parsed windows. Queries in `review/key-events/query.ts` read the `keyEvents` section: by type set, lane, side, subject, tick range; results feed timeline flags, lane ticks and the key-event panel. The timeline lanes are drawn from a per-lane histogram of record ticks over 512 buckets computed once per filter by one record-table scan, so a run of any length draws in constant work.

### 4.8 Plan against outcome

| Element | Source | Algorithm |
|---|---|---|
| Planned routes and graphics | COA from the `.scn.zip` object (M4, M5) | Drawn by M4's renderer in plan style (dashed, 70 % opacity) |
| Planned positions at t ("ghosts") | M7 plan compiler and playback over the same COA | Pre-roll in the sim worker after the first replay frame, in slices of 256 ticks that yield to seeks; then `KeyframeRing.restoreAtOrBefore(t)` and at most 63 silent steps per seek; rows published with display flag `PLAN` (bit 7, assumed free after M9) |
| Actual trails | Track blocks of the selected units over a window (default the last 10 min, or the whole run) | Background decode of the needed blocks; one point per tick, simplified to one per cell crossing; cached per (unit, window) |
| Leg timing table | `move/leg-start`, `move/arrived` records (`plannedMs`, `actualMs`, M8) and the COA legs | Join by (unit, leg); difference in ms; late flagged by `KEYEV-V1` |
| Deviation at t | Ghost centroid against actual centroid per unit | `isqrt53` of squared distance in mm; shown in the inspector and the table |

The overlay is a comparison aid; it computes no outcome and states "plan as rehearsed (M7), not adjudicated".

### 4.9 Branching

Input: parent run, branch tick B, inherit option. Output: a child run folder and a live paused simulation at B.

1. **Compatibility** (`checkBranchCompat`, pure, in `domain`). Compare the parent manifest with the installed build: `simVersion` (schedule hash included), `layoutHash`, `formats`, `eventSchema`, every module's content hash, kernel ABI. Any difference refuses the branch with a report naming each item, "recorded" against "installed". Not blocking, shown as information: kernel set (provenance only); capability tables edited since the run (the branch uses the run's `.bind.json` object, M8 3.2). Also required: the `.scn.zip` object (else `branch.scenario-missing`) and a mounted pack with the manifest's content hash (else `branch.pack-missing`). Replay itself never needs any of these, so a refused branch still replays, and the page says so (SIM-LOG-05, build-plan risk line).
2. **Restore.** `S = 64 × floor(B / 64)`; read the `SNP1` object at S; `compileRun` from the stored inputs; `createSimulation`; `restore(snp)`; `sk_vis_rebuild` (M8 4.8.5).
3. **Re-simulate** ticks S to B − 1 (at most 63) with the parent's input records as the command source; after each tick compare the encoded log bytes with the parent's bytes for that tick (via `ticks` offsets). A mismatch aborts with `branch.diverged` naming the tick: it means the installed engine is not the recording engine despite equal hashes, a defect.
4. **Seed the child writer.** Segments 0 to k − 1 (k = floor(B / 256)) are listed in the child's `chain.jsonl` as the parent's lines, the same objects. Segment k is written fresh: its log buffer starts with the parent's bytes for ticks 256k to B − 1 (copied from the parent's parts, then verified as in step 3 for S to B − 1), its track builders start with the parent's decoded rows from 256k, and its snapshot list starts with the parent's snapshot objects at ticks below B. The child's chain therefore equals the parent's up to `h(k − 1)` by construction, and its log is byte-identical to the parent's to B by verification.
5. **Commands after B.** `ParentCommandSource` yields the parent's `cmd/issued` input records with `issuedTick ≥ B` (mode `all`), none (`none`), or all except those for listed units (`all-except`), at their original ticks with their original `source` and `sourceSeq`; new UI commands get `sourceSeq ≥ uiSourceSeqBase`, so ordering by (side, source, sourceSeq) never ties (M8 4.3).
6. **Hand over** to M9's run session in state `paused` at tick B (assumed, M9: a session can start from a restored simulation); the Simulate page opens in the current view.

Re-simulation is at most 63 ticks, inside the build plan's 64 (IMP-13). With no new input and mode `all`, the child's run digest equals the parent's (test).

### 4.10 Report

`composeReport(readModel, view, options)` builds `AarReportV1` from the review read model (already view-filtered) and a list of image ticks (bookmarks with a camera, at most 12). Images are rendered with the clip path's fixed renderer (section 4.11) at 1280 × 720 into PNG. M6 `PNode` trees carry run identity and placeholder status, key events, leg timings, notes, captioned images and the assumptions list; `toHtmlString()` escapes all text and main prints through M6's hidden window with the banner in header and footer.

### 4.11 Clip rendering and the codec

**Built in M2 (25 December 2026, ADR-0080).** The encoder, the WebM and MP4 writers (`shared/video`), the saving in pieces (`export:video`) and the map at a fixed size come from the studio, M02-T101 to T103. Where this section describes them, the code of M2 takes precedence: MP4 is offered beside WebM, and a video is not decoded again after each export. M12 adds what is its own: the ticks of a run as the source of the frames, and the clip's record.

**Frame arithmetic** (`clip-spec.ts`, integers only): frames `N = floor((t1 − t0) × tickMs × fps / simMsPerVideoS) + 1`; for frame i, elapsed sim ms `e = floor(i × simMsPerVideoS / fps)`, tick `t = t0 + floor(e / tickMs)`, `alphaQ16 = floor((e mod tickMs) × 65,536 / tickMs)`, timestamp `floor(i × 1,000,000 / fps)` µs. Keyed cameras interpolate linearly between keys in integer units (bearing by the shortest signed bam16 difference).

**Loop** (`render-clip.ts`, renderer main thread under a modal): `beginFixedRender({ widthPx, heightPx, pixelRatio: 1 })` fixes the map size and pixel ratio and hides interface chrome; for each frame: ask the replay host for ticks t and t + 1 (`clip-frame`, acknowledged when published), set the unit layer's `FrameTimeSource` to `alphaQ16` instead of wall time, set the camera, wait for the map's `idle` (tiles and symbols loaded, SIM-REC-06 pitfall), copy the WebGL canvas inside the `render` callback into a 2D compositor canvas (no `preserveDrawingBuffer` needed [U]), draw the banner strips, clock, view label, run id and scale bar, wrap in `VideoFrame` with the timestamp, `encode`, and wait while `encodeQueueSize > 4`. Encoded chunks go to the WebM muxer, whose clusters stream to main in 1 MiB pieces.

**Codec choice and verification.** Order of preference: VP9 in WebM (`vp09.00.10.08`, royalty-free, Chromium's bundled software encoder); AV1 in WebM (`av01.0.04M.08`) if `isConfigSupported` is true and the user picks "smaller file"; H.264 in MP4 (`avc1.640028`) only if the run-time check passes and the owner has enabled `export.allowH264` (licence position, SIM-REC-05). `codec-probe.ts` calls `VideoEncoder.isConfigSupported` for each at both sizes and `MediaRecorder.isTypeSupported('video/webm;codecs=vp9')` (for M14's live capture), records the answers in the diagnostics record, and the export dialog offers only supported codecs. Verification after every export: the muxed file is demuxed by the same module's reader and decoded with `VideoDecoder`; frame count and timestamps must equal the script, else the file is deleted and the error shown.

**What is deterministic.** The frame sequence (ticks, alphas, camera, overlays) is a pure function of the run, the view and the spec. Raw pixels are equal for two exports on the same machine (test); encoded bytes are not promised and never golden (SIM-REC-06).

**WebM muxer** (`webm-muxer.ts`, about 500 lines, no dependency): EBML header (DocType `webm`), Segment, Info (TimecodeScale 1 ms), one video track (`V_VP9` or `V_AV1`), Tags, a Cluster per keyframe (forced every 2 s) with SimpleBlocks, and Cues at the end with the Segment size patched. H.264 uses a minimal fragmented-MP4 writer, built only if the owner enables H.264.

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json` (M0 format, `since: "M12"`)

Fixture S-9000 (performance file section 6): F-1000-typical recorded 9,000 ticks at 1,000 ms, `full`, generated by `pnpm tools fixtures:s9000` and cached in CI by engine hash; S-9000-platoon is the same for F-platoon.

| Id | Fixture and measure | Budget | Gate |
|---|---|---|---|
| `app.review.scrub` | S-9000, 50 random target ticks, half with a cold block cache, plan overlay on; control-word write to first frame showing the target | p95 50 ms | ref-machine (build plan) |
| `app.review.open` | S-9000 from the run list, pack mounted, index present; click to first frame plus key-event list | p95 1,000 ms | ref-machine (build plan) |
| `app.review.frame` | S-9000 playback at 10x and 60x, 60 s | p95 16.7 ms | ref-machine |
| `replay.block.read-inflate.f1000` | One truth block, Node and worker | 4 ms [E] | ref-machine |
| `replay.decode.seek.f1000` | `decodeAt` with k = 63 | 0.5 ms [E] | ref-machine |
| `app.review.branch.f1000-typical` / `.f-platoon` | Click to paused Simulate page | 2.5 s / 0.5 s [E] | ref-machine |
| `app.review.report` | S-9000-platoon, 6 images, 20 pages | 5 s [E] | ref-machine |
| `app.review.clip.fps` | 1280 × 720, VP9, fixed camera | recorded (target 10 frames/s [E]) | recorded |
| `replay.index.rebuild.s9000` | Index rebuild from objects | recorded (about 1.5 s [E]) | recorded |
| `app.review.open.cold-pack` | As open, pack not mounted | recorded (about 2.5 s [E]) | recorded |
| `replay.ops.<fixture>.<counter>` | Counters of section 5.4 over fixed scripts | exact baseline | counter |

### 5.2 Arithmetic

- **Scrub, cold block** [A on E]: ranged read of about 150 KB through `app://` 2 ms (M1's per-read figure from M0 spike S-03); inflate 467 KB at 170 to 400 MB/s [P, PERF-IO-03] 1.2 to 2.7 ms plus about 0.5 ms of stream overhead; `decodeAt` 189,000 additions 0.3 ms; projection of 1,000 rows 0.1 ms; plan ghosts (M7 seek) at most 9.5 ms; renderer's next frame at most 16.7 ms plus projection 0.2 ms. Worst case about 32 ms against 50 ms. Warm block: about 27 ms with ghosts, 17.5 ms without.
- **Open** [E]: main reads and validates `run.json`, `summary.json`, `notes.json` and the index header (under 100 KB typical) 20 ms; catalogue lookups 1 ms; worker reads the index prefix (about 200 KB) 3 ms and the first block 5 ms; Review page mount 150 ms; COA graphics from M4's cache 50 ms; first frame 17 ms. About 250 ms against 1,000 ms. The record table (up to 6.4 MB, 15 ms) and lane histograms (2 ms) follow; plan ghosts follow after their pre-roll (F-1000: about 1.4 s for 9,000 ticks, M7 arithmetic; F-platoon 60 ms).
- **Playback** [A]: one `advance` per tick is 3,000 additions at 1,000 entities; at 60x that is 60 ticks per second, about 0.2 ms of worker time per second; frame cost as M9.
- **Branch, F-1000-typical** [E]: compile, bind and pin 1.5 s (M8 `sim.start`); snapshot read and restore 10 ms; `sk_vis_rebuild` about 60 ms (typical, M8 dense 250 ms); at most 63 ticks × 3.2 ms = 200 ms with byte comparison; handover 50 ms. About 1.8 s against 2.5 s. F-1000-dense: up to 63 × 55 ms = 3.5 s more; recorded only.

### 5.3 Memory [A unless marked]

| Item | Where | Size |
|---|---|---|
| Block cache | Sim worker heap | Cap 64 MiB (review mode only; freed when the page closes) |
| Record table, ticks, key events | Sim worker heap | 6.6 MB at S-9000; 16 MB cap, above it the table is read in 4 MiB windows |
| Filter checkpoints, lane histograms | Sim worker heap | Under 0.5 MB |
| Plan ghosts | M7 keyframe ring, `sim.store` | 2.7 MB for 3 h (M7) |
| Trails | Sim worker heap and one GeoJSON overlay | Under 4 MB for 20 selected units over 9,000 ticks |
| Clip export | Renderer | Compositor 8.3 MB at 1080p; at most 4 queued frames 33 MB; muxer cluster 2 MB |

About 80 MB in review and 45 MB more during a clip export: inside R2's 0.3 GB line for overlays, atlas, track ring and snapshots (shared 3.5).

### 5.4 Patterns, counters and measurement

Patterns: PERF-IO-02, -04, -06; PERF-MEM-02, -07, -11; PERF-UI-03, -05, -07; PERF-FLY-04. Replay counters (`replay-host.ts`, read by message): seeks, seek restarts, blocks read by stream (truth, side 0 to 3), bytes read, members inflated, cache hits and misses, rows decoded, delta additions, escapes applied, records scanned, lines parsed, prefetches. The "blocks read by stream" counter doubles as a leak check (section 10.3). Scrub latency is measured from a mark at the control-word write to a mark when the renderer first sees the target slot (PERF-MSR-05), as M7 does; frame gates from `requestAnimationFrame` deltas in Playwright.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY-04) | Type table in `RIX1`; record rows hold `typeIdx`; symbols by display index (M7); one decoded block shared by every view of the same stream | 16-byte rows; no strings per record | Decoded rows per tick: extrinsic and overwritten in place |
| Memento (STD-PAT-08) | `SNP1` restore for branching; M7 keyframes for ghosts | Bounded re-simulation | Scrubbing: reads the track, never restores state |
| Specification (STD-PAT-12) | `ReplayFilterV1`, key-event rules | Data that is saved with bookmarks, shown and tested | Inner loops: compiled once to bitsets |
| Visitor (STD-PAT-13) | Exhaustive `switch` over log types in the upcaster chain, extractor and inspector formatting | New types fail to compile until handled | |
| Repository (STD-PAT-11) | `RunRepository` in main over run stores | One place resolves files and the catalogue | Engines: they get byte sources, not repositories |
| Ports and adapters, DI without a container (STD-PAT-06, -15) | Section 2.3 | Same reader in worker, Node and tests | No port for the muxer: one implementation |
| Command (STD-PAT-02) | Note operations with undo; branch commands | Patch-based saves keep unseen notes safe | |
| Facade (STD-PAT-10) | `ReplayReader`, `renderClip`; review lifecycle as a discriminated union (STD-PAT-04) | Small surfaces for M13 and M14 | |
| Observer (STD-PAT-05) | Session store subscriptions | Panels stay decoupled | Per-tick data: polled by the frame bus |

---

## 7. Interfaces

### 7.1 `@miltiadis/sim` replay (worker entry and Node)

```ts
export type ViewIdV1 = { kind: 'umpire' } | { kind: 'side'; side: 0 | 1 | 2 | 3 };
export interface RunByteSource {
  /** Ranged read. Resolves with exactly `length` bytes or rejects with `replay.io`. THREAD: any. */
  read(path: RunPath, offset: number, length: number, signal?: AbortSignal): Promise<Uint8Array>;
  size(path: RunPath): Promise<number>;
}
export type RunPath = `objects/${string}` | `runs/${string}/${'run.json' | 'summary.json' | 'replay.idx' | 'chain.jsonl'}`;
export function openReplay(src: RunByteSource, runId: string, view: ViewIdV1,
  deps: { inflate: InflatePort; hasher: HasherFactory; cacheBytes: number }): Promise<Result<ReplayReader, ReplayOpenError>>;
export interface ReplayReader {
  readonly view: ViewIdV1; readonly ticks: number; readonly tickMs: number; readonly index: ReplayIndexView;
  /** Rows of this view at tick t into `out` (ascending id). Reads at most one block member. */
  frameAt(t: number, out: ReplayRows, signal?: AbortSignal): Promise<FrameStatus>;
  /** Next tick after the last `frameAt` or `advance`; synchronous when the block is cached. */
  advance(out: ReplayRows): FrameStatus | 'need-block';
  factsAt(t: number, out: Uint8Array): void;
  events(filter: CompiledFilter, from: number, count: number): Promise<EventWindow>;
  keyEvents(q: KeyEventQuery): readonly KeyEventRow[];
  trail(subject: number, t0: number, t1: number): Promise<Int32Array>;   // x, y pairs, mm
  counters(): Readonly<ReplayCounters>;
  dispose(): void;
}
export function rebuildReplayIndex(src: RunByteSource & RunByteSink, runId: string, deps: IndexDeps): Promise<Result<RixStats, ReplayOpenError>>;
export function extractKeyEvents(records: Iterable<RecordView>, types: KeyEventTypeTable): KeyEventTupleV1[];
```

`ReplayOpenError` codes: `replay.not-found`, `replay.version-unsupported`, `replay.corrupt`, `replay.digest-mismatch`, `replay.index-stale` (handled by rebuild), `replay.view-forbidden`.

### 7.2 Branching

```ts
export interface BranchRequest { parent: RunRef; branchTick: number; inherit: BranchLineageV1['inherit'] }
export function checkBranchCompat(m: RunManifestV2, installed: InstalledEngine, avail: { scenario: boolean; pack: boolean }): CompatReport;
export function prepareBranch(req: BranchRequest, deps: BranchDeps): Promise<Result<PreparedBranch, BranchError>>;
export interface PreparedBranch {
  readonly childRunId: string; readonly lineage: BranchLineageV1;
  readonly simulation: Simulation;            // M8 facade, state at the start of tick B
  readonly commands: CommandSource;            // ParentCommandSource per `inherit`
  readonly resimulatedTicks: number;           // 0..63
}
```

`BranchError` codes: `branch.incompatible` (with the `CompatReport`), `branch.scenario-missing`, `branch.pack-missing`, `branch.diverged` (tick), `branch.parent-incomplete-before-tick`.

### 7.3 Sim worker messages (extend M7 7.7 and M9; Zod on `replay-open` and `branch-prepare` only, STD-TS-17)

| Direction | Message | Reply or effect |
|---|---|---|
| R → W | `replay-open { requestId, mountBase, runId, view }` | `replay-ready { requestId, ticks, tickMs, streams, typeTable, keyEvents }`, slot published at tick 0, or `failed` |
| R → W | `replay-play { speedQ8 }`, `replay-pause`, `replay-step { delta }`; seek through `SEEK_TICK`, `SEEK_GEN` | Slots; `SEEK_ACK` |
| R → W | `replay-view { view }` | Slots cleared, then `replay-ready` for the new view |
| R → W | `replay-filter { filterId, spec }` | `replay-filter-ready { filterId, matches, lanes: Uint32Array }` (transferred) |
| R → W | `replay-events { filterId, from, count }` | `replay-events-window { rows, strings }` (typed arrays transferred) |
| R → W | `replay-trail { subject, t0, t1 }`; `replay-plan { input: RehearsalPlanInput }` | `replay-trail-data`; `replay-plan-ready` |
| R → W | `clip-frame { frame, tick, alphaQ16 }` | Slots for t and t + 1 published; `clip-frame-ack { frame }` |
| R → W | `branch-prepare { requestId, request, childFolderToken }` | `branch-progress { stage }`, then `branch-ready { childRunId, resimulatedTicks }` and M9's paused state, or `failed` |
| R → W | `replay-close` | Cache and slots cleared |

### 7.4 IPC channels (`ipc-contract/review.ts`, `defineChannel`, Zod both sides, sender check, STD-SEC-06)

| Channel | Request | Response |
|---|---|---|
| `review:open` | `{ itemId }` | `{ mountId, runId, manifest (inputs and lineage only), summary (filtered), notes (filtered), compat, warnings }` |
| `review:setView` | `{ view }` | `{ ok }`; main updates its own run-view state (assumed, M9) |
| `review:notes:apply` | `{ runId, ops: NoteOp[] (≤ 64) }` | `{ notes (filtered) }` or `note.vis-forbidden` |
| `review:keyEvents:list`, `review:notes:search`, `review:runsWithEvent` | Section 3.8 parameters | Rows, view-filtered in main |
| `review:branch:create` | `{ parentRunId, branchTick, inherit }` | `{ childFolderToken, childRunId }` (main creates the folder and `run.json`, M10's v2 with `lineage` set) |
| `review:report:export` | `{ html, report: AarReportV1, csv, images: PNG bytes[] }` | `{ saved: boolean }` (save dialog in main; the renderer never sees a path) |
| `review:clip:begin` / `:chunk` / `:end` / `:abort` | `{ spec }` / `{ token, offset, bytes ≤ 1 MiB }` / `{ token, sha256 }` | `{ token }` / `{ ok }` / `{ saved }` |
| `review:regenerate` | `{ batchRunRef }` | `{ itemId }` after the utility process re-runs it with `record: 'full'` |

### 7.5 Map adapter and unit layer additions

```ts
// shared/map-adapter/fixed-render.ts
export interface FixedRenderSession {
  /** Renders the current state; resolves after `idle` with the canvas copied into `target` inside the render callback. */
  renderInto(target: OffscreenCanvasRenderingContext2D): Promise<void>;
  setCamera(pose: CameraPoseV1): void;
  end(): void;                                  // restores size, pixel ratio and chrome
}
MapAdapter.beginFixedRender(o: { widthPx: number; heightPx: number; pixelRatio: 1 }): FixedRenderSession;
// widgets/map-canvas/unit-layer: alpha from a port instead of performance.now()
export interface FrameTimeSource { alphaFor(pair: FramePair): number }   // live: M7 formula; clip: alphaQ16 / 65,536
```

### 7.6 Video (`shared/video`; the M14 hand-on)

```ts
export function probeCodecs(): Promise<CodecReport>;                     // isConfigSupported per codec and size; isTypeSupported for MediaRecorder
export function renderClip(spec: ClipSpecV1, deps: { replay: ReplayClient; map: MapAdapter; banner: readonly string[];
  out: ClipOutput; signal: AbortSignal; onProgress(frame: number, of: number): void }): Promise<Result<ClipResult, ClipError>>;
export interface ClipOutput { write(offset: number, bytes: Uint8Array): Promise<void>; finish(sha256: string): Promise<void> }
export class WebmMuxer { constructor(track: VideoTrackConfig, meta: WebmMeta); addChunk(c: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void;
  flushCluster(): Uint8Array | null; finish(): { tail: Uint8Array; patches: readonly [offset: number, bytes: Uint8Array][] } }
```

M14 adds an audio track to `WebmMuxer` (narration) and a live source; the frame loop, compositor, banner and probe are reused as they are.

### 7.7 Commands (`pnpm tools <command>`; files only, never the catalogue)

| Command | Does |
|---|---|
| `replay:index <runDir> [--verify]` | Build `replay.idx` and upgrade the summary; `--verify` rebuilds into memory and compares bytes |
| `replay:frame <runDir> --tick t [--view truth\|side:k]` | Print rows at t (text) |
| `replay:check <runDir> [--random-order]` | Section 4.4; exit 1 on the first differing tick, naming row and column |
| `run:branch <runDir> --tick B [--inherit all\|none] [--commands file.jsonl] [--ticks n] --out <store>` | Headless branch; prints child digest and shared chain value |
| `review:key-events <runDir> [--json]` | Run the extractor; compare with the summary |
| `fixtures:s9000 [--platoon]` | Generate S-9000 fixtures |

---

## 8. User interface

### 8.1 Screen (approved mock-up "Replay and after-action review", `mockups-generator/s_replay.py`)

| Region | Content | Slice |
|---|---|---|
| Map, top left | View switch "Ground truth", "What Blue knew", "What Red knew" (one per side in the run; "Ground truth" labelled "Umpire" when red-cell rules apply); "Plan overlay" toggle | `pages/review/ui/ViewBar` |
| Map | Units from the display slots; plan routes dashed with ghosts; selected unit's actual trail; numbered key-event markers; annotations as notes pinned to points or shapes | `widgets/map-canvas` |
| Bottom bar | Play or pause, step, clock, run label (run, seed, speed), speed, Bookmark, Annotate, Filter; the time slider with lanes (Orders, Movement, Detections, Engagements, Decisions, Comms), key-event flags and the playhead line | `widgets/time-slider`, `features/scrub-timeline`, `features/annotate-run`, `features/filter-events` |
| Right panel | Key events ("auto-flagged") with time, colour, title and one-line text; selecting one seeks to it | `pages/review/ui/KeyEventPanel` |
| Right panel, bottom | "Branch from hh:mm:ss" with the explanation "Change a decision here and run forward as a new variant. This run stays as it was."; Export clip; AAR report | `features/branch-run`, `features/export-review` |
| Drawer | Event inspector with the active filter; leg timing table; assumptions (module id, version, status) | `widgets/event-inspector`, `pages/review/ui/PlanTable` |

A placeholder run shows M10's fixed banner (assumed, M10) above the map. A refused branch shows the compatibility report in the branch dialog, with "Replay is unaffected".

### 8.2 State

`pages/review/model/review-session.ts` (Zustand vanilla, shared 3.8): run reference, view, lifecycle state, filters, selection, key events, notes, plan-overlay state, compatibility report, export progress. It changes on user actions only. Clock text, playhead and slider thumb are tier-2 state on the frame bus reading `CUR_TICK` (PERF-UI-03); React never renders per tick (STD-REACT-03). Notes and their undo stack live in `entities/run/model/notes-model.ts`.

### 8.3 Mouse, touch and keyboard

| Action | Mouse and keyboard | Touch |
|---|---|---|
| Scrub | Drag the thumb or click the track; ← → one tick, Page Up and Page Down one minute, Home and End | Drag the thumb (44 px hit area); long-press then drag for fine scrub (one tick per 8 px) |
| Jump to event | Click a flag, a lane mark or a panel row; `[` and `]` step to the previous or next event of the filter | Tap; long-press a flag shows its text |
| Bookmark | Button or `B` (shared decisions 2.16) | Tap the button |
| Annotate | Button, then click a point or draw a line or area (M4 drawing state machine), then type | Tap, then tap or draw; the note editor opens above the keyboard |
| Filter | Button opens the filter panel; typing narrows types | Same; 44 px chips |

Every drag has a click or tap alternative (STD-A11Y-03).

### 8.4 English, Greek and accessibility

Strings in `shared/i18n/locales/{en,el}/review.json`, ICU messages with figures as arguments; key-event titles from the registry's message keys; durations through M6's `dtg.ts`. Greek is checked for fit in the 310-pixel panel. The slider is `role="slider"` with `aria-valuetext` naming time and phase; lanes and flags are also listed in the key-event panel, so no fact is canvas-only (STD-A11Y-01). Lane colours carry a label and a shape as well (contrast-checked). Export dialogs announce progress through a live region.

---

## 9. Standards and comments

### 9.1 Rules that bite at M12

| Rule | How it is enforced |
|---|---|
| A side view never reaches truth (SIM-PER-02, -03; DB-23) | `ReplayReader` bound to a view has no method naming another stream; lint `local/replay-view-capability` bans importing `openTruthStream` outside `replay-reader.ts`; leak tests of section 10.3 |
| Derived files lose to the record (SIM-LOG-08) | Index and summary are rebuilt, never "repaired"; `replay:index --verify` in CI |
| Digests are checked on stored bytes before upcasting (SIM-LOG-05) | Reader hashes each part's object once per session in checked builds |
| Untrusted files (STD-SEC-09) | Zod on every JSON file; bounds on every index offset; inflate output capped at `rawBytes` |
| No allocation in systems (IMP-10) | Index writer and extractor run after commit; lint scope of M8 unchanged |
| Tags | `UNITS:` (mm, ms, tick, bam16, Q16); `INVARIANT:` on every offset check; `THREAD:` on the cache and control words; `PERF:` naming a budget id; `DETERMINISM:` on frame arithmetic and extractor order; `SECURITY:` on path allow-lists |

### 9.2 Files added

- **README.md**: `sim/src/replay`, `sim/src/branch`, `sim/src/review`, `domain/src/review`, `pages/review`, each new feature slice, `shared/video`.
- **AGENTS.md** updates: `packages/sim/AGENTS.md` ("done" for replay includes `replay:check` on every golden run, `replay:index --verify`, the leak suite and exact replay counters; ask the owner before changing `KEYEV-V1` thresholds or the codec preference); `packages/app/AGENTS.md` (every review channel goes through the view filter in main).
- **Docs**: `docs/formats/gzm-v1.md`, `replay-index-rix1.md`, `run-notes.md`, `branch.md`; `docs/assumptions/review.md` (`KEYEV-V1`, `BRANCHID-V1`); `docs/demos/m12.md`.
- **Decision records** (MADR, numbered at merge): gzip members for ranged reads; `RIX1` sidecar instead of SQLite seek tables; branch keeps parent inputs and puts lineage outside the digest; branch continues in the Simulate page with inherited orders; clip by deterministic rendering, VP9/WebM and an in-house muxer; H.264 behind a run-time check and an owner setting; notes saved by operations in main.

### 9.3 Example of a well-commented hot path (`packages/sim/src/replay/track-decoder.ts`)

```ts
/**
 * Decodes the rows of one `TRK1` block at tick offset `k` into `out`, starting from the keyframe.
 *
 * Contract: `out` receives every row present at `k`, in the block's ascending id order; absent rows
 * are skipped. Returns the number of rows written. Never allocates; never reads outside `v`.
 *
 * UNITS: x, y in mm from the pack grid origin; heading in bam16; k in ticks within the block, 0..63.
 * DETERMINISM: exact integer sums from the keyframe, so the result does not depend on earlier seeks
 *   (the "random scrub order equals a linear pass" property test relies on this).
 * PERF: at most 63 × rows × 3 additions; budget `replay.decode.seek.f1000` (0.5 ms at 1,000 rows).
 * @throws InvariantError `replay.escape-missing` if a delta escapes and no escape entry matches.
 */
export function decodeAt(v: TrackBlockView, k: number, out: ReplayRows): number {
  // INVARIANT: 0 <= k < v.nTicks, checked at the caller from the index; re-checked here in checked builds.
  if (CHECKED && (k < 0 || k >= v.nTicks)) throw new InvariantError('replay.tick-out-of-block', { k });
  const n = v.nRows, span = v.nTicks - 1;
  const presentBase = k * v.presenceStride;
  let esc = 0, written = 0;                              // cursor into escapes, sorted by (row, tickOffset)
  for (let r = 0; r < n; r++) {
    let x = v.kfX[r]!, y = v.kfY[r]!, h = v.kfHeading[r]!;
    const d = r * span;                                  // row-major deltas (PERF-IO-02)
    while (esc < v.nEscapes && v.escRow[esc]! < r) esc++;
    for (let j = 0; j < k; j++) {
      const dx = v.dx[d + j]!;
      if (dx === ESCAPE) {                               // -32,768: absolute position in the escape table (R3 C11)
        // INVARIANT: escapes are sorted by (row, tickOffset) and tickOffset = j + 1 for this delta.
        while (esc < v.nEscapes && v.escRow[esc] === r && v.escTick[esc]! < j + 1) esc++;
        if (v.escRow[esc] !== r || v.escTick[esc] !== j + 1) throw new InvariantError('replay.escape-missing', { r, j });
        x = v.escX[esc]!; y = v.escY[esc]!;
      } else { x += dx; y += v.dy[d + j]!; }
      h = (h + v.dHeading[d + j]!) & 0xffff;             // UNITS: bam16, wraps modulo one turn
    }
    // Presence is bit r of tick k; a row absent at k stores zeros and must not be drawn.
    if ((v.presence[presentBase + (r >>> 3)]! >>> (r & 7)) & 1) {
      out.id[written] = v.rowId[r]!; out.x[written] = x; out.y[written] = y; out.heading[written] = h;
      out.state[written] = k === 0 ? v.kfState[r]! : v.state[d + k - 1]!;
      written++;
    }
  }
  out.count = written;
  return written;
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 60 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

Fixtures: F-platoon, F-company, F-1000-typical (M3); S-9000 and S-9000-platoon (section 5.1); frozen M8 `TRK1`, `SNP1` and log fixtures; a single-member legacy run; generated small runs (fast-check, at most 50 entities, 300 ticks).

### 10.1 Unit tests with expected values

| Case | Expected |
|---|---|
| GZM-V1 round trip, parts of 0, 1 and 70,000 bytes | Concatenated inflate equals the object; `memberBytes` sums to the file size; `gunzip` in Node and `DecompressionStream('gzip')` read the whole file |
| `decodeAt` against `sim:dump --track` on every block of S-9000-platoon | Identical rows at every k |
| Escape: delta 32,768 mm at k = 5 | Escape used; rows at k = 4, 5, 6 exact |
| Heading 65,535 then +2 | 1 |
| `replay:check` on F-platoon 9,000 ticks and F-1000-typical 600 ticks | No difference at any tick, in order and in random order |
| Index rebuild equals written index | Byte-equal except flag bit 3 |
| Frame arithmetic: t0 0, tickMs 1,000, 30 fps, 60,000 ms per video s, frame 31 | e = 62,000 ms, t = 62, alphaQ16 0; N for 600 ticks = 301 |
| Frame 1 at 25 fps, 1,000 ms per video s, tick 250 ms | e = 40 ms, t = 0, alphaQ16 = 10,485 [A: 40 × 65,536 / 250 = 10,485.76] |
| `KEYEV-V1`: arrival 120,000 ms late, 119,999 ms late | One `leg.late`; none |
| `BRANCHID-V1` for parent `00…01`, B = 300, n = 1 | Fixed hex in `vectors/branch-id.json` |
| `applyNoteOps` from a side view on an umpire note | `note.vis-forbidden`; file unchanged |
| Compatibility: changed module hash; changed capability table only | `branch.incompatible` naming the module; compatible with an information line |

### 10.2 Property and metamorphic tests (fast-check; fixed seed in pull requests, fresh nightly)

Random scrub order gives the same frames as a linear pass, for every view (build plan); `advance` from any tick equals `decodeAt` of the next tick; cache size 1, 8 and 64 MiB give identical frames; deleting `replay.idx` and reopening gives identical frames, key events and event windows; filters: the window rows of a filter equal a naive scan of parsed lines; extractor over binary arena rows equals extractor over parsed lines; note operations followed by their inverses restore the file bytes.

### 10.3 Per-side view-leak suite (accuracy file section 6, test 4; DB-23)

In side view s over generated runs and S-9000-platoon: (1) no display row has a stable id of an entity s never detected, and no row lies within 1 mm of such an entity's true position (SIM-PER-03 scan); (2) the recording byte source shows zero reads of truth or other sides' objects ("blocks read by stream" counter); (3) every event window row has `vis` bit s; (4) every catalogue answer (`review:keyEvents:list`, `review:notes:search`, `review:runsWithEvent`, `review:open`) lacks `entity_id` and rows without bit s, even when the renderer request claims the umpire view; (5) the plan overlay contains no opposing COA; (6) report JSON and the clip's frames (raw pixel scan for symbols at undetected positions) in a side view pass checks 1 and 4; (7) blind change: two runs differing only in entities s never detects give byte-identical side-s frames, event windows, key events and `report.json`.

### 10.4 Golden

A branch shares the parent's log byte for byte to the branch tick (build plan): for B at 0, 63, 64, 255, 256, 300 and a random tick, the child's uncompressed log equals the parent's to the first byte of tick B, and `h(0..k−1)` are equal; with no new input and `inherit: 'all'` the child's run digest equals the parent's; with one new order at B, chain values match to `h(k − 1)` and differ after (SIM-LOG-07). Re-simulated ticks ≤ 63 in every case. Frozen-fixture replay: the M8 v1 fixtures replay with the current reader forever.

### 10.5 End-to-end (Playwright, mouse project and touch project)

Open S-9000-platoon from the run list; scrub by drag (touch: long-press fine scrub) and check the frame against `replay:frame`; add a bookmark and an annotation, reload, both present; filter to "Orders" and step with `]`; switch to "What Blue knew" and check no undetected unit is drawn (test hook reading the display slots); export a report (PDF has the banner on every page) and a 5-second clip (VP9 probe true; decoded frame count equals the script); branch at a key event, give one order on the Simulate page, run 60 s, return and see the branch in the run list. F-company replays and branches (milestone rule). Codec probe runs in the packaged app on Windows and Linux and stores the answers.

### 10.6 Benchmarks

The cases of section 5.1: `tools/bench/cases/replay.*.bench.ts` in Node for read, inflate, decode, index rebuild, extractor; app gates through Playwright on the reference machine at exit; counters exact in every pull request.

---

## 11. Security and offline

New surface: the `~runs/<mountId>/` mount (read-only; `run-range.ts` allows only `objects/<2 hex>/<64 hex>.(log|trk|snp).gz` and `runs/<32 hex>/(run.json|summary.json|chain.jsonl|replay.idx)`; ranges as M0; `SECURITY:` tested with traversal and symlink fixtures), eight IPC channels (Zod both sides, sender checks, view from main's state, STD-SEC-06), and file writes chosen through main's save dialog (renderer never sees a path). Untrusted inputs (STD-SEC-09): run folders from other machines, `notes.json`, `replay.idx` (every offset bounds-checked against the file size; inflate capped at `rawBytes` and 64 MiB per part against decompression bombs; fuzzed nightly). The clip path uses Chromium's built-in encoders and our own muxer: no new dependency, no network; the offline zero-request test runs an export. H.264 is off unless the owner enables it (licence position, SIM-REC-05). Exports always carry the banner; there is no option to remove it.

---

## 12. Work breakdown

| # | Task | Depends on |
|---|---|---|
| 1 | Member-wise block reads over M8's `GZM-V1` objects (codec and writers built at M8); single-member read kept for objects without the `TK` field | M8, M9 |
| 2 | `.scn.zip` object at run start; `sim:verify` reads it | M8 |
| 3 | `RIX1` codec, index writer in `record.emit`, rebuild, `replay:index`; filling the summary's key-event and index fields, setting manifest `lineage` (fields defined at M8) | 1 |
| 4 | Track decoder, block cache, `RunByteSource` adapters, `replay:frame`; unit tests against `sim:dump` | 1 |
| 5 | Replay probe and `replay:check`; S-9000 fixtures | 3, 4 |
| 6 | `KEYEV-V1` extractor, key-event registry and queries; `review:key-events` | 3 |
| 7 | `~runs` mount, review service, indexer v2, view-filtered statements | 3, 6 |
| 8 | Replay host in the sim worker, projector (truth and side), seek and play through M7 control words | 4 |
| 9 | Review page shell, time-slider lanes and flags, `features/scrub-timeline`; bookmark on `B`; scrub and open gates measured | 7, 8 |
| 10 | Record table windows, filters, event inspector source, `features/filter-events` | 8 |
| 11 | Notes: schema, operations, main store and journal, `features/annotate-run`, map annotations (label style and line shapes from `shared`, moved there at M4) | 7 |
| 12 | Plan overlay: M7 ghosts, trails, leg table | 8 |
| 13 | Leak suite (section 10.3) | 8, 10, 11, 12 |
| 14 | Branching: compat, restore and verify, writer seeding, parent command source, `run:branch`, M9 handover, `features/branch-run`; golden tests | 2, 5, M9 |
| 15 | Report export over M6 print | 9, 12 |
| 16 | Video: codec probe, fixed render session, frame-time source, compositor, WebM muxer, clip loop, verification by decode | 9 |
| 17 | `review:regenerate` for `log-only` runs (M13 hand-on) | 14 |
| 18 | Greek, accessibility pass, docs, decision records, demo script; gates on the reference machine | all |

The milestone ends with the owner's review (rules for every milestone); task 14 is the natural mid-point check if the owner wants one.

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | `DecompressionStream` overhead per member makes cold scrub miss 50 ms | Low, medium | Expose M2's Rust inflater as `tk_inflate_raw` (synchronous, into the worker's scratch); decided by `replay.block.read-inflate.f1000` |
| R2 | Ranged reads through `app://` slower for run stores than for packs | Low, medium | Read whole parts for the four blocks of a segment at once; or a `MessagePort` stream from main (M0 S-03 fallback) |
| R3 | Copying the WebGL canvas inside the `render` callback yields blank frames in MapLibre 6 | Medium, medium | `preserveDrawingBuffer` through `canvasContextAttributes` at map creation (one map for life, so decided at M12 start, measured for frame cost) |
| R4 | VP9 encode below 10 frames/s on 4 cores | Medium, low | `latencyMode: 'realtime'`, 720p default, progress with estimate; never a gate |
| R5 | Branch compile time (1.5 s) dominates | Medium, low | Keep the compiled run from the last branch of the same parent in the worker; it is immutable |
| R6 | Record table too large for dense runs (millions of `det/draw` lines) | Medium, low | Windowed reading above 16 MB (section 5.3); M8's compact `det/draws` type if adopted |
| R7 | M9 to M11 contracts differ from section 13.2 | Medium, medium | Each assumption names its fallback below; changes stay inside `replay-host.ts`, `prepare-branch.ts` and the review service |

### 13.2 Assumptions about M9, M10 and M11 (plans written in parallel)

| From | Assumption | Fallback if wrong |
|---|---|---|
| M9 | Runs are stored in a run store `<scenario>.runs/` with M8's layout; main's run writer receives chunks from the sim worker and writes objects | The review service resolves the store through the catalogue `item` location, whatever the folder name |
| M9 | Main holds the run-view state per window and filters catalogue IPC by it (DB-23) | M12 adds `review:setView` as the source of that state (section 7.4) |
| M9 | Side projectors use side-local ids, a generic symbol for tracks and DIM for stale ones; display flag bit 7 is free | M12's projector implements the same rules; another free bit is chosen |
| M9 | The run lifecycle can start in `paused` from a restored simulation at tick B | M12 adds that entry to M9's reducer with a model-based test |
| M9 | A run id rule for interactive runs with equal inputs | Now defined: M8's `RUNID-V1` (M8 3.1) gives `origin: 'branch'` the random form. Whether `BRANCHID-V1` (section 3.6) is retired or kept for branches is an open question in the README (reconcile pass, 10 December 2026) |
| M10 | `0007_review` with R5's `event_type`, `run_key_event`, `run_note` as written | M12 applies the same DDL as `0007_review` if M10 has not |
| M10 | Log descriptors gain `key`, `lane`, and optionally `fact` for display-relevant state; overrides are logged with author and reason | M12 adds the descriptor fields (code only, no format change); without `fact` the map shows track state only |
| M11 | Opposing COA records and a handover guard for red-cell runs | Review opens red-cell runs in umpire view only behind a confirmation dialog |
| M9, M11 | Decision-point and rule-firing records appear in the log when they happen | Timeline shows them when present; M12 evaluates no trigger |

### 13.3 Not verified

`DecompressionStream('gzip')` with multi-member input in Chromium 156 (only single-member use is relied on); canvas copy inside MapLibre 6's `render` callback; the exact codec strings `VideoEncoder.isConfigSupported` accepts in Electron 45 on Windows and Linux (the probe records them, SIM-REC-05); VP9 encode speed on the owner's machine; M8's estimates that scrub and branch arithmetic build on.

### 13.4 Open questions for the owner

1. Accept gzip members (GZM-V1) as a writer change to M8, with objects and digests unchanged? (The reconcile pass of 10 December 2026 folded it into M8 3.1; the owner confirms at M8's review stop A.)
2. Should a branch inherit the parent's later orders by default (`all`), as proposed?
3. Enable H.264 export at all, given the licence position, or ship VP9 and AV1 only?
4. Accept `KEYEV-V1`'s generic thresholds (late by 2 min, held 60 s) as a named assumption?
5. May notes written in the umpire view be shared to a side view by an explicit action, as proposed?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, including the replay view-capability lint fixture.
- [ ] `replay:check` passes in order and in random order on every golden run; `replay:index --verify` passes.
- [ ] Branch goldens of section 10.4 green; re-simulated ticks ≤ 63 everywhere; no-new-input branch digest equals the parent's.
- [ ] Leak suite of section 10.3 green, catalogue IPC and exports included; blind-change test green.
- [ ] Gates: `app.review.scrub` p95 ≤ 50 ms and `app.review.open` p95 ≤ 1,000 ms on S-9000; `app.review.frame` p95 ≤ 16.7 ms; branch, report and decode budgets; counters exact; nothing regressed by more than 15 %.
- [ ] Codec probe answers recorded on both systems; VP9 export decodes back with the scripted frame count; raw-frame hashes equal for two exports on one machine.
- [ ] End-to-end suites green in the mouse and touch projects; F-company replays and branches.
- [ ] Indexer v2 rebuild test: delete `catalogue.db`, rebuild, identical `run_key_event` and `run_note` rows (DB-42).
- [ ] Docs, READMEs, AGENTS updates, decision records and the demo script merged; Greek complete.

**Demo script (`docs/demos/m12.md`).** (1) Open the fictional platoon run from the run list and note the time to first frame. (2) Drag the slider end to end, then jump to "First contact" from the key-event panel. (3) Switch to "What Blue knew"; the enemy appears only from the first detection, with its side-local track symbol; switch back. (4) Turn on the plan overlay; read the late leg in the timing table. (5) Bookmark the moment and annotate the map; reload the page; both remain. (6) Export the AAR report and a 20-second clip; open both and point out the banner. (7) Branch from the bookmark, give one new order, run for one minute, and run `pnpm tools sim:diff` on parent and child: the first difference is at the branch tick. (8) `pnpm tools run:branch <parent> --tick 300 --inherit all` reports the parent's run digest.
