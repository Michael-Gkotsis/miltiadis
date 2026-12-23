/**
 * The opening sequence of the catalogue database, its recovery and its clean close (M0 plan 3.7,
 * 4.7; DB-17, DB-21, DB-43, DB-53, DB-55).
 *
 * @remarks
 * Owns: the folder and files, the order of opening (identify, pragmas, migrate, check), `install-id`,
 * and what happens to a file that cannot be used.
 * Does not own: the steps (`migrate.ts`), the fingerprint (`fingerprint.ts`) or where the folder is
 * and what time it is, which main passes in.
 * Runs in: the database thread. Synchronous; it reads no clock.
 *
 * Recovery is rebuild, not repair. A file that is not ours, cannot be read, fails a check or has a
 * schema the migrations did not make is replaced: the new file is built as `catalogue.next.db` with
 * the settings that still parse, then the old one is renamed to `catalogue.broken-<n>.db` and the new
 * one takes its name.
 *
 * INVARIANT: `catalogue.next.db` exists without `catalogue.db` only when it is complete and closed,
 * so a start that finds it so gives it the name. No side file of an old database may lie beside a
 * new one: SQLite would read the old log into it.
 *
 * A failure of the system rather than of the file (busy, a full disk, no permission) leaves every
 * file as it is. So does a file from a newer app (DB-43).
 */
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { SettingSchemas, type SettingKey } from '@miltiadis/domain';
import type { SqlDriver } from './driver.ts';
import { schemaFingerprint, SCHEMA_FINGERPRINTS } from './fingerprint.ts';
import { MIGRATIONS, runMigrations, userVersion } from './migrate.ts';
import { openNodeSqliteDriver } from './node-sqlite-driver.ts';
import { insertMeta, selectMeta, upsertMeta } from './queries/catalogue.ts';
import { bindQuery } from './queries/define-query.ts';
import { selectSetting, upsertSetting } from './queries/settings.ts';
import { parseStoredSetting } from './repos/settings-repo.ts';

/** `PRAGMA application_id` of our file: "MLTD". Fixed for ever. */
const APPLICATION_ID = 0x4d4c5444;
const DATABASE = 'catalogue.db';
const NEXT = 'catalogue.next.db';
const SIDE_FILES = ['-wal', '-shm', '-journal'] as const;
const BROKEN = /^catalogue\.broken-(\d+)\.db$/;
const INSTALL_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** SQLite result codes that say the system failed, not the file: PERM to CANTOPEN. */
const SYSTEM_FAILURES: ReadonlySet<number> = new Set([3, 5, 6, 7, 8, 10, 13, 14]);

/** What main passes in. */
export interface OpenOptions {
  /** `<userData>/catalogue`. */
  readonly folder: string;
  /** Wall clock, Unix epoch milliseconds. */
  readonly nowMs: number;
  readonly appVersion: string;
  /** A random UUID, used only when the folder has no `install-id` yet. */
  readonly freshInstallId: string;
  /** A clock that only counts up, in milliseconds. */
  readonly elapsedMs: () => number;
}

/** Why a file was rebuilt, or given this machine's id. */
export type RebuildReason =
  'foreign' | 'unreadable' | 'check-failed' | 'fingerprint' | 'migration' | 'copied';

/** Something the diagnostics log records about opening. A key or a reason, never a path or value. */
export type StorageEvent =
  | { readonly event: 'storage.migrated'; readonly from: number; readonly to: number }
  | { readonly event: 'storage.rebuilt'; readonly reason: RebuildReason }
  | { readonly event: 'storage.rebuilt'; readonly key: SettingKey };

/** An open catalogue, or why there is none for this session. */
export type OpenResult =
  | {
      readonly ok: true;
      readonly driver: SqlDriver;
      readonly state: 'created' | 'migrated' | 'existing';
      readonly version: number;
      readonly events: readonly StorageEvent[];
    }
  | {
      readonly ok: false;
      /** `storage.newer`: made by a newer app and left as it is. */
      readonly code: 'storage.newer' | 'storage.unavailable';
      readonly events: readonly StorageEvent[];
    };

/** A file that must be replaced. */
class BrokenCatalogue extends Error {
  readonly reason: RebuildReason;

  constructor(reason: RebuildReason) {
    super(`storage.${reason}`);
    this.reason = reason;
  }
}

/** The SQLite result code of an error, or `undefined` for any other error. */
function sqliteCode(error: unknown): number | undefined {
  const code = (error as { readonly errcode?: unknown } | null)?.errcode;
  return typeof code === 'number' ? code & 0xff : undefined;
}

/** Why `error` means the file must be replaced; `undefined` when it does not. */
function fileFault(error: unknown): RebuildReason | undefined {
  if (error instanceof BrokenCatalogue) return error.reason;
  const code = sqliteCode(error);
  return code === undefined || SYSTEM_FAILURES.has(code) ? undefined : 'unreadable';
}

/** `PRAGMA application_id`: which application made the file. */
function applicationId(driver: SqlDriver): number {
  const row = driver.prepare<[], { application_id: number }>('PRAGMA application_id').get();
  return row?.application_id ?? 0;
}

/** DB-10: the SQLite in use must be recent enough and built with full-text search. */
function assertEngine(driver: SqlDriver): void {
  const version =
    driver.prepare<[], { v: string }>('SELECT sqlite_version() AS v').get()?.v ?? '0.0';
  const [major = 0, minor = 0] = version.split('.').map(Number);
  const options = driver
    .prepare<[], { compile_options: string }>('PRAGMA compile_options')
    .all()
    .map((row) => row.compile_options);
  if (major < 3 || (major === 3 && minor < 45) || !options.includes('ENABLE_FTS5')) {
    throw new Error('storage.engine');
  }
}

/** Refuses a file another application made: ours by its id, or entirely new. */
function assertOurs(driver: SqlDriver): void {
  const id = applicationId(driver);
  if (id === APPLICATION_ID) return;
  const empty = driver.prepare('SELECT 1 AS found FROM sqlite_schema LIMIT 1').get() === undefined;
  if (id !== 0 || userVersion(driver) !== 0 || !empty) throw new BrokenCatalogue('foreign');
}

/** The pragmas of DB-17 that `node:sqlite`'s constructor has no option for. */
function setPragmas(driver: SqlDriver): void {
  driver.exec('PRAGMA journal_mode = WAL');
  driver.exec('PRAGMA synchronous = NORMAL');
  driver.exec('PRAGMA trusted_schema = OFF');
  driver.exec('PRAGMA secure_delete = ON');
  driver.exec('PRAGMA temp_store = MEMORY');
  driver.exec('PRAGMA cache_size = -32000');
  driver.exec('PRAGMA mmap_size = 0');
  driver.exec('PRAGMA journal_size_limit = 33554432');
}

function migrate(driver: SqlDriver, options: OpenOptions): { from: number; to: number } {
  try {
    return runMigrations(driver, MIGRATIONS, options);
  } catch (error) {
    const code = sqliteCode(error);
    if (code !== undefined && SYSTEM_FAILURES.has(code)) throw error;
    throw new BrokenCatalogue('migration');
  }
}

/** Plan 4.7 step 5. */
function assertSound(driver: SqlDriver, version: number): void {
  const violations = driver.prepare('PRAGMA foreign_key_check').all();
  const quick = driver.prepare<[], { quick_check: string }>('PRAGMA quick_check').get();
  if (violations.length > 0 || quick?.quick_check !== 'ok') {
    throw new BrokenCatalogue('check-failed');
  }
  if (schemaFingerprint(driver) !== SCHEMA_FINGERPRINTS[version]) {
    throw new BrokenCatalogue('fingerprint');
  }
}

/** The id kept beside the database, or `undefined` when there is none that reads. */
function readInstallId(folder: string): string | undefined {
  const file = join(folder, 'install-id');
  if (!existsSync(file)) return undefined;
  const id = readFileSync(file, 'utf8').trim();
  return INSTALL_ID.test(id) ? id : undefined;
}

/**
 * Records that the file is open. The id beside the file is this machine's; a file that holds another
 * was copied here and takes it (DB-55). Returns whether it was.
 */
function stampMeta(driver: SqlDriver, version: number, options: OpenOptions): boolean {
  const select = bindQuery(selectMeta, driver.prepare(selectMeta.sql), false);
  const once = bindQuery(insertMeta, driver.prepare(insertMeta.sql), false);
  const set = bindQuery(upsertMeta, driver.prepare(upsertMeta.sql), false);
  const stored = select.get('install_id')?.value;
  const beside = readInstallId(options.folder);
  const id = beside ?? stored ?? options.freshInstallId;
  if (beside === undefined) {
    writeFileSync(join(options.folder, 'install-id'), id, { mode: 0o600 });
  }
  driver.transaction(() => {
    set.run('install_id', id);
    once.run('created_at_ms', String(options.nowMs));
    once.run('created_by_app', options.appVersion);
    set.run('clean_shutdown', '0');
    set.run('schema_fingerprint', SCHEMA_FINGERPRINTS[version] ?? '');
  });
  return stored !== undefined && stored !== id;
}

interface OpenedFile {
  readonly driver: SqlDriver;
  readonly from: number;
  readonly to: number;
  readonly copied: boolean;
}

/** Opens one database file; `newer` leaves it closed and unchanged. */
function openFile(path: string, options: OpenOptions): OpenedFile | 'newer' {
  // Owner only (DB-53); SQLite gives the log and index files the mode of the database.
  closeSync(openSync(path, 'a', 0o600));
  chmodSync(path, 0o600);
  const driver = openNodeSqliteDriver(path);
  try {
    assertEngine(driver);
    assertOurs(driver);
    if (userVersion(driver) > (MIGRATIONS.at(-1)?.version ?? 0)) {
      driver.close();
      return 'newer';
    }
    setPragmas(driver);
    const { from, to } = migrate(driver, options);
    assertSound(driver, to);
    const copied = stampMeta(driver, to, options);
    driver.exec('PRAGMA optimize = 0x10002');
    return { driver, from, to, copied };
  } catch (error) {
    driver.close();
    throw error;
  }
}

/** Marks a clean shutdown, moves the log into the database and closes it (DB-17). */
export function closeCatalogue(driver: SqlDriver): void {
  try {
    bindQuery(upsertMeta, driver.prepare(upsertMeta.sql), false).run('clean_shutdown', '1');
    driver.exec('PRAGMA optimize');
    driver.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } finally {
    driver.close();
  }
}

interface SavedSetting {
  readonly key: SettingKey;
  readonly value: string;
  readonly updatedAtMs: number;
}

/** The class L rows of an old file of ours that still parse; at M0 the settings (DB-21). */
function salvage(path: string): { rows: SavedSetting[]; events: StorageEvent[] } {
  const rows: SavedSetting[] = [];
  const events: StorageEvent[] = [];
  let driver: SqlDriver | undefined;
  try {
    driver = openNodeSqliteDriver(path);
    if (applicationId(driver) !== APPLICATION_ID) return { rows, events };
    const select = bindQuery(selectSetting, driver.prepare(selectSetting.sql), true);
    // SAFETY: the registry's keys are the setting keys.
    for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
      try {
        const row = select.get(key);
        if (row === undefined) continue;
        if (parseStoredSetting(key, row.value) === undefined) {
          events.push({ event: 'storage.rebuilt', key });
        } else {
          rows.push({ key, value: row.value, updatedAtMs: row.updated_at_ms });
        }
      } catch {
        // one damaged page must not lose the other keys
      }
    }
  } catch {
    // nothing can be read: the new file starts with the defaults
  } finally {
    driver?.close();
  }
  return { rows, events };
}

/** The highest `n` of the `catalogue.broken-<n>.db` files, or 0. */
function lastBroken(folder: string): number {
  return Math.max(0, ...readdirSync(folder).map((name) => Number(BROKEN.exec(name)?.[1] ?? 0)));
}

/** Gives the side files of the database that was called `catalogue.db` to `catalogue.broken-<n>.db`. */
function setAsideSideFiles(folder: string, n: number): void {
  for (const suffix of SIDE_FILES) {
    const from = join(folder, `${DATABASE}${suffix}`);
    if (existsSync(from)) {
      renameSync(from, join(folder, `catalogue.broken-${String(n)}.db${suffix}`));
    }
  }
}

function removeDatabase(path: string): void {
  for (const suffix of ['', ...SIDE_FILES]) rmSync(`${path}${suffix}`, { force: true });
}

/** Finishes or clears a rebuild that a stopped process left behind. */
function finishInterrupted(folder: string): void {
  const next = join(folder, NEXT);
  if (existsSync(join(folder, DATABASE))) {
    removeDatabase(next);
    return;
  }
  setAsideSideFiles(folder, Math.max(1, lastBroken(folder)));
  if (existsSync(next)) renameSync(next, join(folder, DATABASE));
}

/** Replaces `catalogue.db` with a new one that holds what could be saved. */
function rebuild(folder: string, options: OpenOptions): StorageEvent[] {
  const file = join(folder, DATABASE);
  const next = join(folder, NEXT);
  const { rows, events } = salvage(file);
  removeDatabase(next);
  const fresh = openFile(next, options);
  if (fresh === 'newer') throw new Error('storage.rebuild');
  try {
    const upsert = bindQuery(upsertSetting, fresh.driver.prepare(upsertSetting.sql), false);
    fresh.driver.transaction(() => {
      for (const row of rows) upsert.run(row.key, row.value, row.updatedAtMs);
    });
  } finally {
    closeCatalogue(fresh.driver);
  }
  // Both are closed here: Windows renames no open file.
  const n = lastBroken(folder) + 1;
  renameSync(file, join(folder, `catalogue.broken-${String(n)}.db`));
  setAsideSideFiles(folder, n);
  renameSync(next, file);
  return events;
}

/** Opens the catalogue in `options.folder`, making or rebuilding it as needed. It does not throw. */
export function openCatalogue(options: OpenOptions): OpenResult {
  const events: StorageEvent[] = [];
  try {
    mkdirSync(options.folder, { recursive: true, mode: 0o700 });
    chmodSync(options.folder, 0o700);
    finishInterrupted(options.folder);
    const file = join(options.folder, DATABASE);
    let opened: OpenedFile | 'newer';
    try {
      opened = openFile(file, options);
    } catch (error) {
      const reason = fileFault(error);
      if (reason === undefined) throw error;
      events.push(...rebuild(options.folder, options), { event: 'storage.rebuilt', reason });
      opened = openFile(file, options);
    }
    if (opened === 'newer') return { ok: false, code: 'storage.newer', events };
    const { driver, from, to, copied } = opened;
    if (from !== to) events.push({ event: 'storage.migrated', from, to });
    if (copied) events.push({ event: 'storage.rebuilt', reason: 'copied' });
    const state = from === to ? 'existing' : from === 0 ? 'created' : 'migrated';
    return { ok: true, driver, state, version: to, events };
  } catch {
    return { ok: false, code: 'storage.unavailable', events };
  }
}
