/**
 * The statements about the database itself: `meta`, `schema_migration` and the schema table
 * (M0 plan 3.7, 4.7).
 *
 * @remarks
 * Owns: reading and writing facts about the file, the migration audit row and the rows the schema
 * fingerprint is computed from.
 * Does not own: when they run (`../open.ts`, `../migrate.ts`, `../fingerprint.ts`).
 * Runs in: the database thread.
 */
import * as z from 'zod/mini';
import { defineQuery } from './define-query.ts';

const Text = z.string();

/** One fact about this file. */
export const selectMeta = defineQuery({
  sql: 'SELECT value FROM meta WHERE key = ?',
  params: z.tuple([Text]),
  row: z.strictObject({ value: Text }),
});

/** Stores a fact, new or changed. */
export const upsertMeta = defineQuery({
  sql: `INSERT INTO meta (key, value) VALUES (?, ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
  params: z.tuple([Text, Text]),
  row: z.strictObject({}),
});

/** Stores a fact that is written once, such as when the file was made. */
export const insertMeta = defineQuery({
  sql: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING',
  params: z.tuple([Text, Text]),
  row: z.strictObject({}),
});

/** The audit row of one applied migration (DB-39). */
export const insertMigration = defineQuery({
  sql: `INSERT INTO schema_migration (version, name, checksum, app_version, applied_at_ms, duration_ms)
        VALUES (?, ?, ?, ?, ?, ?)`,
  params: z.tuple([
    z.number().check(z.int()),
    Text,
    z.instanceof(Uint8Array),
    Text,
    z.number(),
    z.number(),
  ]),
  row: z.strictObject({}),
});

/** The schema as SQLite holds it, in the fingerprint's order. */
export const selectSchema = defineQuery({
  sql: 'SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name',
  params: z.tuple([]),
  row: z.strictObject({ type: Text, name: Text, tbl_name: Text, sql: z.nullable(Text) }),
});
