# R5 Database design

Research reference for the per-milestone technical plans. Written on 9 December 2026 against the approved build plan (`build-plan/00` to `04`) and the research files R1 to R3. It answers one question from the owner: "We need an optimal database design; do we have the need for one?" No repository exists and none was created. Throwaway probes ran in `/tmp`.

## Plain answer

Yes, but a small one with one job. A single SQLite file is the catalogue. SQLite is already inside the chosen Electron and Node versions, so there is nothing to install or ship. The catalogue answers "what do I have and where is it" for terrain packs, scenarios, templates, capability values and their change history, runs, key events, batches and tactics, with search in English and Greek. It also keeps the few things that have no file of their own: settings, recent files, pins and cache bookkeeping.

It does not hold scenarios, logs, tracks, snapshots, terrain or per-run batch records. Those stay as the byte-stable files the build plan describes, and they stay the truth. If the database is deleted, the app rebuilds it from the files and loses only preferences. Nothing in it is ever part of a digest. It is first needed at M3.

## How to read this file

- Decisions and patterns have ids (`DB-01` to `DB-58`) so the milestone plans can cite them.
- Evidence labels: **[V]** read today (9 December 2026) in a primary source, sometimes as a stored copy a few days or weeks old; **[P]** a throwaway probe I ran today; **[A]** my arithmetic; **[E]** an estimate; **[M]** prior knowledge that I did not re-open today, so check before relying on a detail.
- Probes ran on a 4-core Linux x64 cloud VM, most of them inside the real Electron 45.7.0 binary (as Node, and as a headless app with a main process, a utility process and worker threads). They show that something works and the order of magnitude of a cost. They are not measurements on the target machine, and nothing was run on Windows.
- The SQL in section 4 was executed as written: nine migrations, 46 tables and one virtual table, on SQLite 3.54.1 inside Electron 45.7.0 [P].

## Versions and facts verified on 9 December 2026

| Item | Finding | Label |
|---|---|---|
| Electron 45.7.0 (Linux x64 binary) | Reports Node 24.23.0, V8 15.6.75.95, Chromium 156.0.8078.129, module ABI 150, SQLite 3.54.1 | [P] |
| `node:sqlite` in Electron 45.7.0 | Loads with no flag and no warning in the main process, a worker thread of main, a utility process and a worker inside it. All four wrote one WAL-mode file. STRICT tables, FTS5 and R*Tree work | [P] |
| `node:sqlite` status | "Stability: 1.2 - Release candidate" since Node 24.15.0; synchronous; no flag. Node 26.11 renamed `DatabaseSync` to `Database` and kept the old name as a deprecated alias | [V] Node 24 and 26 docs |
| `node:sqlite` API used here | Options `readOnly`, `timeout`, `limits`; foreign keys on and `defensive` on by default (the latter since 24.14.0), extensions off; `backup()`, `statement.columns()`, `setReadBigInts()` | [V] |
| SQLite inside Node | 3.54.1 at tags v22.23.5, v24.24.0 and v26.15.0, built with FTS5, R*Tree, Geopoly, maths functions, percentile, session and `dbstat`; no ICU | [V] Node source; [P] |
| `node:sqlite` in Electron, history | On by default from 35.0.2 (a user's report); broken in 37.2.0 ("No such binding: sqlite"); fixed within days by PR 47706. Electron compiles Node's own copy of SQLite | [V] stored copies |
| SQLite releases | 3.55.0 on 7 December 2026; 3.54.1 on 16 October 2026 | [V] |
| better-sqlite3 13.2.0 (MIT) | N-API since 13.0.0 (21 July 2026), with prebuilt binaries inside the package: eight `.node` files of 2.0 to 2.5 MB and no install script. The Linux file loaded unchanged in Node 22 (ABI 127) and Electron 45.7.0 (ABI 150); it bundles SQLite 3.54.1 | [V] release notes, stored copy; [P] |
| SQLite Wasm 3.55.0-build1 | The "opfs" store needs a worker, `SharedArrayBuffer` and the isolation headers; "opfs-sahpool" does not. Neither allows several connections to one file | [V] |
| OPFS under `app://` in Electron 45.7.0 | With the isolation headers, `crossOriginIsolated` is true in the page and in a worker, and a worker can write an OPFS sync access handle. The bytes land in `userData/File System/` under opaque names | [P] (SQLite Wasm itself was not loaded) |
| Other engines, from npm | `wa-sqlite` 1.0.0 (January 2024), fork `@journeyapps/wa-sqlite` 2.0.11; `libsql` 0.5.29; `@tursodatabase/database` 0.8.4; `@duckdb/node-api` 2.0.1-r.1 with native packages of 64 MB (Windows x64) and 97 MB (Linux x64); `@duckdb/duckdb-wasm` 1.33.1-dev57.0 as `latest` | [V] |

Other versions and facts are labelled where they are used.

## Findings that change or sharpen the build plan and R3

| # | Finding | Text affected | Where |
|---|---|---|---|
| D1 | The build plan files contain no database: every "Data and schema" line is a file, and the process list in `03-performance.md` has no database owner. The direction comes from stored project memory, as R3 section 14 also notes. Record this file as an amendment | All milestones | DB-01, DB-58 |
| D2 | R3 SIM-OWN-02 puts "the log index (SIM-LOG-08)" in SQLite. I split it: per-tick seek tables stay a binary sidecar beside the log, as SIM-LOG-08 describes; only key events enter the catalogue, for queries across runs | R3 SIM-OWN-02; M12 | DB-06, DB-23 |
| D3 | R3 SIM-OWN-02 also puts "batch result tables" in SQLite. Per-run records should stay in the fixed-layout results file of SIM-MC-01; SQLite gets the integer aggregates and histograms. One statistics implementation, in `sim`, then serves the app and the command line | R3 SIM-OWN-02; M13 | DB-48 |
| D4 | Three items on R3's not-verified list are answered: Electron 45.7.0 exposes `node:sqlite` (Linux probe); Node 24 bundles SQLite 3.54.1; Electron 45's V8 is 15.6. Electron carries Node 24.23.0, one minor release behind the standalone 24.24 | R3; build plan version table | DB-10, DB-13 |
| D5 | "A named source for every status change" needs a defined home for change history. The build plan lists history as a field of a capability row; the owner's default is one CSV per table. I recommend two canonical CSV files per table (values, history) as the truth, indexed by the database | M3; overview question 7 | DB-28 |
| D6 | FTS5 does not fold Greek accents. Search text and queries must be folded by the app, and name lists must sort on a folded key | M3, M14 | DB-30, DB-32 |
| D7 | R3's canonical key order (SIM-LOG-03) is UTF-16 code-unit order; SQLite orders text by UTF-8 bytes. They agree only for ASCII. Keys that take part in a hash must be ASCII, and no hash may be computed from database row order | R3 SIM-MOD-05; accuracy file section 12 | DB-29 |
| D8 | Catalogue answers are a new channel into the window. Key events and notes carry ground-truth facts, so the view-leak test (accuracy file section 6, test 4) must cover catalogue calls | M9, M12 tests | DB-23 |
| D9 | R2 PERF-IO-07 recommends a 128-bit XXH3 run digest; R3 SIM-LOG-04 writes the chain with SHA-256. The schema accepts 16 or 32 bytes; the M8 plan must pick | M8 work package 10 | DB-24 |
| D10 | Rebuilding the catalogue must never need a scan of a log or track. Each run and batch folder therefore needs a small summary file. M12 names "a log index file" and M13 "summary files"; M8 should write the run summary from the start | M8, M12, M13 | DB-03 |
| D11 | Greek-locale spreadsheets export CSV with semicolons and decimal commas [M]. The M3 importer must accept both; the canonical file uses commas and a decimal point | M3 work package 6 | DB-28 |
| D12 | R1 STD-SEC-08 sends "other Node-side work" to a utility process. I put the database in a worker thread of the main process, beside the storage code R1 already places in main, because it is cheaper | R1 STD-SEC-08 | DB-14 |

None of these overturns a design rule. D6 and D8 would cause wrong behaviour if missed.

---

## 1. Is a database needed, and for what?

### DB-01 One catalogue, two jobs

**Decision.** One SQLite file, `catalogue.db`, under the app's user-data folder. It does two jobs and nothing else:

1. **Index.** A queryable description of documents that live as files: where they are, what they are called, which versions and hashes they carry, their counts, extents, tags, key events and integer statistics.
2. **Local state.** Things that exist only on this machine and have no file: settings, library folders, recent files, pins, cache accounting.

**Why.** The screens ask questions that files answer badly: "runs of this scenario under these assumptions, newest first", "every change ever made to this parameter", "tactics tagged ambush". The build plan's files serve the opposite need: sharing, diffing, hashing. Each stays where it is strong.

### DB-02 Files win

If a file and the catalogue disagree, the file is right and the catalogue row is replaced. The catalogue is never used to repair a file. This is the rule R3 sets for the log index (SIM-LOG-08), applied to the whole catalogue.

### DB-03 Every row comes from a small file

**Rule.** Any row in an index table can be recreated by reading a small manifest-like file (a few kilobytes to about 100 KB). No row may depend on scanning a log, a track or a terrain layer.

**Consequence (D10).** A run folder holds, beside the log and track, a small summary written when the run ends: counts, sizes, the digest, and the key events. A batch folder holds its manifest and its integer aggregates. The catalogue reads only those.

**Why.** It makes "delete the database and rebuild" cheap enough to be the answer to every problem. Probe: reading, parsing and inserting 3,000 files of 3.3 KB took 268 ms warm; checking them for change by size and time took 12 ms [P]. Cold, expect seconds on a solid-state disk and tens of seconds on a spinning one [E].

### DB-04 Three classes of table

| Class | Meaning | Lost if the database is deleted | Migration rule |
|---|---|---|---|
| **[L]** local truth | Exists only here: `setting`, `library_root`, `recent_file`, `pin`, `meta`, `schema_migration` | Yes, so it is salvaged on rebuild (DB-21) | Data-preserving, tested against fixtures |
| **[I]** index | Derived from files: everything else | No | May be dropped and re-derived |
| **[C]** cache accounting | `cache_entry` | Only last-use times | May be dropped |

Class L rows refer to documents by stable identifiers (document id, path), never by a row id of a class I table, because rebuilding renumbers those.

### DB-05 Never under a digest

No digest, content hash or assumption hash is computed from database bytes or from the output of a query. R3 SIM-OWN-02 gives the reason: a database file's bytes depend on page layout, free pages and library version. The probe in DB-07 shows it. Where the catalogue stores a hash, it is a copy of a value computed in `domain` from canonical bytes.

Two supporting rules keep even displayed numbers stable: the schema has no `REAL` column (all quantities are scaled integers or decimal text), and every query whose order matters has an `ORDER BY` on a unique key.

### DB-06 Classification of every data kind

Classes: (a) portable document, byte-stable and shareable; (b) append-only run record under a digest; (c) large immutable binary; (d) queryable catalogue, derived data or local state.

| Data (milestone) | Class | Source of truth | In the catalogue |
|---|---|---|---|
| Benchmark results, hardware profile (M0) | (a) | JSON files | Nothing. A setting may store the chosen worker count |
| Terrain pack manifest v1, v2 (M1, M2) | (a) | Manifest file in the pack | `item`, `terrain_pack`, `terrain_layer`, extent |
| PMTiles, grid store tiles, GeoTIFF patches (M1, M2) | (c) | The files | Path, size and hash only. Never tile bytes |
| Scenario bundle v1 to v5 (M3 to M11) | (a) | Folder or zip of canonical files | `item`, `scenario`, `scenario_coa`: names, counts, hashes, extent |
| Units, entities, graphics, tasks, routes, workflow state, products (M3 to M6) | (a) | Inside the scenario | Counts only. Not indexed one by one |
| Capability tables and their history (M3) | (a) | One canonical CSV per table plus one history CSV per table | `cap_set`, `cap_table`, `cap_row`, `cap_change`, stored once per distinct content |
| Templates, formation templates, doctrine packs, enemy templates (M3, M6, M7, M11) | (a) | Built-in files, doctrine pack files, library files | `item`, `template`, `doctrine_pack` |
| Assumption set and its hash (defined M3, pinned M8) | (a) | Canonical assumption document pinned by each run manifest | `assumption_set`, `binding_list`, `binding`, `assumption_module` |
| Model modules and module packs (M8, M10) | (c) | Module pack built by `tools` | `module_pack`, `module` |
| Validation log (M10 onward) | (a) | Validation log file | `validation_entry` |
| Run manifest and metadata (M8) | (b) | `run.json` and `meta.json` | `item`, `run` |
| Log segments, track, snapshots (M8) | (b) | The files, under the digest chain | Byte totals only |
| Per-tick seek index of a log (M8, M12) | (d) | Binary sidecar rebuilt from the log (SIM-LOG-08) | Nothing (D2) |
| Key events (M12; flags from M10) | (d) | The log; copied into the run summary | `run_key_event`, `event_type` |
| Bookmarks and annotations (M12) | (a) | `notes.json` in the run folder | `run_note`, search index |
| Batch manifest, per-run records, aggregates, heatmap grids (M13) | (b) | Files in the batch folder, under the batch digest | `batch`, `record_layout`, `layout_measure`, `batch_point`, `batch_point_override`, `batch_aggregate`, `batch_histogram`, `batch_layer`. No per-run values (DB-48) |
| Tactic v1 (M14) | (a) | Tactic file | `item`, `tactic`, `tag`, `item_tag`, `tactic_anchor`, `tactic_run` |
| Derived layers: viewsheds, slope and cost tiles, exposure grids, range cards (M2, M5, M6) | (d) | Content-addressed files in the cache folder; always recomputable | `cache_entry` |
| Settings, library folders, recent files, pins (M0 onward) | (d) | The catalogue | `setting`, `library_root`, `recent_file`, `pin` |
| Text search and map-extent lookup (M3) | (d) | Derived | `search_fts`; extent columns on `item` |
| Printed packages, reports, clips (M6, M12, M14) | (a) | Exported files | Not indexed in the first version |

### DB-07 SQLite as the scenario file format: no

SQLite's own "application file format" page argues for a database as the document: one file, atomic commits, partial updates, and reading only the rows needed. It does not mention diffing [V]. Against the build plan's requirements:

| Requirement | Canonical JSON bundle | SQLite file as the scenario |
|---|---|---|
| Same content gives the same bytes (M3 golden; "save, reopen, and diff the files") | Yes, by the canonical writer (SIM-EDT-04) | No. Probe: the same 5,000 rows inserted in reverse order, an edit followed by its undo, and a table created then dropped each changed the file's SHA-256. After `VACUUM` two of the four files matched and two did not: the header keeps a change counter, a schema counter and the number of the SQLite version that last wrote it [P] |
| "Any command sequence followed by its undos restores the same bytes" (M3 property) | Holds | Fails [P] |
| Content hash for pinning (SIM-EDT-03) | Hash of the bytes | Needs a canonical dump to hash; SQLite ships `dbhash` for this reason [V]. The canonical writer would still be needed |
| Review by diff | Text diff | Binary; needs `sqldiff` or dumps |
| Atomic save | Temporary file, flush, rename; the bundle's manifest written last, so a torn save is detected by hash | Built in. SQLite's real advantage here |
| Partial writes | Rewrite the changed file; scenario files are a few megabytes at most [E] | Page-level; no gain at this size |
| Share by copying | Copy the folder or one zip | One file, but a copy taken during a transaction, or without its `-wal` file, can be corrupt [V] |
| Opening a file from another machine | Strict Zod parse with size limits (R1 STD-SEC-09) | SQLite's security page lists extra precautions for untrusted database files [V] |
| Independence from library versions | Complete | A file with STRICT tables cannot be opened by SQLite before 3.37 [V] |

**Verdict.** Keep the byte-stable bundle. SQLite offers atomicity, which a temporary-file-and-rename save also gives, and takes away byte stability, diffs and simple hashing, which the plan's tests depend on.

**Where SQLite as a file does fit.** An export of one batch for an analyst who wants SQL, written on request. Not in the first version (DB-48).

### DB-08 The honest alternative: no database

Plain files with an index held in memory would work for a while. Up to M2 the app needs only a list of recent packs. It stops being enough when screens need joined, sorted and filtered views over many small facts: 72,000 capability changes, 220,000 key events and 170,000 aggregate rows in a modelled year (DB-38). The choice is then between SQLite and writing a persistent index, a search engine and a transaction log by hand.

Because the engine costs no installer bytes and no build step (DB-10), adopt it at M3, when the library screen, the capability history and Greek search arrive, and prove the platform at M0. If the spike fails on Windows and the fallback is refused too, M3 to M11 can still ship on files with an in-memory index; M12 to M14 would then need the hand-written one.

---

## 2. Engine and binding

### DB-09 Comparison

Speed figures are from one probe on Node 22 with 200,000 rows in memory, both libraries on SQLite 3.54.1; they show that the two native options are in the same class, nothing more [P].

| Option | Speed | Packaging | Cross-platform risk | Licence | Same code in the Node command line? | Verdict |
|---|---|---|---|---|---|---|
| `node:sqlite` (built into Node 24 and Electron 45) | 335,000 to 490,000 inserts/s; 350,000 to 430,000 point reads/s | Zero bytes. Nothing to build, unpack or sign | Release-candidate API. Broke once in an Electron release (37.2.0). Windows not probed | SQLite is public domain; it is already inside Node and Electron | Yes | **Recommended** |
| better-sqlite3 13.2.0 | 300,000 to 400,000 inserts/s; 480,000 to 725,000 point reads/s | One `.node` file of about 2 MB per platform, outside the ASAR archive, signed on Windows. No rebuild since it became N-API | Low. Mature, widely used | MIT | Yes | **Fallback** |
| Official SQLite Wasm with OPFS, in a renderer worker | Slower than native [E]; one connection per file | About 1 MB of Wasm and script [E] | OPFS works under `app://` [P]. Data sits in Chromium's profile under opaque names: no file to back up, inspect or delete by hand | Public domain; Apache-2.0 wrapper | No. Node has no OPFS | Rejected |
| wa-sqlite | As above [M] | Wasm | The original npm package is two years old; activity is in forks | MIT [M] | No | Rejected |
| libSQL, Turso | Not measured | A native binding per platform | The project's direction is a rewrite still below 1.0. Its extra features (replication, sync) serve servers | MIT | Yes | Rejected |
| DuckDB, Node binding | Fastest for scans over tens of millions of rows [M] | 64 MB (Windows) or 97 MB (Linux) of native library [V] | Native; larger than all the app's own code | MIT | Yes | Rejected. Revisit only if DB-48's trigger fires |
| DuckDB-Wasm | Not measured | Tens of megabytes of Wasm [E] | Only a dev build is tagged `latest` | MIT | Partly | Rejected |
| Files plus an in-memory index | Fine to about 10,000 items | Zero | None | None | Yes | Rejected from M3 (DB-08) |

Determinism does not separate the options, because the catalogue is never under a digest (DB-05). All SQLite builds sum integers exactly.

### DB-10 Recommendation: `node:sqlite`

**Why.**

- It is present, with FTS5 and R*Tree, in every Node-side context of Electron 45.7.0 and in standalone Node 24 [P][V]. The same module therefore serves the app and any command-line tool.
- It adds no dependency, no native build, no file outside the ASAR archive and no licence entry. That fits R1 STD-DEP-03 ("native code or install scripts: avoid both") better than any alternative.
- Its defaults are the safe ones: foreign keys on, defensive mode on, extensions off [V].
- It is fast enough by two orders of magnitude (DB-37).

**Risks, and what covers them.**

| Risk | Cover |
|---|---|
| The API is a release candidate, not yet stable. Class names changed in Node 26.11 (aliases kept) [V] | All use goes through one driver file of about 100 lines (DB-12). It asks for `sqlite.Database ?? sqlite.DatabaseSync` |
| An Electron release could ship without it again, as 37.2.0 did [V] | A permanent test in the packaged app (DB-13). Electron upgrades are pinned and reviewed |
| Not probed on Windows | The M0 spike. Electron's patch list has a Windows-specific SQLite export fix, which suggests it is built and used there [V], but that is not a test |
| SQLite versions can differ between the app and standalone Node | The file format is stable across versions [M]. Start-up asserts a minimum version (3.45) and the compile options it needs |
| Synchronous API | It runs in its own thread (DB-14) |

### DB-11 Fallback: better-sqlite3

If the spike fails, or `node:sqlite` is later removed or broken, switch the driver to better-sqlite3 13.x. Since 13.0.0 that needs no rebuild per Electron version and no download at install time [V][P]. The costs that remain are a native file outside the ASAR archive, a signature on Windows and a licence entry (DB-56). It is not installed until needed; the driver port and its contract test keep the switch to about a day's work.

### DB-12 The driver port

```ts
// app/src/main/storage/driver.ts : the only file that imports node:sqlite
export interface SqlDriver {
  exec(sql: string): void;                                  // migrations and pragmas only
  prepare<P extends readonly SqlValue[], R>(sql: string, opts?: { bigInts?: boolean }): Stmt<P, R>;
  transaction<T>(fn: () => T): T;                           // BEGIN IMMEDIATE ... COMMIT, ROLLBACK on throw
  backupTo(path: string): Promise<void>;
  close(): void;
}
export interface Stmt<P extends readonly SqlValue[], R> {
  get(...params: P): R | undefined;
  all(...params: P): R[];
  run(...params: P): { changes: number; lastInsertRowid: number };
  columns(): { name: string; table: string | null; type: string | null }[];
}
export type SqlValue = null | number | bigint | string | Uint8Array;
```

Statements are prepared once and cached by their SQL text. `node:sqlite`'s tagged-template cache (`createTagStore`) [V] is not used, so the fallback can implement the port.

### DB-13 The M0 spike, kept as a permanent test

On Windows and Linux, in the packaged app with fuses set:

1. `node:sqlite` loads in the main process, a worker thread of main, the utility process and a worker thread inside it.
2. `sqlite_version()` is at least 3.45, and `PRAGMA compile_options` lists FTS5 (and R*Tree, for the deferred index of DB-31).
3. A file in the user-data folder opens in WAL mode; a second connection in another thread reads while the first writes; after both close, only the `.db` file remains.
4. The nine migrations of section 4 apply; `PRAGMA integrity_check` and `PRAGMA foreign_key_check` are clean.
5. A file path containing Greek characters and spaces opens.
6. Killing the process during a write transaction leaves a database that opens and passes `quick_check`.

Record the Node, V8 and SQLite versions the Electron binary reports beside the digest-matrix versions (D4).

---

## 3. Process ownership and concurrency

### DB-14 One worker thread in the main process owns the database

```
renderer (React)          main process                         db worker thread (in main)
  shared/api  --invoke-->  ipc handler: sender check,  --post-->  one read-write connection
  (repository adapters)    Zod parse, side filter      <--reply-  prepared statements, indexer
                                                                   catalogue.db (+ -wal, -shm)
terrain and sim Web Workers: no access          batch utility process and its threads: no access
command-line runner (Node): no access; it writes files, and the app indexes them later
```

**Why not the main thread.** The API is synchronous. Most calls take microseconds (DB-33), but a checkpoint flushes to disk, a rebuild inserts hundreds of thousands of rows, and `quick_check` on a year-old file took 0.6 to 2.8 seconds [P]. The main thread also serves every `app://` tile read.

**Why not a utility process** (as R1 STD-SEC-08 would suggest, D12). A second Node process costs tens of megabytes on an 8 GB machine [E] and buys isolation from a crash inside SQLite, which is not a realistic failure. A worker thread works [P] and keeps storage where R1's layout puts it (`main/storage`). Moving it later changes one file.

**Single writer by construction.** One thread, one connection, one queue. `SQLITE_BUSY` cannot occur in normal use; the 5 s busy timeout covers a person opening the file with another tool.

### DB-15 Who never opens the database

- **`domain`, `terrain`, `sim`, `symbology`.** No import path to the driver; a boundary lint rule enforces it. Engines receive compiled tables and write files.
- **Renderer and its Web Workers.** Sandboxed; they call typed channels.
- **The batch utility process and its threads.** Everything they need is handed to them. Results land in fixed slots of a shared buffer (R2 PERF-BAT-05), are reduced in index order and written as files; main then asks the db worker to index the folder in one transaction. "500 run summaries without contention" is solved by not writing them from 500 places.
- **The command-line runner.** It writes run and batch folders only; the app finds them on its next library scan (DB-19). The command line has no database to corrupt, lock or migrate.

Read-only connections for batch workers are not needed. A future tool may open the file with `readOnly: true` while the app runs; WAL mode allows that [V][P].

### DB-16 The IPC contract

Channels follow R1 STD-SEC-06: declared once with Zod schemas, request and response only, sender checked, the renderer never names a path.

```ts
// ipc-contract/catalogue.ts
export const listRuns = defineChannel({
  name: 'catalogue:listRuns',
  request: z.strictObject({
    scenario: ItemId,                       // opaque id issued by main
    view: z.union([z.literal('umpire'), SideId]),
    after: RunCursor.optional(),            // keyset cursor: (startedAtMs, itemId)
    limit: z.number().int().min(1).max(200),
  }),
  response: z.strictObject({ rows: z.array(RunRow).max(200), next: RunCursor.nullable() }),
});
```

- Queries are named operations, never SQL text. No channel accepts a table name, a column name or a fragment of SQL; sort order is a Zod enum mapped to a fixed clause in main.
- Lists are paged by key, at most 200 rows per call, into virtualised lists (R2 PERF-UI-05).
- Requests are always parsed. Responses are parsed in development and test builds only.
- Binary results (a histogram, a batch's results column) travel as a transferred `ArrayBuffer`.
- After each write transaction the db worker emits one coalesced `catalogue:changed { kinds }` event, and renderer stores refetch.
- Errors cross as data `{ code, message }`.

### DB-17 Opening sequence

```sql
-- constructor: timeout 5000 ms, foreign keys on, defensive on, extensions off, double-quoted strings off
PRAGMA journal_mode = WAL;            -- stored in the file once set
PRAGMA synchronous = NORMAL;          -- safe against corruption in WAL mode; the last commits may be lost on power cut
PRAGMA trusted_schema = OFF;          -- recommended for every connection by the SQLite documentation
PRAGMA secure_delete = ON;            -- deleted names and notes are overwritten, not left in free pages
PRAGMA temp_store = MEMORY;
PRAGMA cache_size = -32000;           -- 32 MB of page cache
PRAGMA mmap_size = 0;                 -- the build's default; stated so nobody turns it on
PRAGMA journal_size_limit = 33554432; -- cap the WAL file at 32 MB after a checkpoint
-- then: check application_id and user_version, migrate (section 6), compare the schema fingerprint (DB-52)
PRAGMA optimize = 0x10002;            -- the form the documentation recommends for long-lived connections
```

On a clean exit: `PRAGMA optimize;`, `PRAGMA wal_checkpoint(TRUNCATE);`, close. Every value above was accepted in Electron 45.7.0 [P]. The page size stays at the default 4,096 bytes [V].

`synchronous = NORMAL` fits because almost everything is rebuildable. In WAL mode it cannot corrupt the file; it can lose the latest commits on a power cut [V], which the reconcile pass (DB-19) repairs.

### DB-18 Write discipline

- One `BEGIN IMMEDIATE` transaction per document indexed: a scenario with its courses of action, a run with its key events and notes, a batch with its aggregates.
- Replace, do not patch: delete the item's dependent rows and insert the new ones in the same transaction.
- Bulk work (first scan, rebuild) commits every 1,000 documents or 50 ms, so reads interleave.
- `cache_entry.last_used_at_ms` is collected in memory and flushed at most once a minute.
- Probe [P]: a 500-run batch is about 66 rows and commits in about 1 ms; a Morris batch of 390 design points is 13,356 rows and took 48 ms. Even 500 single-row transactions took 21 ms at `NORMAL` and 42 ms at `FULL`.

### DB-19 Indexer and reconcile

- **On save or import:** write the files, then index them in one transaction. If the app dies between the two, the next reconcile repairs it.
- **At start-up and when the window regains focus:** per library folder, compare each manifest's size and modification time with `item.fp_size` and `item.fp_mtime_ms`. Changed or new: read and index. Gone: mark `missing`. This is how command-line runs appear.
- **When the indexer changes:** if the code's version for a kind is above the one in `index_state`, items of that kind are re-read in the background. New columns for scenario v2 to v5 are filled this way (DB-41).
- **Unreadable files** go to `index_problem` with a reason and are listed on the library screen.
- No file watcher in the first version: they are unreliable on removable and network drives [M], and the stat pass is cheap (12 ms for 3,000 files, warm [P]).

### DB-20 WAL mode and its files

- Three files while open: `catalogue.db`, `catalogue.db-wal`, `catalogue.db-shm`. After the last connection closes only the first remains [V][P].
- One writer, any number of readers, and readers do not block the writer [V]. Probe: one thread committed 7,000 transactions per second while two others read; no reader saw a busy error [P].
- WAL needs shared memory: every connection on the same computer, and no network drive [V]. The catalogue therefore lives in the local user-data folder even when a library folder is on a share.
- A checkpoint runs every 1,000 pages (4 MB) by default [V]. All reads here are single statements, so none holds it back.

### DB-21 Crash safety, corruption and rebuild

- **Crash safety** is SQLite's: a killed process leaves a file that recovers on the next open (tested in DB-13).
- **Detection.** `meta.clean_shutdown` is 0 while open and 1 after a clean close. After an unclean close the worker runs `PRAGMA quick_check` before accepting writes. Weekly, when idle: `integrity_check`, `foreign_key_check` and the FTS5 `integrity-check`. On the 77 MB modelled year: `quick_check` 0.6 s warm and 2.8 s cold, `integrity_check` 0.8 to 1.0 s, the others 0.1 s or less [P]. Start-up never waits for them.
- **Recovery is rebuild, not repair.** On any failure (cannot open, check fails, fingerprint differs, migration throws): rename the file to `catalogue.broken-<n>.db`; create a new one; copy the class L tables from the old file where they can be read, parsing them with Zod; run a full scan. Lists fill in as items are indexed.
- **Rebuild on request** builds `catalogue.next.db` beside the live file and swaps on success.
- **Test.** Delete the database, rebuild from a fixture library, and compare an ordered dump of every class I table with a golden file. R3 SIM-OWN-02 asks for this test.

### DB-22 Backup

- Before every migration: `VACUUM INTO` a backup folder, from a maintenance connection. It writes a consistent, compact copy [V]; 0.4 to 1.0 s for the modelled year [P]. Weekly: the same, or `backup()` (0.2 to 0.4 s [P]). Keep three.
- Never copy the live file with the file system while the app is open: without its `-wal` file a copy can be stale or corrupt [V].
- Backups protect only preferences and pins. The user's real backup is the library folder.

### DB-23 Side views and the catalogue

`run_key_event` and `run_note` rows carry the `vis` side mask copied from the log envelope (R3 SIM-LOG-02). When the window shows one side's view, the main-process handler adds `(vis & :side) <> 0` to the query and removes `entity_id` (a ground-truth id, R3 finding C12) from the response. The handler takes the view from main's own run state, not from the renderer's request.

**Test.** The M9 and M12 view-leak tests gain a case: in a side view, no catalogue response contains a key event, note or entity id that the side's `vis` bit does not allow. As the accuracy file says, on one machine this is screen discipline, not security.

---

## 4. Schema

### DB-24 Conventions

- Every table is `STRICT`: a value of the wrong type is an error [V][P].
- No `REAL` columns. Quantities are integers with the unit in the name (`_mm`, `_ms`, `_e7`) or decimal text as written in the source file.
- Hashes are raw `BLOB`s with a length check: 32 bytes for SHA-256 content hashes; 16 or 32 for run and batch digests until M8 settles the algorithm (D9).
- Times are wall-clock milliseconds since 1970, UTC, in `_at_ms` columns. That is allowed because nothing here is digested; the value is produced in `app`, never in an engine.
- Map extents are WGS 84 degrees times 10^7 as integers (1.1 cm [A]), rounded outward, so an integer R*Tree can index them later (DB-31).
- Keys that order or identify rows (`table_key`, `row_key`, `col_key`, `layer_key`, `measure_key`) are ASCII (`[a-z0-9_.-]+`). Display names are separate and may be Greek.
- 64-bit seeds are 16 hex digits. `node:sqlite` throws when asked to return an integer above 2^53 as a number [P]; sums that can pass 2^53 are read as BigInts, and sums of squares are decimal text.

### DB-25 One `item` table for everything that is a document

Terrain packs, scenarios, doctrine packs, templates, capability sets, module packs, runs, batches and tactics share one supertype table, `item`: kind, location, document id, content hash, schema version, name, description, size, fingerprint, extent, status. Each kind adds a table keyed by the same `item_pk`.

**Why.** One reconcile routine, one location index, one search index and one set of extent columns serve every kind. Tags and "what else is in this folder" need no per-kind code. Deleting an item cascades to its subtype row, to its children (a scenario's runs and batches) and, through one trigger, to its search entry [P].

**Copies.** Two copies of a scenario share `uid` and often `content_hash` and differ in location. Neither is unique in the schema; the library screen can show "2 copies" from the `item_uid` index.

### DB-26 Normalised columns or JSON

| Use a normalised column or table when | Use a JSON text column when |
|---|---|
| A screen filters, sorts, joins or aggregates on it | It is only shown, as a block, after the row is found |
| It has a constraint worth enforcing (status lists, foreign keys, "validated needs a source") | Its shape belongs to a document schema that will change (`sources_json`, `stop_rule_json`, a module's `declared_json`) |
| It is an integer statistic | It is a setting value, typed by the settings schema in code |

Every JSON column has `CHECK (json_valid(...))` and is stored as text, not binary JSONB, so any SQLite tool can read it. If a JSON field later needs an index, add a generated column (`GENERATED ALWAYS AS (payload ->> '$.field') VIRTUAL`) and index it; no files are re-read.

### DB-27 `WITHOUT ROWID`

Used where the primary key is composite or not an integer and rows are short: SQLite's guidance is rows under about one twentieth of a page, 200 bytes here [V]. The child tables fit (`cap_row` 98 bytes per row, `binding` 52, `run_key_event` 37, `batch_aggregate` 54 [P]). Such a table is stored in key order, so "all rows of this table", "all events of this run" and "one measure across all design points" are single range reads. Histograms are split into `batch_histogram` to keep aggregate rows short. Tables with a single integer key keep their rowid, as the same guidance advises.

### DB-28 Capability tables, CSV and history

**Truth.** For each table, two canonical files inside a capability set:

- `<table_key>.csv`: one line per value with columns `row_key, col_key, parameter, value, unit, source, status, range_lo, range_hi, note`. UTF-8, LF, comma-delimited, decimal point, RFC 4180 quoting, lines sorted by `row_key` then `col_key`.
- `<table_key>.history.csv`: one line per change, append-only: `seq, row_key, col_key, field, old, new, source, author, reason, changed_at`. An entry is written when a change is saved, not on each keystroke, so undo and redo stay byte-exact (M3 property).

A set lives inside a scenario bundle (so a shared scenario carries its values and their provenance) or as its own library item (an organisation's master set).

**In the catalogue.** `cap_table` and `cap_row` hold each distinct table content once, keyed by the hash of the CSV bytes; `cap_set_member` says which table versions form a set; `cap_change` holds history lines keyed by the hash of the line. Three hundred scenarios that embed the same tables cost one copy of the rows.

**Statuses.** `placeholder`, `sourced`, `validated`: my reading of the accuracy file (sections 10 and 12), to be confirmed in the M3 schema. "Validated needs a source" is a `CHECK` on `cap_row` [P]; "a named source for every status change" is a `CHECK` on `cap_change`. Zod enforces both on the files first.

**Export never reads the database.** "Export this table as CSV" writes the canonical file from the loaded document through the `domain` writer; for an unopened set it copies the file. A test asserts that the rows in `cap_row`, read in key order and passed through the same writer, give the file's bytes. This proves the index is faithful without making it a source.

**Import (D11).** Accept a byte-order mark, CRLF, semicolons and decimal commas, which Greek-locale spreadsheets write [M]. Normalise to the canonical form and reject wrong units and missing sources with the line number.

**Optional.** Give each history line the hash of the previous one (`prev_hash`). Truncation or editing then shows as a broken chain, for one hash per change. The column exists either way.

### DB-29 The assumption hash is computed from canonical bytes

The hash is defined in `domain` (M3) and pinned by run manifests (M8). Per R3 SIM-MOD-03 and SIM-MOD-05 it covers, for every slot, the module id, version and content hash, and the binding list (table, row key, column, unit, integer value, status), with the engine settings the manifest names. The function writes canonical bytes with the SIM-LOG-03 writer and hashes them. The database is not involved.

The catalogue stores a description of each hash it has seen (`assumption_set`, `assumption_module`, `binding_list`, `binding`), so screens can answer "what differs between these two hashes" with a join and can refuse to merge runs across hashes.

**The trap (D7).** It is tempting to `SELECT ... ORDER BY table_key, row_key, col_key` and hash the rows. SQLite compares text as UTF-8 bytes; the canonical writer sorts by UTF-16 code units. They agree for ASCII and can differ beyond it. Keys are therefore ASCII by schema, and even so the hash is never taken from a query.

**Test.** Recompute the hash from the fixture files and compare with `assumption_set.assumption_hash`; rebuild the binding list from `binding` rows in key order and compare its canonical bytes with the file.

### DB-30 Greek search

Probe [P], with "Λόχος πεζικού" and "ΛΟΧΟΣ ΠΕΖΙΚΟΥ" indexed by FTS5 `unicode61`:

| Query | `remove_diacritics` 0, 1 or 2 | With the app-side fold below |
|---|---|---|
| λόχος | finds only the accented row | finds both |
| λοχος, ΛΟΧΟΣ | find only the unaccented row | find both |
| λοχ* | finds only the unaccented row | finds both, and "λόχοι", "λόχου" |
| cafe (for "café") | found with 1 or 2 | found |

So FTS5 folds Greek case and final sigma but leaves the tonos in place. Capitalised Greek normally drops the accent, so a planner who types capitals would miss most of the library.

**Pattern.** One function in `app` (not in an engine package) folds text before it is indexed and before it is matched: decompose, remove combining marks, lower-case, final sigma to sigma, recompose. `search_fts` is a contentless FTS5 table holding only folded text; the original is shown from `item`. Queries are built by code: each word is quoted and given a trailing `*`, so a stem finds its inflected forms. FTS5 has no Greek stemmer; prefix matching with the `prefix = '2 3 4'` index is the substitute. Ranking is `bm25` with the title weighted above tags and body.

**Limits.** Greek typed in Latin letters and spelling mistakes are not handled. A trigram table would add substring search at a larger index size [M]; add it only if users ask.

### DB-31 Spatial lookup: extent columns now, R*Tree deferred

Every item can carry an extent in four integer columns. "Which packs, scenarios and tactics touch this map view" is a scan of those columns.

I built and tested the R*Tree alternative (`rtree_i32`, integer coordinates, kept in step by three triggers) and then removed it from the first version. On the modelled year, with 2,933 items of which 820 have extents, the R*Tree query took 0.34 ms and the plain scan 0.4 to 0.7 ms, both returning 340 rows [P]. The index saves nothing a person can notice and adds three shadow tables and three triggers.

**Trigger for adding it.** More than about 50,000 items with extents, or the scan passing 5 ms on the reference machine. It is then one migration, because the columns already exist. The tested statement is kept as a comment in migration 0001.

### DB-32 Triggers

Only two, and only to delete search-index entries when an `item` or `run_note` row goes, on every path including cascaded deletes [P]. No trigger carries a business rule. Inserting into `search_fts` is done by the indexer, because the folded text is computed in TypeScript.

**Sorting by name.** SQLite here has no ICU, so `ORDER BY name` sorts by code point. Probe: it returned "Zulu alpha Άμυνα Όρος Βήτα Ωμέγα άλφα αλφα βήτα ...", with capitals and accented capitals out of place [P]. `item.sort_name` therefore stores the name folded as for search (DB-30), and lists ordered by name sort on it. The same probe then gave "alpha Zulu άλφα αλφα Άμυνα Βήτα βήτα ζήτα Όρος ...", which is alphabetical. Latin still sorts before Greek.

### DDL

The nine migrations below are the complete first schema. Each table is marked [L], [I] or [C] (DB-04). The milestone that first applies each file is in section 11.

**`0001_foundation.sql`** (applied at M0)

```sql
-- 0001_foundation (M0). Class: [L] local truth, [I] index rebuildable from files, [C] cache accounting.
-- Conventions for every table:
--   STRICT; integer surrogate keys named *_pk; hashes are raw BLOBs (SHA-256 = 32 bytes, run digests 16 or 32);
--   *_at_ms = wall clock, Unix epoch milliseconds, UTC (allowed here: nothing in this file is ever digested);
--   *_e7   = WGS 84 degrees x 10^7 as INTEGER (1.1 cm), extents rounded outward;
--   *_mm   = millimetres; *_ms = milliseconds; text keys used for ordering are ASCII ([a-z0-9_.-]).

CREATE TABLE meta (                       -- [L] one row per fact about this database file
  key   TEXT PRIMARY KEY,                 -- 'install_id', 'created_at_ms', 'created_by_app', 'clean_shutdown',
  value TEXT NOT NULL                     -- 'last_quick_check_ms', 'last_backup_ms', 'schema_fingerprint'
) STRICT, WITHOUT ROWID;

CREATE TABLE schema_migration (           -- [L] bookkeeping; PRAGMA user_version is the authority, this is the audit
  version       INTEGER PRIMARY KEY,      -- 1, 2, 3 ... equals user_version after the step
  name          TEXT    NOT NULL,         -- file name, e.g. '0001_foundation'
  checksum      BLOB    NOT NULL CHECK (length(checksum) = 32),   -- SHA-256 of the migration's SQL text
  app_version   TEXT    NOT NULL,
  applied_at_ms INTEGER NOT NULL,
  duration_ms   INTEGER NOT NULL
) STRICT;

CREATE TABLE setting (                    -- [L] application settings; one key per Zod-typed setting
  key           TEXT PRIMARY KEY,         -- 'ui.locale', 'export.banner', 'units.bearing', 'batch.workers' ...
  value         TEXT NOT NULL CHECK (json_valid(value)),          -- JSON; shape owned by the settings schema in code
  updated_at_ms INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE library_root (               -- [L] folders the catalogue indexes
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
  parent_item_pk INTEGER REFERENCES item(item_pk) ON DELETE CASCADE,   -- run -> scenario, template -> pack
  sub_key        TEXT,                    -- key inside the parent for sub-documents (template id)
  uid            TEXT,                    -- stable document id read from the file; copies share it
  content_hash   BLOB CHECK (content_hash IS NULL OR length(content_hash) = 32),
  schema_version INTEGER NOT NULL,        -- document schema version as stored on disk (scenario v1..v5 etc.)
  container      TEXT NOT NULL CHECK (container IN ('folder','zip','file','embedded')),
  name           TEXT NOT NULL,           -- display name as written by the user (any script)
  sort_name      TEXT NOT NULL,           -- name folded as for search (DB-30); lists ordered by name sort on this
  description    TEXT NOT NULL DEFAULT '',
  bytes          INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),        -- total size on disk
  fp_size        INTEGER,                 -- fingerprint of the manifest file: size in bytes ...
  fp_mtime_ms    INTEGER,                 -- ... and modification time; a mismatch triggers re-indexing
  modified_at_ms INTEGER NOT NULL,        -- shown and sorted on in lists
  min_lon_e7     INTEGER, max_lon_e7 INTEGER, min_lat_e7 INTEGER, max_lat_e7 INTEGER,   -- extent, or all NULL
  indexer_version INTEGER NOT NULL,       -- version of the indexer code that wrote this row
  indexed_at_ms  INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','missing','invalid','newer_schema')),
  CHECK ((rel_path IS NOT NULL AND root_id IS NOT NULL) OR (parent_item_pk IS NOT NULL AND sub_key IS NOT NULL)),
  CHECK ((min_lon_e7 IS NULL) = (max_lon_e7 IS NULL) AND (min_lon_e7 IS NULL) = (min_lat_e7 IS NULL)
         AND (min_lon_e7 IS NULL) = (max_lat_e7 IS NULL)),
  CHECK (min_lon_e7 IS NULL OR (min_lon_e7 <= max_lon_e7 AND min_lat_e7 <= max_lat_e7
         AND min_lon_e7 >= -1800000000 AND max_lon_e7 <= 1800000000
         AND min_lat_e7 >=  -900000000 AND max_lat_e7 <=  900000000))
) STRICT;
CREATE UNIQUE INDEX item_location   ON item(root_id, rel_path) WHERE rel_path IS NOT NULL;
CREATE UNIQUE INDEX item_sub        ON item(parent_item_pk, sub_key) WHERE sub_key IS NOT NULL;
CREATE INDEX        item_kind_recent ON item(kind, modified_at_ms DESC, item_pk DESC);
CREATE INDEX        item_kind_name  ON item(kind, sort_name, item_pk);
CREATE INDEX        item_uid        ON item(uid) WHERE uid IS NOT NULL;
CREATE INDEX        item_hash       ON item(content_hash) WHERE content_hash IS NOT NULL;
CREATE INDEX        item_parent     ON item(parent_item_pk, kind) WHERE parent_item_pk IS NOT NULL;

CREATE TABLE index_state (                -- [I] one row per item kind: has the indexer changed since the last scan?
  kind             TEXT PRIMARY KEY,
  indexer_version  INTEGER NOT NULL,
  last_full_scan_ms INTEGER,
  dirty            INTEGER NOT NULL DEFAULT 0 CHECK (dirty IN (0,1))
) STRICT, WITHOUT ROWID;

CREATE TABLE index_problem (              -- [I] files the indexer could not read; shown on the library screen
  root_id    INTEGER NOT NULL REFERENCES library_root(root_id) ON DELETE CASCADE,
  rel_path   TEXT NOT NULL,
  code       TEXT NOT NULL,               -- 'parse', 'schema', 'newer_schema', 'hash_mismatch', 'io'
  message    TEXT NOT NULL,
  seen_at_ms INTEGER NOT NULL,
  PRIMARY KEY (root_id, rel_path)
) STRICT, WITHOUT ROWID;

CREATE TABLE recent_file (                -- [L] keyed by document identity, never by item_pk (item rows are rebuilt)
  kind         TEXT NOT NULL,
  locator      TEXT NOT NULL,             -- absolute path as opened
  uid          TEXT,
  title        TEXT NOT NULL,
  opened_at_ms INTEGER NOT NULL,
  open_count   INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kind, locator)
) STRICT, WITHOUT ROWID;
CREATE INDEX recent_file_latest ON recent_file(opened_at_ms DESC);

CREATE TABLE pin (                        -- [L] favourites and pinned items, by stable document id
  kind         TEXT NOT NULL,
  uid          TEXT NOT NULL,
  pinned_at_ms INTEGER NOT NULL,
  PRIMARY KEY (kind, uid)
) STRICT, WITHOUT ROWID;

-- Full-text index over names, descriptions and tags. Text is folded by the application before it is
-- inserted and before it is matched (lower case, accents stripped, final sigma folded): see DB-30.
-- rowid = item_pk * 2 for items, note_pk * 2 + 1 for run notes.
CREATE VIRTUAL TABLE search_fts USING fts5(   -- [I]
  title, body, tags,
  content = '', contentless_delete = 1,
  tokenize = "unicode61 remove_diacritics 2",
  prefix = '2 3 4'
);

-- NOT APPLIED IN VERSION 1 (DB-31): a scan of the extent columns of `item` is as fast up to tens of thousands
-- of items. Tested and kept here so it can be added by one migration, with three triggers on `item`.
-- CREATE VIRTUAL TABLE item_extent USING rtree_i32(id, min_lon_e7, max_lon_e7, min_lat_e7, max_lat_e7);   -- id = item_pk

-- Keep the search index in step with `item` whatever path deletes a row (cascades included).
CREATE TRIGGER item_ad AFTER DELETE ON item BEGIN
  DELETE FROM search_fts WHERE rowid = old.item_pk * 2;
END;
```

**`0002_terrain.sql`** (applied at M1)

```sql
-- 0002_terrain (M1); columns marked v2 are filled from manifest v2 (M2).
CREATE TABLE terrain_pack (               -- [I] source of truth: the pack manifest file
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  utm_zone         INTEGER NOT NULL CHECK (utm_zone BETWEEN 1 AND 60),   -- the pack's one forced zone
  finest_cell_mm   INTEGER NOT NULL CHECK (finest_cell_mm > 0),         -- finest analysis resolution
  vertical_datum   TEXT    NOT NULL,
  licence          TEXT    NOT NULL,
  acquired_on      TEXT CHECK (acquired_on IS NULL OR acquired_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),  -- v2
  n_layers         INTEGER NOT NULL,
  sources_json     TEXT    NOT NULL CHECK (json_valid(sources_json))    -- display only: never filtered on
) STRICT;

CREATE TABLE terrain_layer (              -- [I]
  item_pk           INTEGER NOT NULL REFERENCES terrain_pack(item_pk) ON DELETE CASCADE,
  layer_key         TEXT    NOT NULL,     -- 'basemap', 'hillshade', 'contours', 'elevation', 'surface', 'landcover'
  format            TEXT    NOT NULL CHECK (format IN ('pmtiles','gridstore')),
  cell_mm           INTEGER,              -- NULL for vector layers
  vertical_error_mm INTEGER,              -- v2; stated error of the layer, drives the "marginal" class (PA-9)
  acquired_on       TEXT,                 -- v2
  rel_path          TEXT    NOT NULL,     -- inside the pack
  bytes             INTEGER NOT NULL,
  content_hash      BLOB    NOT NULL CHECK (length(content_hash) = 32),
  PRIMARY KEY (item_pk, layer_key)
) STRICT, WITHOUT ROWID;
```

**`0003_cache.sql`** (applied at M2)

```sql
-- 0003_cache (M2). Derived layers (viewsheds, slope and cost tiles, exposure grids) live as files named by
-- their key under cache/<first two hex digits>/<key>. Reading a cached file never needs this table;
-- the table exists for eviction, invalidation and the storage screen.
CREATE TABLE cache_entry (                -- [C] rebuildable by listing the cache folder (last-use times are lost)
  key              BLOB PRIMARY KEY CHECK (length(key) = 32),   -- SHA-256 of canonical (producer, version, inputs)
  kind             TEXT    NOT NULL,      -- 'viewshed', 'slope_tile', 'cost_tile', 'exposure', 'range_card' ...
  pack_hash        BLOB    NOT NULL CHECK (length(pack_hash) = 32),
  producer         TEXT    NOT NULL,      -- kernel id
  producer_version INTEGER NOT NULL,
  bytes            INTEGER NOT NULL CHECK (bytes >= 0),
  created_at_ms    INTEGER NOT NULL,
  last_used_at_ms  INTEGER NOT NULL,      -- written in batches, at most once per entry per minute
  pinned           INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1))
) STRICT, WITHOUT ROWID;
CREATE INDEX cache_lru  ON cache_entry(last_used_at_ms) WHERE pinned = 0;
-- No index on pack_hash: invalidating a pack is rare and a scan of 50,000 rows took about 0.1 s in the probe (DB-34).
```

**`0004_scenario.sql`** (applied at M3)

```sql
-- 0004_scenario (M3). Later scenario versions fill more columns; see the milestone table.
CREATE TABLE scenario (                   -- [I] source of truth: the scenario bundle
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  pack_uid         TEXT,                  -- terrain pack the scenario was built on
  pack_hash        BLOB CHECK (pack_hash IS NULL OR length(pack_hash) = 32),
  cap_set_hash     BLOB CHECK (cap_set_hash IS NULL OR length(cap_set_hash) = 32),   -- embedded capability set
  n_units          INTEGER NOT NULL DEFAULT 0,
  n_entities       INTEGER NOT NULL DEFAULT 0,
  n_placeholder    INTEGER NOT NULL DEFAULT 0,   -- placeholder parameter count; must equal the count in the files
  n_coas           INTEGER NOT NULL DEFAULT 0,   -- scenario v2 (M4)
  n_graphics       INTEGER NOT NULL DEFAULT 0,   -- v2
  n_routes         INTEGER NOT NULL DEFAULT 0,   -- v3 (M5)
  workflow_step    TEXT,                         -- v4 (M6): current troop leading step
  n_stale_products INTEGER NOT NULL DEFAULT 0,   -- v4: products whose input hash no longer matches
  opfor_mode       TEXT CHECK (opfor_mode IS NULL OR opfor_mode IN ('none','scripted','red_cell'))  -- v5 (M11)
) STRICT;
CREATE INDEX scenario_pack ON scenario(pack_uid);

CREATE TABLE scenario_coa (               -- [I] scenario v2 (M4); enemy rows from v5 (M11)
  item_pk  INTEGER NOT NULL REFERENCES scenario(item_pk) ON DELETE CASCADE,
  coa_uid  TEXT    NOT NULL,              -- id inside the scenario
  side     TEXT    NOT NULL CHECK (side IN ('friendly','enemy')),
  role     TEXT CHECK (role IS NULL OR role IN ('most_likely','most_dangerous')),
  ordinal  INTEGER NOT NULL,
  name     TEXT    NOT NULL,
  n_phases INTEGER NOT NULL DEFAULT 0,
  n_tasks  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (item_pk, coa_uid)
) STRICT, WITHOUT ROWID;

-- Capability tables. Source of truth: one canonical CSV per table plus one history CSV per table, inside a
-- capability set (embedded in a scenario bundle or kept in the library). Rows are stored once per distinct
-- table content, however many scenarios embed the same table.
CREATE TABLE cap_set (                    -- [I] one row per distinct set content
  cap_set_pk    INTEGER PRIMARY KEY,
  set_hash      BLOB NOT NULL UNIQUE CHECK (length(set_hash) = 32),
  n_tables      INTEGER NOT NULL,
  n_rows        INTEGER NOT NULL,
  n_placeholder INTEGER NOT NULL,
  n_sourced     INTEGER NOT NULL,
  n_validated   INTEGER NOT NULL,
  first_seen_ms INTEGER NOT NULL
) STRICT;

CREATE TABLE cap_set_item (               -- [I] where a set lives as its own library item (kind 'cap_set')
  item_pk    INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  cap_set_pk INTEGER NOT NULL REFERENCES cap_set(cap_set_pk)
) STRICT;
CREATE INDEX cap_set_item_set ON cap_set_item(cap_set_pk);

CREATE TABLE cap_table (                  -- [I] one row per distinct table content
  cap_table_pk  INTEGER PRIMARY KEY,
  table_hash    BLOB NOT NULL UNIQUE CHECK (length(table_hash) = 32),   -- SHA-256 of the canonical CSV bytes
  table_key     TEXT NOT NULL,            -- ASCII key, e.g. 'movement.dismounted'; also the CSV file name
  title_en      TEXT NOT NULL,
  title_el      TEXT NOT NULL DEFAULT '',
  n_rows        INTEGER NOT NULL,
  n_placeholder INTEGER NOT NULL,
  history_head  BLOB CHECK (history_head IS NULL OR length(history_head) = 32)   -- entry_hash of the last change
) STRICT;
CREATE INDEX cap_table_key ON cap_table(table_key);

CREATE TABLE cap_set_member (             -- [I] which table versions make up a set
  cap_set_pk   INTEGER NOT NULL REFERENCES cap_set(cap_set_pk) ON DELETE CASCADE,
  table_key    TEXT    NOT NULL,
  cap_table_pk INTEGER NOT NULL REFERENCES cap_table(cap_table_pk),
  PRIMARY KEY (cap_set_pk, table_key)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_set_member_table ON cap_set_member(cap_table_pk);

CREATE TABLE cap_row (                    -- [I] one value: the CSV line (table, row, column)
  cap_table_pk INTEGER NOT NULL REFERENCES cap_table(cap_table_pk) ON DELETE CASCADE,
  row_key      TEXT    NOT NULL,          -- ASCII; e.g. 'forest_dense'
  col_key      TEXT    NOT NULL,          -- ASCII; e.g. 'speed_factor'; 'value' for single-column tables
  parameter    TEXT    NOT NULL,          -- display label as in the CSV
  value_text   TEXT    NOT NULL,          -- decimal text exactly as in the file ('.' decimal separator)
  value_scaled INTEGER NOT NULL,          -- the integer the engine binds: value x 10^scale in `unit`
  scale        INTEGER NOT NULL CHECK (scale BETWEEN 0 AND 9),
  unit         TEXT    NOT NULL,          -- from the fixed unit list in `domain` ('m', 'mm', 's', 'm/s', '1' ...)
  source       TEXT    NOT NULL DEFAULT '',   -- named source; required unless status is 'placeholder'
  status       TEXT    NOT NULL CHECK (status IN ('placeholder','sourced','validated')),
  range_lo_scaled INTEGER,                -- same scale and unit as value_scaled; drives sensitivity designs
  range_hi_scaled INTEGER,
  note         TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (cap_table_pk, row_key, col_key),
  CHECK (status = 'placeholder' OR length(trim(source)) > 0),            -- "validated needs a source"
  CHECK (range_lo_scaled IS NULL OR range_hi_scaled IS NULL OR range_lo_scaled <= range_hi_scaled)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_row_placeholder ON cap_row(row_key, col_key, cap_table_pk) WHERE status = 'placeholder';

CREATE TABLE cap_change (                 -- [I] audit trail; source of truth: the table's history CSV
  entry_hash    BLOB PRIMARY KEY CHECK (length(entry_hash) = 32),   -- SHA-256 of the canonical history line
  prev_hash     BLOB CHECK (prev_hash IS NULL OR length(prev_hash) = 32),   -- previous entry of the same table
  table_key     TEXT    NOT NULL,
  row_key       TEXT    NOT NULL,
  col_key       TEXT    NOT NULL,
  seq           INTEGER NOT NULL,         -- position in the table's history file, from 1
  field         TEXT    NOT NULL CHECK (field IN ('create','value','unit','source','status','range','note','delete')),
  old_text      TEXT,
  new_text      TEXT,
  source        TEXT    NOT NULL DEFAULT '',   -- the named source given for this change
  author        TEXT    NOT NULL DEFAULT '',
  reason        TEXT    NOT NULL DEFAULT '',
  changed_at_ms INTEGER NOT NULL,
  CHECK (field <> 'status' OR new_text = 'placeholder' OR length(trim(source)) > 0)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_change_param ON cap_change(table_key, row_key, col_key, changed_at_ms);
-- No index on prev_hash: a lineage is walked backwards from cap_table.history_head through the primary key.

-- Templates: built in, from a doctrine pack (M6), or saved to the library by the user.
CREATE TABLE template (                   -- [I] one row per item of kind 'template'
  item_pk    INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('unit','entity','formation','battle_drill','enemy_coa','order','product')),
  echelon    TEXT,                        -- 'team','squad','platoon','company' ...
  side       TEXT CHECK (side IS NULL OR side IN ('friendly','enemy','neutral')),
  sidc       TEXT,                        -- MIL-STD-2525E symbol code
  name_en    TEXT NOT NULL DEFAULT '',
  name_el    TEXT NOT NULL DEFAULT '',
  n_children INTEGER NOT NULL DEFAULT 0,
  fictional  INTEGER NOT NULL DEFAULT 1 CHECK (fictional IN (0,1))
) STRICT;
CREATE INDEX template_kind ON template(kind, echelon);
```

**`0005_doctrine.sql`** (applied at M6)

```sql
-- 0005_doctrine (M6)
CREATE TABLE doctrine_pack (              -- [I] source of truth: the doctrine pack file
  item_pk     INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  version     TEXT    NOT NULL,
  fictional   INTEGER NOT NULL CHECK (fictional IN (0,1)),
  licence     TEXT    NOT NULL DEFAULT '',
  n_templates INTEGER NOT NULL
) STRICT;
```

**`0006_runs.sql`** (applied at M8)

```sql
-- 0006_runs (M8, used by the app from M9)
CREATE TABLE module_pack (                -- [I] source of truth: the built module pack
  item_pk    INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  built_by   TEXT    NOT NULL,            -- tools version that built and tested the pack
  kit_passed INTEGER NOT NULL CHECK (kit_passed IN (0,1)),
  n_modules  INTEGER NOT NULL
) STRICT;

CREATE TABLE module (                     -- [I] model registry: identity is the content hash, not the version string
  module_pk    INTEGER PRIMARY KEY,
  content_hash BLOB NOT NULL UNIQUE CHECK (length(content_hash) = 32),
  module_id    TEXT NOT NULL,
  version      TEXT NOT NULL,             -- semver with the local meaning of R3 SIM-MOD-03
  slot         TEXT NOT NULL,             -- 'detection', 'movement', ...
  status       TEXT NOT NULL CHECK (status IN ('placeholder','supplied')),
  validation   TEXT NOT NULL DEFAULT 'none' CHECK (validation IN ('none','vectors_passed','validated')),
  pack_item_pk INTEGER REFERENCES module_pack(item_pk) ON DELETE SET NULL,   -- NULL: seen only in run manifests
  declared_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(declared_json))  -- inputs, outputs, promises: display
) STRICT;
CREATE INDEX module_id_version ON module(module_id, version);   -- not UNIQUE: a clash is shown, not hidden

-- Assumption registry. Source of truth: the canonical assumption document pinned by each run manifest.
-- The hash is computed in `domain` from canonical bytes; these rows only describe it (DB-29).
CREATE TABLE binding_list (               -- [I] one row per distinct parameter binding list
  binding_pk    INTEGER PRIMARY KEY,
  binding_hash  BLOB NOT NULL UNIQUE CHECK (length(binding_hash) = 32),
  n_bindings    INTEGER NOT NULL,
  n_placeholder INTEGER NOT NULL
) STRICT;

CREATE TABLE binding (                    -- [I] what the engine bound: (table, row, column, unit, integer, status)
  binding_pk   INTEGER NOT NULL REFERENCES binding_list(binding_pk) ON DELETE CASCADE,
  table_key    TEXT    NOT NULL,
  row_key      TEXT    NOT NULL,
  col_key      TEXT    NOT NULL,
  unit         TEXT    NOT NULL,
  value_scaled INTEGER NOT NULL,
  scale        INTEGER NOT NULL,
  status       TEXT    NOT NULL CHECK (status IN ('placeholder','sourced','validated')),
  PRIMARY KEY (binding_pk, table_key, row_key, col_key)
) STRICT, WITHOUT ROWID;

CREATE TABLE assumption_set (             -- [I]
  assumption_pk   INTEGER PRIMARY KEY,
  assumption_hash BLOB NOT NULL UNIQUE CHECK (length(assumption_hash) = 32),
  binding_pk      INTEGER NOT NULL REFERENCES binding_list(binding_pk),
  engine_version  TEXT    NOT NULL,
  tick_ms         INTEGER NOT NULL CHECK (tick_ms > 0),
  visibility_schedule TEXT NOT NULL,      -- id and version of the recheck schedule (PA-6)
  n_modules       INTEGER NOT NULL,
  n_placeholder_modules INTEGER NOT NULL,
  first_seen_ms   INTEGER NOT NULL
) STRICT;

CREATE TABLE assumption_module (          -- [I] the module pinned in each slot
  assumption_pk INTEGER NOT NULL REFERENCES assumption_set(assumption_pk) ON DELETE CASCADE,
  slot          TEXT    NOT NULL,
  module_pk     INTEGER NOT NULL REFERENCES module(module_pk),
  PRIMARY KEY (assumption_pk, slot)
) STRICT, WITHOUT ROWID;
CREATE INDEX assumption_module_module ON assumption_module(module_pk);

CREATE TABLE run (                        -- [I] source of truth: run.json, meta.json and the digest chain
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  scenario_item_pk INTEGER REFERENCES scenario(item_pk) ON DELETE CASCADE,   -- runs are stored beside the scenario
  scenario_hash    BLOB NOT NULL CHECK (length(scenario_hash) = 32),         -- the exact scenario content pinned
  coa_uid          TEXT,
  enemy_coa_uid    TEXT,
  pack_hash        BLOB NOT NULL CHECK (length(pack_hash) = 32),
  assumption_pk    INTEGER NOT NULL REFERENCES assumption_set(assumption_pk),
  seed_hex         TEXT NOT NULL CHECK (length(seed_hex) = 16 AND seed_hex NOT GLOB '*[^0-9a-f]*'),  -- 64-bit seed
  origin           TEXT NOT NULL CHECK (origin IN ('app','cli','batch','branch')),
  mode             TEXT NOT NULL CHECK (mode IN ('realtime','turn','headless')),
  status           TEXT NOT NULL CHECK (status IN ('running','complete','incomplete','failed')),
  format_version   INTEGER NOT NULL,
  n_ticks          INTEGER NOT NULL DEFAULT 0,
  n_entities       INTEGER NOT NULL DEFAULT 0,
  manifest_digest  BLOB NOT NULL CHECK (length(manifest_digest) IN (16,32)),
  run_digest       BLOB CHECK (run_digest IS NULL OR length(run_digest) IN (16,32)),   -- NULL until complete
  parent_item_pk   INTEGER REFERENCES run(item_pk) ON DELETE SET NULL,       -- branch parent (M12)
  parent_digest    BLOB,                  -- chain value at the branch tick, as pinned in the child manifest
  branch_tick      INTEGER,
  has_track        INTEGER NOT NULL DEFAULT 0 CHECK (has_track IN (0,1)),
  log_bytes        INTEGER NOT NULL DEFAULT 0,
  track_bytes      INTEGER NOT NULL DEFAULT 0,
  snapshot_bytes   INTEGER NOT NULL DEFAULT 0,
  n_overrides      INTEGER NOT NULL DEFAULT 0,   -- manual rulings and overrides (M10)
  n_key_events     INTEGER NOT NULL DEFAULT 0,   -- M12
  n_notes          INTEGER NOT NULL DEFAULT 0,   -- M12
  placeholder      INTEGER NOT NULL DEFAULT 1 CHECK (placeholder IN (0,1)),   -- any placeholder module or value
  started_at_ms    INTEGER NOT NULL,      -- from meta.json (outside the digest)
  wall_ms          INTEGER,
  reproduced       INTEGER CHECK (reproduced IS NULL OR reproduced IN (0,1)),   -- result of the last re-simulation check
  CHECK ((parent_digest IS NULL) = (branch_tick IS NULL))
) STRICT;
CREATE INDEX run_scenario   ON run(scenario_item_pk, started_at_ms DESC);
CREATE INDEX run_comparable ON run(scenario_hash, assumption_pk);
CREATE INDEX run_parent     ON run(parent_item_pk) WHERE parent_item_pk IS NOT NULL;
CREATE INDEX run_assumption ON run(assumption_pk);
CREATE INDEX run_manifest   ON run(manifest_digest);   -- not UNIQUE: a copied run folder has the same digest
```

**`0007_review.sql`** (applied at M10 (filled from M12))

```sql
-- 0007_review (M10 validation log; M12 key events and notes)
CREATE TABLE validation_entry (           -- [I] source of truth: the validation log file (accuracy plan, section 10)
  entry_hash     BLOB PRIMARY KEY CHECK (length(entry_hash) = 32),
  subject_kind   TEXT NOT NULL CHECK (subject_kind IN ('module','cap_table','cap_row','terrain','scenario')),
  subject_ref    TEXT NOT NULL,           -- module content hash (hex), table key, 'table/row/col', pack uid ...
  assumption_hash BLOB CHECK (assumption_hash IS NULL OR length(assumption_hash) = 32),
  source         TEXT NOT NULL CHECK (length(trim(source)) > 0),
  range_of_use   TEXT NOT NULL DEFAULT '',
  evidence       TEXT NOT NULL DEFAULT '',
  vectors_hash   BLOB,
  recorded_by    TEXT NOT NULL DEFAULT '',
  recorded_at_ms INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX validation_subject ON validation_entry(subject_kind, subject_ref, recorded_at_ms);

CREATE TABLE event_type (                 -- [I] interned event type names (one small dictionary)
  type_pk  INTEGER PRIMARY KEY,
  type_key TEXT NOT NULL UNIQUE,          -- 'contact.first', 'objective.reached', 'ruling.override' ...
  is_key   INTEGER NOT NULL DEFAULT 1 CHECK (is_key IN (0,1))
) STRICT;

CREATE TABLE run_key_event (              -- [I] source of truth: the log; copied from the run's key-event sidecar
  item_pk   INTEGER NOT NULL REFERENCES run(item_pk) ON DELETE CASCADE,
  seq       INTEGER NOT NULL,             -- log sequence number
  tick      INTEGER NOT NULL,
  type_pk   INTEGER NOT NULL REFERENCES event_type(type_pk),
  vis       INTEGER NOT NULL,             -- side mask copied from the log envelope; 0 = umpire only
  side      INTEGER,
  entity_id INTEGER,                      -- ground-truth id: never sent to a side view (DB-23)
  x_mm      INTEGER, y_mm INTEGER,        -- UTM in the pack's zone
  PRIMARY KEY (item_pk, seq)
) STRICT, WITHOUT ROWID;
CREATE INDEX run_key_event_type ON run_key_event(type_pk, item_pk, tick);

CREATE TABLE run_note (                   -- [I] source of truth: notes.json in the run folder
  note_pk       INTEGER PRIMARY KEY,
  item_pk       INTEGER NOT NULL REFERENCES run(item_pk) ON DELETE CASCADE,
  note_uid      TEXT    NOT NULL,
  kind          TEXT    NOT NULL CHECK (kind IN ('bookmark','annotation')),
  tick          INTEGER NOT NULL,
  vis           INTEGER NOT NULL,         -- side mask of the view the note was written in
  author        TEXT    NOT NULL DEFAULT '',
  text          TEXT    NOT NULL DEFAULT '',
  x_mm          INTEGER, y_mm INTEGER,
  created_at_ms INTEGER NOT NULL,
  UNIQUE (item_pk, note_uid)
) STRICT;
CREATE INDEX run_note_tick ON run_note(item_pk, tick);

CREATE TRIGGER run_note_ad AFTER DELETE ON run_note BEGIN
  DELETE FROM search_fts WHERE rowid = old.note_pk * 2 + 1;
END;
```

**`0008_batch.sql`** (applied at M13)

```sql
-- 0008_batch (M13). Per-run records stay in the batch's fixed-layout results file (DB-48).
CREATE TABLE record_layout (              -- [I] one row per distinct run-record layout (shared by many batches)
  layout_pk    INTEGER PRIMARY KEY,
  layout_hash  BLOB NOT NULL UNIQUE CHECK (length(layout_hash) = 32),
  record_bytes INTEGER NOT NULL CHECK (record_bytes > 0),   -- bytes per run in the results file
  n_measures   INTEGER NOT NULL
) STRICT;

CREATE TABLE layout_measure (             -- [I] the columns of the fixed-layout run record
  layout_pk     INTEGER NOT NULL REFERENCES record_layout(layout_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL,
  measure_key   TEXT    NOT NULL,         -- 'time_to_objective_ms', 'rounds_fired' ...
  unit          TEXT    NOT NULL,
  kind          TEXT    NOT NULL CHECK (kind IN ('count','duration','distance','flag')),
  byte_offset   INTEGER NOT NULL,         -- within the run record
  byte_width    INTEGER NOT NULL CHECK (byte_width IN (1,2,4,8)),
  hist_lo       INTEGER, hist_width INTEGER CHECK (hist_width IS NULL OR hist_width > 0),
  hist_bins     INTEGER CHECK (hist_bins IS NULL OR hist_bins BETWEEN 1 AND 4096),
  PRIMARY KEY (layout_pk, measure_index),
  UNIQUE (layout_pk, measure_key)
) STRICT, WITHOUT ROWID;

CREATE TABLE batch (                      -- [I] source of truth: the batch manifest and its digested aggregates
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  scenario_item_pk INTEGER REFERENCES scenario(item_pk) ON DELETE CASCADE,
  scenario_hash    BLOB NOT NULL CHECK (length(scenario_hash) = 32),
  pack_hash        BLOB NOT NULL CHECK (length(pack_hash) = 32),
  assumption_pk    INTEGER NOT NULL REFERENCES assumption_set(assumption_pk),   -- base set; points may override
  design           TEXT NOT NULL CHECK (design IN ('single','paired','nested','one_at_a_time','morris','latin_hypercube','sobol')),
  batch_seed_hex   TEXT NOT NULL CHECK (length(batch_seed_hex) = 16 AND batch_seed_hex NOT GLOB '*[^0-9a-f]*'),
  n_points         INTEGER NOT NULL CHECK (n_points >= 1),
  n_replications   INTEGER NOT NULL CHECK (n_replications >= 1),
  n_runs_planned   INTEGER NOT NULL,
  n_runs           INTEGER NOT NULL,      -- runs in the result: the index-ordered prefix kept by the stop rule
  n_censored       INTEGER NOT NULL DEFAULT 0,
  n_failed         INTEGER NOT NULL DEFAULT 0,
  stopped_by_rule  INTEGER NOT NULL DEFAULT 0 CHECK (stopped_by_rule IN (0,1)),
  stop_rule_json   TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(stop_rule_json)),
  layout_pk        INTEGER NOT NULL REFERENCES record_layout(layout_pk),
  batch_digest     BLOB CHECK (batch_digest IS NULL OR length(batch_digest) IN (16,32)),
  origin           TEXT NOT NULL CHECK (origin IN ('app','cli')),
  status           TEXT NOT NULL CHECK (status IN ('running','complete','stopped','failed')),
  n_workers        INTEGER,
  wall_ms          INTEGER,
  finished_at_ms   INTEGER
) STRICT;
CREATE INDEX batch_scenario   ON batch(scenario_item_pk, finished_at_ms DESC);
CREATE INDEX batch_comparable ON batch(scenario_hash, assumption_pk);

CREATE TABLE batch_point (                -- [I] a design point: one pairing of plans under one parameter set
  item_pk       INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  point_index   INTEGER NOT NULL CHECK (point_index >= 0),
  coa_uid       TEXT,
  enemy_coa_uid TEXT,
  param_set     INTEGER NOT NULL DEFAULT 0,   -- 0 = base assumption set
  label         TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (item_pk, point_index)
) STRICT, WITHOUT ROWID;

CREATE TABLE batch_point_override (       -- [I] sensitivity designs: values that differ from the base set
  item_pk      INTEGER NOT NULL,
  point_index  INTEGER NOT NULL,
  table_key    TEXT    NOT NULL,
  row_key      TEXT    NOT NULL,
  col_key      TEXT    NOT NULL,
  value_scaled INTEGER NOT NULL,
  PRIMARY KEY (item_pk, point_index, table_key, row_key, col_key),
  FOREIGN KEY (item_pk, point_index) REFERENCES batch_point(item_pk, point_index) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX batch_override_param ON batch_point_override(table_key, row_key, col_key, item_pk);

CREATE TABLE batch_aggregate (            -- [I] exact integer aggregates; point_index -1 = all points pooled
  item_pk       INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL,
  point_index   INTEGER NOT NULL CHECK (point_index >= -1),
  n             INTEGER NOT NULL CHECK (n >= 0),
  n_censored    INTEGER NOT NULL DEFAULT 0,
  sum           INTEGER NOT NULL,         -- 64-bit; read with readBigInts
  sum_sq        TEXT    NOT NULL CHECK (sum_sq NOT GLOB '*[^0-9]*'),   -- decimal digits; may exceed 64 bits
  min           INTEGER, max INTEGER,
  PRIMARY KEY (item_pk, measure_index, point_index)
) STRICT, WITHOUT ROWID;

CREATE TABLE batch_histogram (            -- [I] fixed-bin integer histograms, kept out of batch_aggregate
  item_pk       INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL,
  point_index   INTEGER NOT NULL,
  bins          BLOB    NOT NULL CHECK (length(bins) % 4 = 0),   -- uint32 little-endian counts
  PRIMARY KEY (item_pk, measure_index, point_index)
) STRICT, WITHOUT ROWID;

CREATE TABLE batch_layer (                -- [I] heatmap grids kept as files in the batch folder
  item_pk      INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  layer_key    TEXT    NOT NULL,          -- 'presence', 'detections', 'losses' ...
  point_index  INTEGER NOT NULL,
  cell_mm      INTEGER NOT NULL, cols INTEGER NOT NULL, rows INTEGER NOT NULL,
  origin_x_mm  INTEGER NOT NULL, origin_y_mm INTEGER NOT NULL,
  rel_path     TEXT    NOT NULL,
  bytes        INTEGER NOT NULL,
  content_hash BLOB    NOT NULL CHECK (length(content_hash) = 32),
  PRIMARY KEY (item_pk, layer_key, point_index)
) STRICT, WITHOUT ROWID;

-- A full run regenerated from a batch ("open the median run") points back at its batch.
ALTER TABLE run ADD COLUMN batch_item_pk   INTEGER REFERENCES batch(item_pk) ON DELETE SET NULL;
ALTER TABLE run ADD COLUMN batch_run_index INTEGER;
CREATE INDEX run_batch ON run(batch_item_pk, batch_run_index) WHERE batch_item_pk IS NOT NULL;

-- NOT APPLIED IN VERSION 1 (DB-48). Kept here so the decision can be reversed with one migration.
-- CREATE TABLE batch_run_value (
--   item_pk       INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
--   measure_index INTEGER NOT NULL,
--   run_index     INTEGER NOT NULL,
--   value         INTEGER NOT NULL,
--   PRIMARY KEY (item_pk, measure_index, run_index)   -- one measure of one batch is one contiguous range
-- ) STRICT, WITHOUT ROWID;
```

**`0009_tactics.sql`** (applied at M14)

```sql
-- 0009_tactics (M14)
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

**Classes.** [L]: `meta`, `schema_migration`, `setting`, `library_root`, `recent_file`, `pin`. [C]: `cache_entry`. Every other table (39 of them) and `search_fts` are [I]: rebuildable from files.

---

## 5. Indexing and query performance

### DB-33 The queries the screens run, and the index that serves each

Timings are medians of 300 runs on the modelled year of DB-38, inside Electron 45.7.0 on the probe VM, and each plan was read with `EXPLAIN QUERY PLAN` [P]. They show that every query is an index search, not what the target machine will measure.

| # | Screen and question | Served by | Median |
|---|---|---|---|
| 1 | Start page: recent files | `recent_file_latest (opened_at_ms DESC)` | 3 µs |
| 2 | Library: items of one kind, newest first, 50 per page | `item_kind_recent (kind, modified_at_ms DESC, item_pk DESC)` | 47 µs |
| 3 | Library: items of one kind by name | `item_kind_name (kind, sort_name, item_pk)` | 38 µs |
| 4 | Library: scenario card (item joined to scenario) | Two primary-key lookups | 45 µs |
| 5 | Pack page: scenarios built on this pack | `scenario_pack (pack_uid)`, covering | 42 µs |
| 6 | Map: items whose extent meets the view | Scan of `item` (DB-31) | 0.4 to 0.7 ms |
| 7 | Search box, English or Greek, ranked | `search_fts` with `bm25`; prefix indexes 2, 3, 4 | 9 to 14 ms worst case |
| 8 | Capability tables: rows of one table | `cap_row` primary key range | 0.13 ms |
| 9 | Assumptions panel: placeholder count per table | `cap_set_member` primary key, then `cap_table` by key | 28 µs |
| 10 | Capability tables: history of one parameter | `cap_change_param (table_key, row_key, col_key, changed_at_ms)` | 0.4 ms |
| 11 | "Where is this parameter still a placeholder?" | Partial index `cap_row_placeholder ... WHERE status = 'placeholder'`, covering | 0.2 ms |
| 12 | Review: runs of a scenario, newest first | `run_scenario (scenario_item_pk, started_at_ms DESC)` | 47 µs |
| 13 | Review: runs comparable with this one (same scenario content, same assumptions) | `run_comparable (scenario_hash, assumption_pk)` | 5 µs |
| 14 | Review: branches of a run | Partial index `run_parent ... WHERE parent_item_pk IS NOT NULL` | 10 µs |
| 15 | Timeline: key events of a run for one side | `run_key_event` primary key range, `vis` filtered | 0.2 ms |
| 16 | Timeline: notes of a run in time order | `run_note_tick (item_pk, tick)` | 59 µs |
| 17 | Analyse: batches of a scenario, newest first | `batch_scenario (scenario_item_pk, finished_at_ms DESC)` | 24 µs |
| 18 | Tornado chart, result matrix: one measure across all design points | `batch_aggregate` primary key `(item_pk, measure_index, point_index)`; 391 rows | 0.8 ms |
| 19 | Tactics library: tactics carrying both tags | `item_tag_tag (tag_pk, item_pk)`, covering, joined to itself | 55 µs |
| 20 | Storage: cache entries to evict, least recently used first | Partial index `cache_lru ... WHERE pinned = 0` | 1.2 ms for 500 |

Single-row lookups not listed (a setting, an item by location or by document id, a histogram, a run by manifest digest) are primary-key or unique-index probes of about 5 µs [P]. Query 7 is slow only in the probe's worst case, where a 20-word vocabulary made 25,000 documents match and all were ranked. Queries 5 and 14 sort a few rows in memory; a second index to avoid that is not worth having.

### DB-34 Indexes deliberately not created

| Not created | Why | Cost of doing without |
|---|---|---|
| `cache_entry (pack_hash)` | Invalidating a pack is rare; the index would cost 4.3 MB | A scan: 10 ms warm, about 0.1 s cold [P] |
| `cap_change (prev_hash)` | A history is walked backwards from `cap_table.history_head` through the primary key | None |
| Unique index on `module (module_id, version)` | Two packs with the same id and version but different content must be shown as a clash, not rejected by the index. Policy lives in `domain`; the catalogue describes what is on disk | A grouped check over `module_id_version`: 11 to 26 µs [P] |
| A `run_object` table of every segment and snapshot digest | I built it: 198,000 rows and 15.7 MB a year. Shared segments exist only within a branch family, which `run_parent` finds, and a delete must read those manifests anyway because they are the truth | A few file reads when a run is deleted |
| The R*Tree | DB-31 | A scan of under 1 ms |

### DB-35 Settings and memory on an 8 GB machine

| Setting | Value | Reason |
|---|---|---|
| Page size | 4,096 (default) | Recommended default [V]; rows are short; the largest stored value is a 16 KB histogram |
| `cache_size` | 32 MB | Holds the hot part of a year's file. With the thread's own heap, about 50 MB in total [E], or 0.6 % of 8 GB [A] |
| `mmap_size` | 0 | The data is already cached. Memory mapping turns an I/O error into a crash, and SQLite's own security advice is to leave it off for files that may be hostile [V] |
| `PRAGMA optimize` | `0x10002` on open; plain on close and every few hours | The documented pattern for long-lived connections [V]. It runs `ANALYZE` only where needed |
| `auto_vacuum` | Off | Deleted rows free pages that later inserts reuse. Compact once a year with `VACUUM INTO` and a swap, if the storage screen shows more than 25 % free pages |

### DB-36 Statements and paging

- Every statement is prepared once and reused. The whole set is about 60 statements.
- Paging is by key (`WHERE (sort_key, item_pk) < (?, ?) ... LIMIT ?`), never `OFFSET`, so page 100 costs the same as page 1.
- Statements that return 64-bit sums ask for BigInts; all others return numbers.
- No query returns more than 200 rows to the renderer, except binary results sent as one buffer.

### DB-37 Insert rates to expect

All inside one transaction per group, in Electron 45.7.0 on the probe VM [P]:

| Rows | Rate |
|---|---|
| Narrow rows (`run_key_event`, `binding`, aggregates) | 140,000 to 270,000 per second |
| Wider rows with two or three indexes (`cap_change`, `cache_entry`) | 50,000 to 70,000 per second |
| Rows that also write the search index (items, notes) | 23,000 to 33,000 per second |
| One narrow table, 100 rows per transaction, with two reader threads active | 700,000 rows and 7,000 transactions per second |

Loading the whole modelled year took about 6.5 seconds of insert time. A full rebuild of a year's catalogue should therefore take well under a minute on a solid-state disk, most of it reading files [E].

### DB-38 Size after a year, and BLOBs

**Model [E].** 20 packs. 300 scenarios with four courses of action each. Twelve capability tables of 40 values in 30 versions, with 72,000 history lines. 400 templates. 600 assumption sets of 200 bindings. 1,100 kept runs (five per working day), each with 200 key events and 20 notes. 600 batches of 500 runs with 32 measures, and 12 Morris batches of 390 design points. 50,000 cache entries. 500 tactics.

**Result [P].** One file of 77 MB (74 MiB).

| Part | Rows | Bytes per row | Size with its indexes |
|---|---|---|---|
| Capability history | 72,000 | 187 | 18.0 MB |
| Key events | 220,000 | 37 | 11.3 MB |
| Batch aggregates | 169,000 | 54 | 8.7 MB |
| Cache accounting | 50,000 | 125 | 8.3 MB |
| Bindings | 120,000 | 52 | 6.0 MB |
| Search index | 25,000 documents | | 5.9 MB |
| Histograms | 19,600 | 294 | 5.5 MB |
| Notes | 22,000 | 187 | 4.6 MB |
| Everything else | | | about 9 MB |

At three times this use the file is about 230 MB [A]. No archiving or partitioning is needed. Deleting a scenario folder removes its runs, batches, events and notes from the catalogue by cascade (10 to 21 ms in the probe [P]).

**BLOB policy.** The only BLOBs are hashes (16 or 32 bytes) and histograms (256 bytes to 16 KB), which are far below the size where SQLite's own measurements say a separate file is faster (about 100 KB) [V]. Histograms sit in their own table. Nothing larger goes in: tiles, tracks, snapshots, heatmap grids and result arrays are files.

---

## 6. Migrations

### DB-39 Numbered, forward-only, one transaction each

- Files `NNNN_name.sql` in the ASAR archive, applied in order. `PRAGMA user_version` is the authority; `schema_migration` records name, SHA-256 of the SQL text, app version, time and duration.
- Each step runs as `BEGIN IMMEDIATE; <statements>; PRAGMA user_version = N; INSERT INTO schema_migration ...; COMMIT;`. SQLite rolls back schema changes and the version number together [P], so a failed step leaves the previous version intact.
- Before the first step: the backup of DB-22. After the last: `foreign_key_check`, `integrity_check`, and the schema fingerprint.
- `PRAGMA application_id` is set once in step 1 to a constant chosen at M0, so the file can be recognised.
- A released migration is never edited. A test compares each file's hash with a committed list.
- A step that must rebuild a table (SQLite cannot drop a constraint in place) follows SQLite's documented rebuild procedure, with foreign keys switched off outside the transaction and checked before commit [M].

### DB-40 Two kinds of step

- **Class L tables: preserve.** Data is carried forward and the step is tested against fixture databases.
- **Class I and C tables: prefer re-derivation.** A step may add a column (migration 0008 does), or drop and recreate a table and set `index_state.dirty`, after which the indexer refills it from files. This keeps most migrations trivial and removes the usual fear of data loss.

### DB-41 How this relates to scenario versions and Zod

Four version axes, never merged:

| Axis | Where it lives | Changes when |
|---|---|---|
| Catalogue schema | `PRAGMA user_version` | A table or index changes |
| Indexer version, per kind | `index_state`, `item.indexer_version` | The indexer reads more from a document |
| Document schema (scenario v1 to v5, manifest v1 and v2, tactic v1) | Inside each file; copied to `item.schema_version` | The build plan says so |
| App version | `schema_migration.app_version`, `meta` | Every release |

Document migrations are pure functions in `domain`, run on load (R3 SIM-EDT-05, R1 STD-SCHEMA-02). They never run in SQL. The indexer reads documents through the same loader, so a v1 scenario on disk is indexed in its current shape without being rewritten. `item.schema_version` keeps the on-disk version so the library can say "will be upgraded when saved". A file written by a newer app is listed with status `newer_schema` and is not opened.

So scenario v2 (M4) needs no catalogue migration: the columns exist from 0004, and bumping the scenario indexer version fills them.

### DB-42 Testing migrations

1. **Migrated equals fresh.** For every released `user_version`, a frozen fixture database is migrated to the head; its schema fingerprint and an ordered dump of its class L tables equal those of a fresh install loaded with the same data.
2. `integrity_check` and `foreign_key_check` are clean after each step; a step that throws leaves `user_version` and the schema unchanged; running the runner twice changes nothing.
3. Fixtures are small binary files, one per release, never regenerated.

### DB-43 Downgrade and the escape hatch

- **Forward only.** There are no down steps.
- **An older app that finds a newer `user_version`** does not write to the file. It renames it aside, where the newer app will find it again, and builds its own index, salvaging the settings whose keys it knows. Because the files are the truth, running an older app costs nothing but preferences.
- **Escape hatch.** Any migration failure in the field ends in a rebuild from files (DB-21). The user sees a progress bar, not an error they must resolve.

---

## 7. Type safety and the query layer

### DB-44 Raw SQL with typed statements

Each statement is declared once, with its SQL text as a constant, a Zod tuple for parameters and a Zod object for the row:

```ts
export const runsOfScenario = defineQuery({
  sql: `SELECT r.item_pk AS id, i.name, r.status, r.n_ticks AS ticks, r.started_at_ms AS startedAtMs
          FROM run r JOIN item i USING (item_pk)
         WHERE r.scenario_item_pk = ? AND (r.started_at_ms, r.item_pk) < (?, ?)
         ORDER BY r.started_at_ms DESC, r.item_pk DESC LIMIT ?`,
  params: z.tuple([ItemPk, EpochMs, ItemPk, PageSize]),
  row: z.strictObject({ id: ItemPk, name: z.string(), status: RunStatus, ticks: z.number().int(), startedAtMs: EpochMs }),
});
```

One test walks every declared query against a freshly migrated in-memory database: it must prepare (syntax, tables and columns are checked), the names from `statement.columns()` [V][P] must equal the keys of the row schema, and the plan of each DB-33 query must not scan a large table. That gives most of what a query builder's types give, with no dependency and no generated code. Row schemas parse in development and test builds only.

### DB-45 Kysely and Drizzle

| | Raw SQL with typed statements | Kysely 0.29.9 | Drizzle (0.45.4 `latest`; 1.0.0-rc.6 for `node:sqlite`) |
|---|---|---|---|
| Runtime cost | None | 159 KB minified, 30 KB gzipped [P] | 70 KB minified for one small query [P] |
| Fit with `node:sqlite` | Direct | Its SQLite dialect expects better-sqlite3's statement shape; a small adapter is needed [P] | Only on the release-candidate line [V] |
| Schema source | SQL migrations | A TypeScript interface written or generated from the database | Tables declared in TypeScript; its tooling prefers generating migrations |
| FTS5, row-value paging, partial indexes | Native | Through raw fragments | Through raw fragments |
| Offline | Yes | Yes | Yes |
| Verdict | **Use** | The one to add if dynamic filters multiply | Not now: release-candidate dependency and a second schema definition |

About 60 fixed statements do not justify a builder. The trigger for Kysely is a screen whose filters combine freely enough that hand-built SQL variants pass a dozen.

### DB-46 Ports and where the code lives

- Ports are interfaces in `domain` (`ScenarioCatalogue`, `RunCatalogue`, `BatchCatalogue`, `CapabilityCatalogue`, `TacticCatalogue`, `Settings`) that return plain data. `domain` knows no SQL type. This is R1 STD-PAT-11.
- Adapters: the renderer's, in `app:shared/api`, calls the preload bridge; main's, in `app/src/main/storage/repos`, runs statements; an in-memory one serves component tests.
- Layout in main: `storage/driver.ts`, `storage/worker.ts`, `storage/migrations/*.sql`, `storage/queries/*.ts`, `storage/repos/*.ts`, `storage/indexer/*.ts`.
- `sim`, `terrain`, `symbology` and `tools` have no dependency on any of it. If a command-line tool ever needs the catalogue, lift `storage` into a seventh package then, not before.

### DB-47 How tests run

- Unit and repository tests use an in-memory database; creating it and applying all nine migrations took 7 ms [P], so each test gets its own.
- One contract suite per port runs against the SQL adapter and the in-memory adapter (R1 STD-TEST-14).
- A property test applies random sequences of index, re-index and delete and checks that the result equals a fresh rebuild.
- The rebuild test (DB-21), the migration tests (DB-42) and the spike (DB-13) run in every pull request on both systems.

---

## 8. Batch analytics storage

### DB-48 Per-run records stay in the results file; SQLite holds integer aggregates

**Arithmetic.** R3 SIM-MC-01 defines one fixed-layout integer record per run. With 32 measures of 4 bytes plus flags that is about 132 bytes. A 500-run batch is 66 KB, a Morris study of 7,800 runs is 1 MB and a Sobol study of 204,800 runs is 27 MB [A]. Each fits in memory as typed arrays and reaches the renderer as one transferred buffer.

**The alternative, measured.** A tall table `(batch, measure, run) -> value` costs 17.9 bytes per row [P]. For 300,000 runs a year at 32 measures that is 9.6 million rows and 164 MiB [A]: more than twice the rest of the catalogue, to hold a second copy of files that total about 40 MB.

**The deeper reason.** Intervals, paired differences, bootstrap and convergence are computed by `sim` from the records, in the app and from the command line, and the aggregates are under the batch digest (R3 SIM-MC-02). SQL over per-run rows would be a second implementation that has to agree with the first.

**Verdict.** Both, at different grain:

- **Files (truth, digested):** the batch manifest, the results file, the integer aggregates, the heatmap grids. Store the results file column by column, so one measure is one contiguous typed-array view.
- **SQLite (index):** one `batch` row; the record layout, stored once per distinct layout; design points and their parameter overrides; per point and per measure the exact integer aggregates of SIM-MC-01 (`n`, censored count, sum, sum of squares, minimum, maximum); fixed-bin integer histograms; references to heatmap files.

**Reversal.** The tall table's DDL is kept as a comment in migration 0008. Adopt it if a screen must filter individual runs across batches. For analysts who want SQL over one study, export that batch to its own SQLite file.

### DB-49 Arrow and Parquet

Not in the first version. A fixed-layout integer file read into typed arrays needs no library and no parsing. Arrow IPC (`@uwdata/flechette` 2.8.1, 1.2 MB unpacked; `apache-arrow` 21.2.0, 5.8 MB) or Parquet (`hyparquet-writer` 0.18.8, 0.3 MB, pure JavaScript; `parquet-wasm` 0.9.0, 16 MB) [V: npm] earn a place only as export formats, if the owner's analysts work in tools that read them. Decide that with the owner later.

### DB-50 What each analysis screen reads

| Screen need | Source |
|---|---|
| Batch list; result matrix on Courses of action | `batch`, `batch_point`, `batch_aggregate` (queries 17 and 18). `sim` turns counts into Wilson intervals |
| Distribution of a measure | `batch_histogram` for the first paint; exact percentiles and their order-statistic intervals from the results column |
| Convergence, paired differences, bootstrap | Results columns in run-index order, through `sim` |
| Tornado chart, Morris ranking | `batch_aggregate` range for one measure (query 18), labelled from `batch_point_override` |
| Heatmap | `batch_layer` gives the file; the grid is uploaded as a texture (R2 PERF-REN-10) |
| "Open the median run" | Order statistic from the results column gives the run index; the run is regenerated from its seed and indexed with `batch_item_pk` set |
| Never merge across assumption hashes | `batch_comparable (scenario_hash, assumption_pk)`; the handler refuses a mixed set and the screen shows the warning the accuracy file requires |

---

## 9. Security and integrity

### DB-51 SQL injection

- SQL text is a compile-time constant. Values reach it only as bound parameters.
- Lint, by `no-restricted-syntax`: `prepare` and `exec` may not receive a template literal with expressions, a concatenation or a non-constant identifier; `exec` is allowed only in the migration runner and the opening sequence; `node:sqlite` may be imported only by `driver.ts`. Each rule has a fixture that must fail, as R1 requires for lint rules.
- Sort order and filters arrive as Zod enums and map to fixed clauses.
- FTS5 `MATCH` strings have their own syntax. The query builder of DB-30 quotes every term and doubles embedded quotes, so user text cannot become an operator. `LIKE` is not used on user text.

### DB-52 Hardening

- `defensive` on (the default): ordinary SQL cannot edit the schema table. Probe: such an edit was refused [P].
- `trusted_schema = OFF`, extension loading off, double-quoted string literals off (the defaults, or set in DB-17) [V][P].
- Limits on the serving connection through the `limits` option: value length 16 MB, statement length 1 MB, `LIKE` pattern 100, attached databases 0. The nine migrations ran under them [P]. The maintenance connection needs one attached database, because `VACUUM INTO` fails with a limit of zero [P].
- **Schema fingerprint.** After opening, hash the rows of `sqlite_schema` in a fixed order and compare with the value expected for this `user_version`. A file with an unexpected trigger, view or table is treated as foreign and rebuilt. The schema has no views and two known triggers.
- Every path read from the catalogue is checked to lie inside a known library folder before any file is touched. The renderer still never names a path (R1 STD-SEC-06).

### DB-53 File permissions and deleted data

- The catalogue folder is owner-only on Linux (0700, file 0600); on Windows it inherits the profile's access list.
- It holds names, descriptions, note text, parameter values and sources: as sensitive as the scenario files.
- `secure_delete = ON` overwrites deleted rows. Copies can remain in the `-wal` file until the next checkpoint and in old backups; remove those too when a user asks for deletion. Flash storage may keep stale blocks regardless [M].

### DB-54 Encryption: none by default, and what adding it would involve

The scenario files, logs and packs are plain files. Encrypting the catalogue alone would protect an index and leave the content beside it in the clear. For data at rest the first answer is disk encryption by the operating system (BitLocker, LUKS), which is an organisational decision.

If application-level encryption is later required:

1. `node:sqlite` has no key option [V]. The driver would switch to an encrypting build: SQLite3 Multiple Ciphers (`better-sqlite3-multiple-ciphers` 13.2.0, MIT [V]) or SQLCipher (4.20.0 is the newest release note found). That is the fallback path of DB-11, native file and signing included.
2. Key storage through Electron's `safeStorage`: the Windows data-protection service, or on Linux a desktop keyring that may be absent [M].
3. A rebuild into an encrypted file.
4. The same decision for every file format in the library, which is the larger job and needs its own amendment.

### DB-55 A database copied from another machine

`meta.install_id` is a random id written when the file is created; the same id is kept in a small file beside it. If they differ, or the library folders it names do not exist, the file is foreign. The app then runs `quick_check` and the fingerprint check, keeps the settings that parse, marks library folders as missing for the user to re-point, and rebuilds the index. Paths and row ids from a foreign file are never trusted.

---

## 10. Effect on packaging

### DB-56 Installer, native code, signing

| | `node:sqlite` (recommended) | better-sqlite3 (fallback) |
|---|---|---|
| Installer size | No change | About 2 MB: one `.node` file (2.0 MB Windows x64, 2.3 MB Linux x64 [P]). The other seven prebuilt files (about 15 MB) must be excluded by the build's file filter |
| Native rebuild | None | None since 13.0.0; the N-API binary loaded in Electron 45.7.0 unchanged [P] |
| ASAR | Nothing unpacked | The `.node` file must sit outside the archive [M]. The ASAR integrity page (Windows from Electron 30) describes a check of the archive only [V], so treat the unpacked file as outside that check |
| Code signing | Nothing new | The `.node` file is a Windows library and must be signed with the app [M] |
| Licence report | No new entry | One (MIT), plus `node-addon-api` |
| Windows and Linux parity | To be proven by the M0 spike | Prebuilt binaries for both in the package [P]; the Linux build's C library floor is not verified |
| Fuses | Unaffected | Unaffected [M] |

### DB-57 What the owner asked: will this affect the executable?

No. With the recommended engine the installer and the executable do not change by a byte. The app gains one file in its user-data folder, about 77 MB after a modelled year, plus up to three backups of the same size.

---

## 11. Tables and migrations by milestone

### DB-58

| Milestone | Migration applied | Tables introduced | Catalogue work without a migration |
|---|---|---|---|
| M0 | `0001_foundation` | `meta`, `schema_migration`, `setting`, `library_root`, `item`, `index_state`, `index_problem`, `recent_file`, `pin`, `search_fts` | Spike DB-13; driver port; db worker; migration runner; lint rules. Only `setting` is used by a screen |
| M1 | `0002_terrain` | `terrain_pack`, `terrain_layer` | Pack indexer; library folders; recent packs; extent query |
| M2 | `0003_cache` | `cache_entry` | Pack indexer version 2 fills `vertical_error_mm` and `acquired_on` from manifest v2; imported patches appear as layers |
| M3 | `0004_scenario` | `scenario`, `scenario_coa`, `cap_set`, `cap_set_item`, `cap_table`, `cap_set_member`, `cap_row`, `cap_change`, `template` | Scenario indexer v1; capability CSV and history files; Greek folding; search; name sorting |
| M4 | none | | Scenario indexer v2 fills `scenario_coa`, `n_coas`, `n_graphics` |
| M5 | none | | Scenario indexer v3 fills `n_routes`; cache kinds for cost tiles and exposure |
| M6 | `0005_doctrine` | `doctrine_pack` | Scenario indexer v4 fills `workflow_step`, `n_stale_products`; battle drill, order and product templates |
| M7 | none | | Formation templates as `template` rows. No run is saved |
| M8 | `0006_runs` | `module_pack`, `module`, `binding_list`, `binding`, `assumption_set`, `assumption_module`, `run` | The runner writes the run summary file (DB-03); command-line runs are indexed by the library scan; digest width settled (D9) |
| M9 | none | | Run lifecycle updates `run.status`; side filter in handlers (DB-23) |
| M10 | `0007_review` | `validation_entry`, `event_type`, `run_key_event`, `run_note` | Validation log indexed; `n_overrides` filled. The event and note tables stay empty until M12 |
| M11 | none | | Scenario indexer v5 fills `opfor_mode` and enemy rows of `scenario_coa`; enemy templates |
| M12 | none | | Key events and notes indexed and searchable; branch columns of `run`; view-leak test extended |
| M13 | `0008_batch` | `record_layout`, `layout_measure`, `batch`, `batch_point`, `batch_point_override`, `batch_aggregate`, `batch_histogram`, `batch_layer`; two columns added to `run` | Batch folder indexer; analysis queries |
| M14 | `0009_tactics` | `tactic`, `tag`, `item_tag`, `tactic_anchor`, `tactic_run` | Weekly integrity job, backup rotation and "rebuild index" in settings; the 8-hour soak includes the catalogue; installer check that no native module shipped |

---

## What I could not verify on 9 December 2026

- **Anything on Windows.** `node:sqlite` in Electron 45, WAL behaviour beside antivirus software, paths with Greek characters and the better-sqlite3 Windows binary were not run. The M0 spike decides.
- **Speeds on the target machine.** All timings are from a 4-core cloud VM whose disk flushes are cheap.
- That `node:sqlite` will leave release-candidate status unchanged and that later Electron versions will keep shipping it. The wording of what stability 1.2 promises was not re-read.
- The SQLite Wasm library itself under `app://` (only raw OPFS access was probed), and its speed against native.
- The 3.55.0 release notes. The chronology page's "last updated" line is older than the releases it lists.
- better-sqlite3 13.2.0's own release notes (I read the 13.0.x notes in a stored copy of 28 October and inspected the 13.2.0 package); the C library floor of its Linux binaries; how electron-builder 26.18 places `.node` files; whether ASAR integrity covers unpacked files.
- Kysely with a `node:sqlite` adapter was not run. Drizzle's release candidate was not installed.
- DuckDB and DuckDB-Wasm speed and Wasm sizes; the licence and upkeep of wa-sqlite; libSQL beyond its npm versions.
- SQLCipher's version and licence terms (a search title only); `safeStorage` behaviour on Linux; CSV conventions of Greek-locale spreadsheets (from memory).
- The 20 mock-up screens were not opened. The queries in DB-33 are inferred from the screen names in the build plan.
- The contents of the assumption hash, the capability status names, the run-record layout and the measure names are my reading of the build plan and R3. The M3, M8 and M13 plans fix them; column names here follow those plans, not the reverse.
- The usage model in DB-38 is an estimate.
- The decision to use embedded SQLite comes from stored project memory, not from the build plan files (D1). Confirm it with the owner's record.
- Everything marked [M].

## Sources

Opened on 9 December 2026 (some as stored copies):

- Node.js 24 `node:sqlite` documentation: https://nodejs.org/docs/latest-v24.x/api/sqlite.html
- Node.js 26 `node:sqlite` documentation: https://nodejs.org/docs/latest-v26.x/api/sqlite.html
- Node.js 26 deprecations (DEP0210, DEP0211): https://nodejs.org/docs/latest-v26.x/api/deprecations.html
- Node.js source, bundled SQLite header and build file at tag v24.24.0: https://raw.githubusercontent.com/nodejs/node/v24.24.0/deps/sqlite/sqlite3.h and https://raw.githubusercontent.com/nodejs/node/v24.24.0/deps/sqlite/sqlite.gyp
- Node.js release index: https://nodejs.org/dist/index.json
- Electron issue 45532 (enable `node:sqlite`): https://github.com/electron/electron/issues/45532
- Electron issue 47671 ("No such binding: sqlite" in 37.2.0): https://github.com/electron/electron/issues/47671
- Electron pull request 47706 (fix): https://github.com/electron/electron/pull/47706
- Electron patch list at v45.7.0: https://raw.githubusercontent.com/electron/electron/v45.7.0/patches/node/.patches
- Electron, native Node modules: https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules
- Electron, ASAR integrity: https://www.electronjs.org/docs/latest/tutorial/asar-integrity
- SQLite as an application file format: https://sqlite.org/appfileformat.html
- SQLite write-ahead logging: https://sqlite.org/wal.html
- SQLite pragmas: https://sqlite.org/pragma.html
- SQLite STRICT tables: https://sqlite.org/stricttables.html
- SQLite WITHOUT ROWID: https://sqlite.org/withoutrowid.html
- SQLite FTS5: https://sqlite.org/fts5.html
- SQLite VACUUM: https://sqlite.org/lang_vacuum.html
- SQLite, defence against the dark arts (security): https://sqlite.org/security.html
- SQLite, how to corrupt a database file: https://sqlite.org/howtocorrupt.html
- SQLite, internal versus external BLOBs: https://sqlite.org/intern-v-extern-blob.html
- SQLite `dbhash`: https://sqlite.org/dbhash.html
- SQLite release chronology: https://sqlite.org/chronology.html
- SQLite Wasm persistence: https://sqlite.org/wasm/doc/trunk/persistence.md
- better-sqlite3 releases and README: https://github.com/WiseLibs/better-sqlite3/releases and https://github.com/WiseLibs/better-sqlite3/blob/master/README.md
- Drizzle with `node:sqlite`: https://orm.drizzle.team/docs/connect-node-sqlite
- npm registry entries (versions, sizes, licences) for `better-sqlite3`, `@sqlite.org/sqlite-wasm`, `wa-sqlite`, `@journeyapps/wa-sqlite`, `libsql`, `@libsql/client`, `@tursodatabase/database`, `@duckdb/node-api`, `@duckdb/node-bindings-linux-x64`, `@duckdb/node-bindings-win32-x64`, `@duckdb/duckdb-wasm`, `kysely`, `drizzle-orm`, `apache-arrow`, `@uwdata/flechette`, `parquet-wasm`, `hyparquet`, `hyparquet-writer`, `better-sqlite3-multiple-ciphers`, `electron`: https://www.npmjs.com/
- SQLCipher release notes index (title only): https://www.zetetic.net/blog

Project files read: `build-plan/00-overview.md`, `01-milestones.md`, `02-simulation-accuracy.md`; `tech-plans/research/R1-engineering-standards.md` (security, patterns, schema and dependency sections), `R2-performance-patterns.md` (sections 9 and 12), `R3-simulation-architecture.md` (sections 4, 9, 11 and 14); stored project memory.

Probes run today, all throwaway and in `/tmp`: `node:sqlite` in the Electron 45.7.0 main process, worker threads and utility process; OPFS and isolation under `app://`; the full schema with a modelled year of data, the DB-33 queries and their plans, and the maintenance commands; WAL with concurrent readers; file-byte stability; Greek search and sorting; limits; better-sqlite3 13.2.0 in Node 22 and Electron 45.7.0, and its speed against `node:sqlite`; Kysely and Drizzle bundle sizes.
