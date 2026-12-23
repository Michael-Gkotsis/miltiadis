-- 0001_foundation (M0). See docs/plans/M00-foundations.md section 3.7 and R5 section 4.
-- Conventions for every table:
--   STRICT; integer surrogate keys named *_pk; hashes are raw BLOBs (SHA-256 = 32 bytes);
--   *_at_ms = wall clock, Unix epoch milliseconds, UTC (allowed here: nothing in this file is ever digested);
--   *_e7   = WGS 84 degrees x 10^7 as INTEGER (1.1 cm), extents rounded outward;
--   *_mm   = millimetres; *_ms = milliseconds; text keys used for ordering are ASCII ([a-z0-9_.-]).

CREATE TABLE meta (                       -- [L] one row per fact about this database file
  key   TEXT PRIMARY KEY,                 -- 'install_id', 'created_at_ms', 'created_by_app', 'clean_shutdown',
  value TEXT NOT NULL                     -- 'last_quick_check_ms', 'last_backup_ms', 'schema_fingerprint'
) STRICT, WITHOUT ROWID;

CREATE TABLE schema_migration (           -- [L] audit; PRAGMA user_version is the authority
  version       INTEGER PRIMARY KEY,      -- equals user_version after the step
  name          TEXT    NOT NULL,         -- '0001_foundation'
  checksum      BLOB    NOT NULL CHECK (length(checksum) = 32),   -- SHA-256 of the migration's SQL text
  app_version   TEXT    NOT NULL,
  applied_at_ms INTEGER NOT NULL,
  duration_ms   INTEGER NOT NULL
) STRICT;

CREATE TABLE setting (                    -- [L] application settings; one key per Zod-typed setting
  key           TEXT PRIMARY KEY,         -- 'ui.locale', 'dev.overlay.visible', 'window.bounds', ...
  value         TEXT NOT NULL CHECK (json_valid(value)),          -- JSON; shape owned by SettingSchemas
  updated_at_ms INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE library_root (               -- [L] folders the catalogue indexes (first used at M1)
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
  parent_item_pk INTEGER REFERENCES item(item_pk) ON DELETE CASCADE,
  sub_key        TEXT,                    -- key inside the parent for sub-documents
  uid            TEXT,                    -- stable document id read from the file; copies share it
  content_hash   BLOB CHECK (content_hash IS NULL OR length(content_hash) = 32),
  schema_version INTEGER NOT NULL,        -- document schema version as stored on disk
  container      TEXT NOT NULL CHECK (container IN ('folder','zip','file','embedded')),
  name           TEXT NOT NULL,           -- display name as written by the user (any script)
  sort_name      TEXT NOT NULL,           -- name folded as for search (DB-30)
  description    TEXT NOT NULL DEFAULT '',
  bytes          INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  fp_size        INTEGER,                 -- fingerprint of the manifest file: size in bytes ...
  fp_mtime_ms    INTEGER,                 -- ... and modification time; a mismatch triggers re-indexing
  modified_at_ms INTEGER NOT NULL,
  min_lon_e7     INTEGER, max_lon_e7 INTEGER, min_lat_e7 INTEGER, max_lat_e7 INTEGER,
  indexer_version INTEGER NOT NULL,
  indexed_at_ms  INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','missing','invalid','newer_schema')),
  CHECK ((rel_path IS NOT NULL AND root_id IS NOT NULL) OR (parent_item_pk IS NOT NULL AND sub_key IS NOT NULL)),
  CHECK ((min_lon_e7 IS NULL) = (max_lon_e7 IS NULL) AND (min_lon_e7 IS NULL) = (min_lat_e7 IS NULL)
         AND (min_lon_e7 IS NULL) = (max_lat_e7 IS NULL)),
  CHECK (min_lon_e7 IS NULL OR (min_lon_e7 <= max_lon_e7 AND min_lat_e7 <= max_lat_e7
         AND min_lon_e7 >= -1800000000 AND max_lon_e7 <= 1800000000
         AND min_lat_e7 >=  -900000000 AND max_lat_e7 <=  900000000))
) STRICT;
CREATE UNIQUE INDEX item_location    ON item(root_id, rel_path) WHERE rel_path IS NOT NULL;
CREATE UNIQUE INDEX item_sub         ON item(parent_item_pk, sub_key) WHERE sub_key IS NOT NULL;
CREATE INDEX        item_kind_recent ON item(kind, modified_at_ms DESC, item_pk DESC);
CREATE INDEX        item_kind_name   ON item(kind, sort_name, item_pk);
CREATE INDEX        item_uid         ON item(uid) WHERE uid IS NOT NULL;
CREATE INDEX        item_hash        ON item(content_hash) WHERE content_hash IS NOT NULL;
CREATE INDEX        item_parent      ON item(parent_item_pk, kind) WHERE parent_item_pk IS NOT NULL;

CREATE TABLE index_state (                -- [I] one row per item kind: has the indexer changed since the last scan?
  kind              TEXT PRIMARY KEY,
  indexer_version   INTEGER NOT NULL,
  last_full_scan_ms INTEGER,
  dirty             INTEGER NOT NULL DEFAULT 0 CHECK (dirty IN (0,1))
) STRICT, WITHOUT ROWID;

CREATE TABLE index_problem (              -- [I] files the indexer could not read
  root_id    INTEGER NOT NULL REFERENCES library_root(root_id) ON DELETE CASCADE,
  rel_path   TEXT NOT NULL,
  code       TEXT NOT NULL,               -- 'parse', 'schema', 'newer_schema', 'hash_mismatch', 'io'
  message    TEXT NOT NULL,
  seen_at_ms INTEGER NOT NULL,
  PRIMARY KEY (root_id, rel_path)
) STRICT, WITHOUT ROWID;

CREATE TABLE recent_file (                -- [L] keyed by document identity, never by item_pk
  kind         TEXT NOT NULL,
  locator      TEXT NOT NULL,             -- absolute path as opened
  uid          TEXT,
  title        TEXT NOT NULL,
  opened_at_ms INTEGER NOT NULL,
  open_count   INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kind, locator)
) STRICT, WITHOUT ROWID;
CREATE INDEX recent_file_latest ON recent_file(opened_at_ms DESC);

CREATE TABLE pin (                        -- [L] pinned items, by stable document id
  kind         TEXT NOT NULL,
  uid          TEXT NOT NULL,
  pinned_at_ms INTEGER NOT NULL,
  PRIMARY KEY (kind, uid)
) STRICT, WITHOUT ROWID;

-- Full-text index over names, descriptions and tags. Text is folded by the application before it is
-- inserted and before it is matched (lower case, accents stripped, final sigma folded): DB-30.
-- rowid = item_pk * 2 for items, note_pk * 2 + 1 for run notes.
CREATE VIRTUAL TABLE search_fts USING fts5(   -- [I]
  title, body, tags,
  content = '', contentless_delete = 1,
  tokenize = "unicode61 remove_diacritics 2",
  prefix = '2 3 4'
);

-- Keep the search index in step with `item` whatever path deletes a row (cascades included).
CREATE TRIGGER item_ad AFTER DELETE ON item BEGIN
  DELETE FROM search_fts WHERE rowid = old.item_pk * 2;
END;
