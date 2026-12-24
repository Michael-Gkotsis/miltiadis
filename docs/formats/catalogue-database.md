# Format: catalogue database

The one SQLite file that indexes the person's documents and holds the few records that have no file of their own (such as settings and recent files). It is a rebuildable index: recovery from a failure is a rebuild, not a repair.

| | |
|---|---|
| File | `<userData>/catalogue/catalogue.db`, with the small file `install-id` beside it |
| Identity | `PRAGMA application_id = 1296847940` (0x4D4C5444, ASCII "MLTD"), fixed for ever |
| Version | `PRAGMA user_version` is the authority; the table `schema_migration` is the audit |
| Definition | The migrations: [`0001_foundation.sql`](../../packages/app/src/main/storage/migrations/0001_foundation.sql), [`0002_terrain.sql`](../../packages/app/src/main/storage/migrations/0002_terrain.sql) and [`0003_cache.sql`](../../packages/app/src/main/storage/migrations/0003_cache.sql), their SHA-256 in `checksums.json` beside them |
| Plan | [M0 plan 3.7 and 4.7](../plans/M00-foundations.md), [M1 plan 3.7](../plans/M01-offline-map.md), [M2 plan 3.10](../plans/M02-terrain-analysis.md) |
| Written by | The database thread in main, the only writer |

This is not a Zod schema: it is a database, with migrations as code.

## Tables at version 3

Classes: **L** exists only here, **I** can be rebuilt from files, **C** accounts for files that can be made again.

| Table | Class | Holds | Written by |
|---|---|---|---|
| `meta` | L | Facts about the file: `install_id`, `created_at_ms`, `created_by_app`, `clean_shutdown`, `schema_fingerprint` | the opening sequence |
| `schema_migration` | L | One row per applied migration | the migrations |
| `setting` | L | One row per [setting](settings.md), the value as JSON | the settings adapter |
| `library_root` | L | Folders the catalogue indexes: a `library` folder holds `*.tpack` folders, an `external` one is a single pack folder | `library:addRoot`, `packs:openFolder` |
| `recent_file` | L | Recently opened packs, by the absolute path as opened, with the pack's id | each opened pack |
| `pin` | L | Pinned documents | nothing yet |
| `item`, `search_fts` | I | One row per indexed pack and its folded search text | the pack indexer |
| `terrain_pack`, `terrain_layer` | I | What the manifest of a pack says, and a row for each of its files: `basemap`, `contours`, `elevation`, `imagery`, and `grid.<layer>` for a grid file | the pack indexer |
| `index_problem` | I | Pack folders that could not be read or are not sound: a code and a fixed word, never a path or text of the file | the pack indexer |
| `cache_entry` | C | The derived layers kept on disk | nothing yet: M6 |
| `index_state` | I | The indexer's state per kind | nothing yet: each item holds its `indexer_version` |

## Pack rows

- A library folder is read one level deep: its entries named `*.tpack` (links to folders are followed), and the folder itself when it holds a `manifest.json` (`rel_path` is then `.`).
- A pack is read again when the size or the time of its manifest changes, when it was not sound (a wrong digest only on a rescan the person asks for) and when `indexer_version` is lower than the indexer's.
- A pack that vanishes, or whose library folder cannot be listed, is `missing`; its rows stay.
- A grid file has no digest of the whole file. Its header must state the content hash of the manifest; each of its tiles has a CRC-32, checked whenever the tile is read.
- The digests of the archives are checked after the rows are written, in pieces of 1 MiB so other queries are answered meanwhile. Until then `indexer_version` is 0. A wrong digest makes the pack `invalid`, with the problem `hash_mismatch`.

## Rules

- Migrations are forward-only, one transaction each, and never edited after release.
- After migrating, `foreign_key_check`, `quick_check` and the schema fingerprint must pass. The fingerprint is the SHA-256 of the schema's rows; each version has its value in `fingerprint.ts`.
- A file that another application made, cannot be read, fails a check or has another fingerprint is renamed to `catalogue.broken-<n>.db` (with its side files). A new one, built first as `catalogue.next.db`, takes its name. It keeps the settings that still parse, the library folders, the recent packs and the pins; what the old file no longer gives comes from the backup. The pack rows are written again by the next scan.
- A file with a higher `user_version` comes from a newer app: it is left as it is, settings live in memory for that session and there is no library. So does any failure of the system (busy, full disk, no permission).
- A file whose `meta.install_id` differs from `install-id` was copied from elsewhere: it takes the id beside it.
- On Linux the folder has mode 0700 and the files 0600.
- Hashes are raw 32-byte blobs; times are wall-clock milliseconds in columns that end in `_at_ms`.

## Backups

Each is a whole copy of the database, made after the write-ahead log is moved into the file.

| File | Made | Used |
|---|---|---|
| `catalogue.before-v<n>.db` | Before an existing file is migrated to version `n` | By a person, by hand; the app never reads it |
| `catalogue.backup.db` | After a change of the library folders or the recent packs, and at quit | By a rebuild, and by a start that finds no database, or an empty one, beside it (`storage.rebuilt`, reason `missing`) |

To start with an empty catalogue, delete `catalogue.db` and `catalogue.backup.db`.
