/**
 * The rows that exist only in the catalogue, read whole and written back whole (DB-04, DB-21).
 *
 * @remarks
 * Owns: copying `library_root`, `recent_file` and `pin` from a damaged or backed-up file into a new
 * one. `setting` has its own queries (`settings.ts`).
 * Does not own: when that happens (`../open.ts`) or the everyday use of these tables
 * (`library.ts`).
 * Runs in: the database thread.
 */
import * as z from 'zod/mini';
import { defineQuery } from './define-query.ts';

const Text = z.string();
const Int = z.number().check(z.int());
const NullableInt = z.nullable(Int);

/** Every library folder. */
export const selectRootRows = defineQuery({
  sql: `SELECT root_id, kind, abs_path, label, added_at_ms, last_scan_ms, status
        FROM library_root ORDER BY root_id`,
  params: z.tuple([]),
  row: z.strictObject({
    root_id: Int,
    kind: z.enum(['builtin', 'library', 'external']),
    abs_path: Text,
    label: Text,
    added_at_ms: Int,
    last_scan_ms: NullableInt,
    status: z.enum(['ok', 'missing', 'read_only']),
  }),
});

/** A library folder as it was, with its id. */
export const insertRootRow = defineQuery({
  sql: `INSERT INTO library_root (root_id, kind, abs_path, label, added_at_ms, last_scan_ms, status)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  params: z.tuple([
    Int,
    z.enum(['builtin', 'library', 'external']),
    Text,
    Text,
    Int,
    NullableInt,
    z.enum(['ok', 'missing', 'read_only']),
  ]),
  row: z.strictObject({}),
});

/** Every recently opened document. */
export const selectRecentRows = defineQuery({
  sql: `SELECT kind, locator, uid, title, opened_at_ms, open_count FROM recent_file
        ORDER BY kind, locator`,
  params: z.tuple([]),
  row: z.strictObject({
    kind: Text,
    locator: Text,
    uid: z.nullable(Text),
    title: Text,
    opened_at_ms: Int,
    open_count: Int,
  }),
});

/** A recently opened document as it was. */
export const insertRecentRow = defineQuery({
  sql: `INSERT INTO recent_file (kind, locator, uid, title, opened_at_ms, open_count)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  params: z.tuple([Text, Text, z.nullable(Text), Text, Int, Int]),
  row: z.strictObject({}),
});

/** Every pinned item. */
export const selectPinRows = defineQuery({
  sql: 'SELECT kind, uid, pinned_at_ms FROM pin ORDER BY kind, uid',
  params: z.tuple([]),
  row: z.strictObject({ kind: Text, uid: Text, pinned_at_ms: Int }),
});

/** A pinned item as it was. */
export const insertPinRow = defineQuery({
  sql: 'INSERT INTO pin (kind, uid, pinned_at_ms) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
  params: z.tuple([Text, Text, Int]),
  row: z.strictObject({}),
});
