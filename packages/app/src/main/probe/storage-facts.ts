/**
 * What `node:sqlite` offers on this machine: the storage part of a hardware profile (M0 plan 3.1;
 * the first two and the third point of spike S-12).
 *
 * @remarks
 * Owns: the version, the two compile options and whether write-ahead logging can be switched on for a
 * file of the user-data folder.
 * Does not own: the catalogue, which only the database thread opens (`../storage/`), or removing the
 * file made here (`hardware-probe.ts` removes its folder).
 * Runs in: Electron main.
 *
 * The file is a database of its own that holds nothing.
 */
import { join } from 'node:path';
import type { HardwareProfile } from '@miltiadis/domain';
import { openNodeSqliteDriver } from '../storage/node-sqlite-driver.ts';

/** Opens a new database in `dir` and reports what its SQLite can do. */
export function readStorageFacts(dir: string): HardwareProfile['storage'] {
  const driver = openNodeSqliteDriver(join(dir, 'wal-check.db'));
  try {
    // The pragma answers with the mode that the database is in afterwards.
    const journal = driver.prepare<[], { journal_mode: string }>('PRAGMA journal_mode = WAL').get();
    const version = driver.prepare<[], { v: string }>('SELECT sqlite_version() AS v').get();
    const options = driver
      .prepare<[], { compile_options: string }>('PRAGMA compile_options')
      .all()
      .map((row) => row.compile_options);
    return {
      sqliteVersion: version?.v ?? 'unknown',
      fts5: options.includes('ENABLE_FTS5'),
      rtree: options.includes('ENABLE_RTREE'),
      walOk: journal?.journal_mode === 'wal',
    };
  } finally {
    driver.close();
  }
}
