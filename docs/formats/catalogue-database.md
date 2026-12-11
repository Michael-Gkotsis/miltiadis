# Format: catalogue database

The one SQLite file that indexes the person's documents and holds the few records that have no file of their own (such as settings and recent files). It is a rebuildable index: recovery from a failure is a rebuild, not a repair.

| | |
|---|---|
| File | `<userData>/catalogue/catalogue.db`, with the small file `install-id` beside it |
| Identity | `PRAGMA application_id = 1296847940` (0x4D4C5444, ASCII "MLTD"), fixed for ever |
| Version | `PRAGMA user_version` is the authority; the table `schema_migration` is the audit |
| Plan | [M0 plan 3.7](../plans/M00-foundations.md); migration `0001_foundation` |
| Written by | The database thread in main (M00-T15), the only writer |

This is not a Zod schema: it is a database, with migrations as code. The tables, their classes and the DDL are in the plan until M00-T15 writes `0001_foundation.sql`, which then becomes the definition, and this page lists the tables.

## Rules known now

- Migrations are forward-only, one transaction each, and never edited after release; `checksums.json` holds the SHA-256 of each file.
- At M0 only `meta`, `schema_migration` and `setting` are written.
- On Linux the folder is created with mode 0700 and the file 0600.
- Hashes are raw 32-byte blobs; times are wall-clock milliseconds in columns that end in `_at_ms`.
