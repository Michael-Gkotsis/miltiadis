/**
 * The schema fingerprint: what the tables, indexes and triggers of the file are (M0 plan 4.7; DB-52).
 *
 * @remarks
 * Owns: the fingerprint and the value it must have at each version.
 * Does not own: what happens when they differ (`open.ts` treats the file as broken).
 * Runs in: the database thread.
 *
 * SHA-256 of `type, name, tbl_name, sql` from `sqlite_schema`, ordered by `type, name`, fields joined
 * by 0x1F and rows by 0x1E. Names that start with `sqlite_` or `search_fts_` are left out: the latter
 * are the shadow tables of FTS5, whose text belongs to the SQLite build.
 *
 * SECURITY: a file with a trigger, view or table that the migrations did not make is not used.
 *
 * DETERMINISM: the same value in Electron's SQLite and in Node's; the test compares the file made
 * under Node with the constant, and every opening under Electron does the same.
 */
import { createHash } from 'node:crypto';
import type { SqlDriver } from './driver.ts';
import { selectSchema } from './queries/catalogue.ts';
import { bindQuery } from './queries/define-query.ts';

/** The fingerprint a sound file has at each `user_version`. A migration adds its line. */
export const SCHEMA_FINGERPRINTS: Readonly<Record<number, string>> = {
  1: 'd4ed176c955742b03746b333722605a0caa6ad40a924104c72b61c6e417e4fcc',
  2: 'c1a0de84202f44b15148110c6890f41d83051892b2377ab634ebab12bc9c8ed1',
  3: '49c709ebb921f57b8bbcadeef9919768644c1c4693b7ff880ea3802a5f29758f',
};

/** The fingerprint of the schema in the open database, as lower-case hex. */
export function schemaFingerprint(driver: SqlDriver): string {
  const rows = bindQuery(selectSchema, driver.prepare(selectSchema.sql), false)
    .all()
    .filter(({ name }) => !name.startsWith('sqlite_') && !name.startsWith('search_fts_'))
    .map(({ type, name, tbl_name, sql }) => [type, name, tbl_name, sql ?? ''].join('\x1f'));
  return createHash('sha256').update(rows.join('\x1e')).digest('hex');
}
