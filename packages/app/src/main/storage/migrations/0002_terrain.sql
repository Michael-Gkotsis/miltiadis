-- 0002_terrain (M1). See docs/plans/M01-offline-map.md section 3.7 and R5 section 4.
-- Columns marked v2 are filled from manifest v2 (M2) and stay NULL at M1.
CREATE TABLE terrain_pack (               -- [I] source of truth: the pack's manifest.json
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  utm_zone         INTEGER NOT NULL CHECK (utm_zone BETWEEN 1 AND 60),   -- the pack's one forced zone
  finest_cell_mm   INTEGER NOT NULL CHECK (finest_cell_mm > 0),         -- manifest.resolution.finestCellMm
  vertical_datum   TEXT    NOT NULL,
  licence          TEXT    NOT NULL,
  acquired_on      TEXT CHECK (acquired_on IS NULL OR acquired_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),  -- v2
  n_layers         INTEGER NOT NULL,
  sources_json     TEXT    NOT NULL CHECK (json_valid(sources_json))    -- display only: never filtered on
) STRICT;

CREATE TABLE terrain_layer (              -- [I]
  item_pk           INTEGER NOT NULL REFERENCES terrain_pack(item_pk) ON DELETE CASCADE,
  layer_key         TEXT    NOT NULL,     -- M1: 'basemap', 'contours', 'elevation', 'imagery'; M2 adds grid-store layers
  format            TEXT    NOT NULL CHECK (format IN ('pmtiles','gridstore')),
  cell_mm           INTEGER,              -- manifest sourceCellMm; NULL for vector layers
  vertical_error_mm INTEGER,              -- v2
  acquired_on       TEXT,                 -- v2
  rel_path          TEXT    NOT NULL,     -- inside the pack
  bytes             INTEGER NOT NULL,
  content_hash      BLOB    NOT NULL CHECK (length(content_hash) = 32),
  PRIMARY KEY (item_pk, layer_key)
) STRICT, WITHOUT ROWID;
