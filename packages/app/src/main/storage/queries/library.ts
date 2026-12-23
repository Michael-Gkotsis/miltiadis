/**
 * The statements of the library folders, the problems of their scan and the recently opened packs
 * (M1 plan 3.7, 7.4; DB-19).
 *
 * @remarks
 * Owns: the text and row shapes of those statements.
 * Does not own: when they run (`../repos/library-repo.ts`, `../indexers/`) or the items of the packs
 * (`packs.ts`).
 * Runs in: the database thread.
 */
import * as z from 'zod/mini';
import { defineQuery } from './define-query.ts';

const Text = z.string();
const Int = z.number().check(z.int());
const Kind = z.enum(['builtin', 'library', 'external']);
const Status = z.enum(['ok', 'missing', 'read_only']);
const Code = z.enum(['parse', 'schema', 'newer_schema', 'hash_mismatch', 'io']);

const root = z.strictObject({
  root_id: Int,
  kind: Kind,
  abs_path: Text,
  label: Text,
  status: Status,
});

/** Every library folder, in the order they were added. */
export const selectRoots = defineQuery({
  sql: 'SELECT root_id, kind, abs_path, label, status FROM library_root ORDER BY root_id',
  params: z.tuple([]),
  row: root,
});

/** The library folder at a path. */
export const selectRootByPath = defineQuery({
  sql: 'SELECT root_id, kind, abs_path, label, status FROM library_root WHERE abs_path = ?',
  params: z.tuple([Text]),
  row: root,
});

/** A new library folder. */
export const insertRoot = defineQuery({
  sql: `INSERT INTO library_root (kind, abs_path, label, added_at_ms) VALUES (?, ?, ?, ?)
        RETURNING root_id`,
  params: z.tuple([Kind, Text, Text, Int]),
  row: z.strictObject({ root_id: Int }),
});

/** What the last scan of a folder found. */
export const updateRootScan = defineQuery({
  sql: 'UPDATE library_root SET status = ?, last_scan_ms = ? WHERE root_id = ?',
  params: z.tuple([Status, Int, Int]),
  row: z.strictObject({}),
});

/** Forgets a folder; its items and problems go with it. */
export const deleteRoot = defineQuery({
  sql: 'DELETE FROM library_root WHERE root_id = ?',
  params: z.tuple([Int]),
  row: z.strictObject({}),
});

/** Records what could not be read at a place. */
export const upsertProblem = defineQuery({
  sql: `INSERT INTO index_problem (root_id, rel_path, code, message, seen_at_ms) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (root_id, rel_path) DO UPDATE SET
          code = excluded.code, message = excluded.message, seen_at_ms = excluded.seen_at_ms`,
  params: z.tuple([Int, Text, Code, Text, Int]),
  row: z.strictObject({}),
});

/** The problem of one place. */
export const selectProblem = defineQuery({
  sql: 'SELECT code, message FROM index_problem WHERE root_id = ? AND rel_path = ?',
  params: z.tuple([Int, Text]),
  row: z.strictObject({ code: Code, message: Text }),
});

/** Forgets the problem of one place. */
export const deleteProblem = defineQuery({
  sql: 'DELETE FROM index_problem WHERE root_id = ? AND rel_path = ?',
  params: z.tuple([Int, Text]),
  row: z.strictObject({}),
});

/** The places of a folder that have a problem. */
export const selectProblemPlaces = defineQuery({
  sql: 'SELECT rel_path FROM index_problem WHERE root_id = ?',
  params: z.tuple([Int]),
  row: z.strictObject({ rel_path: Text }),
});

/** A page of problems after a place; `(0, '')` is before the first. */
export const selectProblems = defineQuery({
  sql: `SELECT root_id, rel_path, code FROM index_problem WHERE (root_id, rel_path) > (?, ?)
        ORDER BY root_id, rel_path LIMIT ?`,
  params: z.tuple([Int, Text, Int]),
  row: z.strictObject({ root_id: Int, rel_path: Text, code: Code }),
});

/** How many places have a problem. */
export const countProblems = defineQuery({
  sql: 'SELECT count(*) AS n FROM index_problem',
  params: z.tuple([]),
  row: z.strictObject({ n: Int }),
});

/** Records that a document was opened, again or for the first time. */
export const touchRecent = defineQuery({
  sql: `INSERT INTO recent_file (kind, locator, uid, title, opened_at_ms) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (kind, locator) DO UPDATE SET uid = excluded.uid, title = excluded.title,
          opened_at_ms = excluded.opened_at_ms, open_count = open_count + 1`,
  params: z.tuple([Text, Text, z.nullable(Text), Text, Int]),
  row: z.strictObject({}),
});

/** The recently opened packs, the latest first. */
export const selectRecentPacks = defineQuery({
  sql: `SELECT locator, uid FROM recent_file WHERE kind = 'terrain_pack'
        ORDER BY opened_at_ms DESC, locator LIMIT ?`,
  params: z.tuple([Int]),
  row: z.strictObject({ locator: Text, uid: z.nullable(Text) }),
});
