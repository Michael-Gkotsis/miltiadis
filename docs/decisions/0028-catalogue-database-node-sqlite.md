---
status: accepted
date: 2026-12-11
decision-makers: Michael Gkotsis (owner)
source: shared decisions 2.4 and 3.6 (plan; no DR or PA id)
---
# Keep a rebuildable catalogue in SQLite through `node:sqlite` behind `SqlDriver`, on one worker thread in main; files stay the truth

## Context and Problem Statement
The build plan had no database. Later screens need joined, sorted and filtered views over many small facts: the library, the capability history, Greek search, run lists and batch aggregates. The owner decided on 9 December 2026 that the tool gets a properly designed database. Which engine, which process owns it, and what is its role next to the files?

## Decision Drivers
- Files remain the truth; the database must be rebuildable from them.
- No native build, no unpacked file and no new licence entry where avoidable.
- The same module should serve the app and the command-line tools.
- The synchronous API must not block the main thread.

## Considered Options
- `node:sqlite`, built into Node 24 and Electron 45, behind a `SqlDriver` port.
- better-sqlite3 13.x behind the same port.
- SQLite Wasm with OPFS, wa-sqlite, libSQL, DuckDB or DuckDB-Wasm.
- Plain files with an in-memory index.
- SQLite as the scenario file format.

## Decision Outcome
Chosen option: "`node:sqlite` behind `SqlDriver`", because it adds no dependency, no native build, no file outside the ASAR archive and no licence entry, and is fast enough by two orders of magnitude. One file, `catalogue.db`, is a rebuildable index over files, plus the few records with no file of their own (settings, recent files, pins, cache accounting). It is never under a digest.

### Consequences
- One worker thread in the main process holds the single read-write connection in WAL mode. The renderer uses typed IPC checked with Zod. Engines, the batch process and the command-line tools never open the database.
- Raw SQL with typed prepared statements, no ORM; migrations are numbered, forward-only, and `0001_foundation` is written at M0. The SQLite `application_id` is 0x4D4C5444 ("MLTD").
- Capability tables: one canonical values CSV and one history CSV per table are the truth; the database indexes them. Batch results: a fixed-layout integer results file is the truth; only aggregates and histograms go into SQLite.
- The fallback is better-sqlite3 13.x behind the same port (a native file outside the archive, a signature on Windows and a licence entry). It is not installed until needed.
- `node:sqlite` is a release candidate API (stability 1.2) and has broken once in an Electron release (37.2.0); all use goes through one driver file, and a permanent test runs in the packaged app.
- SQLite is rejected as the scenario file format: the same content did not give the same bytes in the research probe (ADR-0010).

### Confirmation
Present: the `local/single-door` rule (`node:sqlite` only in `node-sqlite-driver.ts`) and the SQL rules (`prepare` and `exec` take a constant string), with fixtures that must fail (M00-T04). Planned: the driver, opening sequence, migration runner and schema fingerprint (M00-T15), and spike S-12 (the six points of DB-13 in main, the database thread, the utility process and a thread inside it, in the packaged app with fuses set). Neither exists yet.

## Pros and Cons of the Options
### `node:sqlite`
- Good, because it costs zero installer bytes, builds nothing and has safe defaults (foreign keys on, defensive mode on, extensions off).
- Bad, because the API is a release candidate and was not probed on Windows before M0.

### better-sqlite3
- Good, because it is mature and N-API since 13.0.0.
- Bad, because it adds a native file outside the archive, a Windows signature and a licence entry. It is the fallback.

### The other engines
- Rejected in the research: OPFS data sits in Chromium's profile under opaque names and Node has no OPFS; wa-sqlite activity is in forks; libSQL is a rewrite below 1.0; DuckDB is 64 to 97 MB of native library.

### Plain files with an in-memory index
- Good, because it is enough up to about 10,000 items.
- Bad, because from M3 the screens need joins and search, and the alternative is hand-writing an index, a search engine and a transaction log.

### SQLite as the scenario format
- Rejected, see ADR-0010.

## More Information
Sources: shared decisions 2.4 and 3.6 (`docs/plans/00-shared-decisions.md`); research R5 (`docs/plans/research/R5-database-design.md`, DB-01, DB-07 to DB-14). The M0 plan section 9.5 states the record's content. R5 chose a worker thread in main over a utility process (a second Node process costs tens of megabytes on an 8 GB machine). Consulted and informed parties are not stated in the sources.
