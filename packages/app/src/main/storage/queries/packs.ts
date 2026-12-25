/**
 * The statements of the terrain pack items: writing one pack's rows and reading the pack list
 * (M1 plan 3.7; R5 DB-33).
 *
 * @remarks
 * Owns: the text and row shapes of the statements over `item`, `terrain_pack`, `terrain_layer` and
 * `search_fts`.
 * Does not own: when they run (`../indexers/`, `../repos/pack-repo.ts`) or the folders
 * (`library.ts`).
 * Runs in: the database thread.
 *
 * The list is paged by key, on the indexes `item_kind_name` and `item_kind_recent` (DB-31, DB-36);
 * the box query scans `item`.
 */
import * as z from 'zod/mini';
import { defineQuery } from './define-query.ts';

const Text = z.string();
const NullableText = z.nullable(Text);
const Int = z.number().check(z.int());
const NullableInt = z.nullable(Int);
const Blob = z.instanceof(Uint8Array);
const Status = z.enum(['ok', 'missing', 'invalid', 'newer_schema']);

/** The columns of one row of the pack list. */
const summary = z.strictObject({
  item_pk: Int,
  uid: NullableText,
  name: Text,
  sort_name: Text,
  content_hash: z.nullable(Blob),
  utm_zone: NullableInt,
  finest_cell_mm: NullableInt,
  vertical_datum: NullableText,
  licence: NullableText,
  bytes: Int,
  min_lon_e7: NullableInt,
  min_lat_e7: NullableInt,
  max_lon_e7: NullableInt,
  max_lat_e7: NullableInt,
  status: Status,
  modified_at_ms: Int,
});

/** A row of `selectPackList` and its relatives. */
export type PackListRow = z.infer<typeof summary>;

const LIST = `SELECT i.item_pk, i.uid, i.name, i.sort_name, i.content_hash, p.utm_zone,
    p.finest_cell_mm, p.vertical_datum, p.licence, i.bytes, i.min_lon_e7, i.min_lat_e7,
    i.max_lon_e7, i.max_lat_e7, i.status, i.modified_at_ms
  FROM item i LEFT JOIN terrain_pack p ON p.item_pk = i.item_pk
  WHERE i.kind = 'terrain_pack'`;

/** A page by name after a name and id; `('', 0)` is before the first. */
export const selectPacksByName = defineQuery({
  sql: `${LIST} AND (i.sort_name, i.item_pk) > (?, ?) ORDER BY i.sort_name, i.item_pk LIMIT ?`,
  params: z.tuple([Text, Int, Int]),
  row: summary,
});

/** A page by time, the latest first, after a time and id. */
export const selectPacksByRecent = defineQuery({
  sql: `${LIST} AND (i.modified_at_ms, i.item_pk) < (?, ?)
        ORDER BY i.modified_at_ms DESC, i.item_pk DESC LIMIT ?`,
  params: z.tuple([Int, Int, Int]),
  row: summary,
});

/** One pack. */
export const selectPack = defineQuery({
  sql: `${LIST} AND i.item_pk = ?`,
  params: z.tuple([Int]),
  row: summary,
});

/** The packs that have a `uid`, such as the copies of one pack. */
export const selectPacksByUid = defineQuery({
  sql: `${LIST} AND i.uid = ? ORDER BY i.item_pk`,
  params: z.tuple([Text]),
  row: summary,
});

/** The packs whose box meets a box, given as its east, west, north and south edges. */
export const selectPacksMeeting = defineQuery({
  sql: `${LIST} AND i.min_lon_e7 <= ? AND i.max_lon_e7 >= ? AND i.min_lat_e7 <= ?
          AND i.max_lat_e7 >= ?
        ORDER BY i.sort_name, i.item_pk`,
  params: z.tuple([Int, Int, Int, Int]),
  row: summary,
});

/** The layers of one pack. */
export const selectLayers = defineQuery({
  sql: `SELECT layer_key, format, cell_mm, rel_path, bytes, content_hash FROM terrain_layer
        WHERE item_pk = ? ORDER BY layer_key`,
  params: z.tuple([Int]),
  row: z.strictObject({
    layer_key: Text,
    format: z.enum(['pmtiles', 'gridstore']),
    cell_mm: NullableInt,
    rel_path: Text,
    bytes: Int,
    content_hash: Blob,
  }),
});

/** The sources of one pack, as JSON. */
export const selectSources = defineQuery({
  sql: 'SELECT sources_json FROM terrain_pack WHERE item_pk = ?',
  params: z.tuple([Int]),
  row: z.strictObject({ sources_json: Text }),
});

/** Where the pack of an item lies and what the catalogue says of it. */
export const selectPackPlace = defineQuery({
  sql: `SELECT r.root_id, r.abs_path, i.rel_path, i.status, i.uid, i.name, x.message AS problem FROM item i
        JOIN library_root r ON r.root_id = i.root_id
        LEFT JOIN index_problem x ON x.root_id = i.root_id AND x.rel_path = i.rel_path
        WHERE i.kind = 'terrain_pack' AND i.item_pk = ?`,
  params: z.tuple([Int]),
  row: z.strictObject({
    root_id: Int,
    abs_path: Text,
    rel_path: Text,
    status: Status,
    uid: NullableText,
    name: Text,
    problem: NullableText,
  }),
});

/** What the scan compares a place with. */
export const selectItemAt = defineQuery({
  sql: `SELECT item_pk, fp_size, fp_mtime_ms, indexer_version, status FROM item
        WHERE root_id = ? AND rel_path = ?`,
  params: z.tuple([Int, Text]),
  row: z.strictObject({
    item_pk: Int,
    fp_size: NullableInt,
    fp_mtime_ms: NullableInt,
    indexer_version: Int,
    status: Status,
  }),
});

/** The items of a folder, to find those that vanished. */
export const selectItemsOfRoot = defineQuery({
  sql: 'SELECT item_pk, rel_path, status FROM item WHERE root_id = ? ORDER BY rel_path',
  params: z.tuple([Int]),
  row: z.strictObject({ item_pk: Int, rel_path: Text, status: Status }),
});

/** Writes the item of a pack; an item already at that place keeps its id. */
export const upsertItem = defineQuery({
  sql: `INSERT INTO item (kind, root_id, rel_path, uid, content_hash, schema_version, container,
          name, sort_name, description, bytes, fp_size, fp_mtime_ms, modified_at_ms,
          min_lon_e7, max_lon_e7, min_lat_e7, max_lat_e7, indexer_version, indexed_at_ms, status)
        VALUES ('terrain_pack', ?, ?, ?, ?, ?, 'folder', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (root_id, rel_path) WHERE rel_path IS NOT NULL DO UPDATE SET
          uid = excluded.uid, content_hash = excluded.content_hash,
          schema_version = excluded.schema_version, name = excluded.name,
          sort_name = excluded.sort_name, description = excluded.description,
          bytes = excluded.bytes, fp_size = excluded.fp_size, fp_mtime_ms = excluded.fp_mtime_ms,
          modified_at_ms = excluded.modified_at_ms, min_lon_e7 = excluded.min_lon_e7,
          max_lon_e7 = excluded.max_lon_e7, min_lat_e7 = excluded.min_lat_e7,
          max_lat_e7 = excluded.max_lat_e7, indexer_version = excluded.indexer_version,
          indexed_at_ms = excluded.indexed_at_ms, status = excluded.status
        RETURNING item_pk`,
  params: z.tuple([
    Int,
    Text,
    NullableText,
    z.nullable(Blob),
    Int,
    Text,
    Text,
    Text,
    Int,
    Int,
    Int,
    Int,
    NullableInt,
    NullableInt,
    NullableInt,
    NullableInt,
    Int,
    Int,
    Status,
  ]),
  row: z.strictObject({ item_pk: Int }),
});

/** Sets what a later look at an item's files found. */
export const updateItemStatus = defineQuery({
  sql: 'UPDATE item SET status = ?, indexer_version = ? WHERE item_pk = ?',
  params: z.tuple([Status, Int, Int]),
  row: z.strictObject({}),
});

/** Forgets an item; its pack rows and its place in the search go with it. */
export const deleteItem = defineQuery({
  sql: 'DELETE FROM item WHERE item_pk = ?',
  params: z.tuple([Int]),
  row: z.strictObject({}),
});

/** Removes the pack rows of an item; its layers go with them. */
export const deletePackRows = defineQuery({
  sql: 'DELETE FROM terrain_pack WHERE item_pk = ?',
  params: z.tuple([Int]),
  row: z.strictObject({}),
});

/** The pack row of an item. */
export const insertPackRow = defineQuery({
  sql: `INSERT INTO terrain_pack (item_pk, utm_zone, finest_cell_mm, vertical_datum, licence,
          acquired_on, n_layers, sources_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  params: z.tuple([Int, Int, Int, Text, Text, NullableText, Int, Text]),
  row: z.strictObject({}),
});

/** One layer row of a pack. */
export const insertLayerRow = defineQuery({
  sql: `INSERT INTO terrain_layer (item_pk, layer_key, format, cell_mm, vertical_error_mm,
          acquired_on, rel_path, bytes, content_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  params: z.tuple([
    Int,
    Text,
    z.enum(['pmtiles', 'gridstore']),
    NullableInt,
    NullableInt,
    NullableText,
    Text,
    Int,
    Blob,
  ]),
  row: z.strictObject({}),
});

/** Removes an item from the search index; its row id is `item_pk * 2`. */
export const deleteSearch = defineQuery({
  sql: 'DELETE FROM search_fts WHERE rowid = ? * 2',
  params: z.tuple([Int]),
  row: z.strictObject({}),
});

/** Puts an item's folded text into the search index. */
export const insertSearch = defineQuery({
  sql: `INSERT INTO search_fts (rowid, title, body, tags) VALUES (? * 2, ?, ?, '')`,
  params: z.tuple([Int, Text, Text]),
  row: z.strictObject({}),
});
