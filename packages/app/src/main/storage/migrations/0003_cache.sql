-- 0003_cache (M2). See docs/plans/M02-terrain-analysis.md section 3.10 and R5 section 4.
-- Derived layers live as files named by their key under cache/<first two hex digits>/<key>.
-- Reading a cached file never needs this table; it exists for eviction, invalidation and the storage screen.
-- M2 creates the table and writes no row: the memory tier needs no accounting. M6 adds the disk tier (IMP-17).
CREATE TABLE cache_entry (                -- [C] rebuildable by listing the cache folder (last-use times are lost)
  key              BLOB PRIMARY KEY CHECK (length(key) = 32),   -- section 3.8
  kind             TEXT    NOT NULL,      -- 'viewshed', 'slope_tile', 'cost_tile', 'exposure', 'range_card' ...
  pack_hash        BLOB    NOT NULL CHECK (length(pack_hash) = 32),   -- effective terrain hash
  producer         TEXT    NOT NULL,      -- kernel id
  producer_version INTEGER NOT NULL,      -- terrainModelVersion
  bytes            INTEGER NOT NULL CHECK (bytes >= 0),
  created_at_ms    INTEGER NOT NULL,
  last_used_at_ms  INTEGER NOT NULL,      -- written in batches, at most once per entry per minute
  pinned           INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1))
) STRICT, WITHOUT ROWID;
CREATE INDEX cache_lru ON cache_entry(last_used_at_ms) WHERE pinned = 0;
-- No index on pack_hash: invalidating a pack is rare and a scan of 50,000 rows took about 0.1 s (DB-34).
