/**
 * The statements of the `setting` table (M0 plan 3.6, 3.7).
 *
 * @remarks
 * Owns: reading one setting and storing one setting.
 * Does not own: parsing a value against its key's schema (`../repos/settings-repo.ts`).
 * Runs in: the database thread.
 */
import * as z from 'zod/mini';
import { defineQuery } from './define-query.ts';

/** One setting by key. */
export const selectSetting = defineQuery({
  sql: 'SELECT value, updated_at_ms FROM setting WHERE key = ?',
  params: z.tuple([z.string()]),
  row: z.strictObject({ value: z.string(), updated_at_ms: z.number().check(z.int()) }),
});

/** Stores a setting, new or changed. */
export const upsertSetting = defineQuery({
  sql: `INSERT INTO setting (key, value, updated_at_ms) VALUES (?, ?, ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms`,
  params: z.tuple([z.string(), z.string(), z.number().check(z.int())]),
  row: z.strictObject({}),
});
