# Format: catalogue database

The one SQLite file that indexes the person's documents and holds the few records that have no file of their own (such as settings and recent files). It is a rebuildable index: recovery from a failure is a rebuild, not a repair.

| | |
|---|---|
| File | `<userData>/catalogue/catalogue.db`, with the small file `install-id` beside it |
| Identity | `PRAGMA application_id = 1296847940` (0x4D4C5444, ASCII "MLTD"), fixed for ever |
| Version | `PRAGMA user_version` is the authority; the table `schema_migration` is the audit |
| Definition | The migrations: [`0001_foundation.sql`](../../packages/app/src/main/storage/migrations/0001_foundation.sql), their SHA-256 in `checksums.json` beside it |
| Plan | [M0 plan 3.7 and 4.7](../plans/M00-foundations.md) |
| Written by | The database thread in main, the only writer |

This is not a Zod schema: it is a database, with migrations as code.

## Tables at version 1

Classes: **L** exists only here, **I** can be rebuilt from files.

| Table | Class | Holds | Written at M0 |
|---|---|---|---|
| `meta` | L | Facts about the file: `install_id`, `created_at_ms`, `created_by_app`, `clean_shutdown`, `schema_fingerprint` | yes |
| `schema_migration` | L | One row per applied migration | yes |
| `setting` | L | One row per [setting](settings.md), the value as JSON | yes |
| `library_root` | L | Folders the catalogue indexes | no (M1) |
| `item`, `index_state`, `index_problem`, `search_fts` | I | Catalogued documents, the indexer's state and the search index | no |
| `recent_file`, `pin` | L | Recently opened and pinned documents | no |

## Rules

- Migrations are forward-only, one transaction each, and never edited after release.
- After migrating, `foreign_key_check`, `quick_check` and the schema fingerprint must pass. The fingerprint is the SHA-256 of the schema's rows; each version has its value in `fingerprint.ts`.
- A file that another application made, cannot be read, fails a check or has another fingerprint is renamed to `catalogue.broken-<n>.db` (with its side files). A new one, built first as `catalogue.next.db`, takes its name and keeps the settings that still parse.
- A file with a higher `user_version` comes from a newer app: it is left as it is, and settings live in memory for that session. So does any failure of the system (busy, full disk, no permission).
- A file whose `meta.install_id` differs from `install-id` was copied from elsewhere: it takes the id beside it.
- On Linux the folder has mode 0700 and the files 0600.
- Hashes are raw 32-byte blobs; times are wall-clock milliseconds in columns that end in `_at_ms`.
