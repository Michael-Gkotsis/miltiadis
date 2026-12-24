/**
 * The opening sequence of the catalogue database, its backups, its recovery and its clean close
 * (M0 plan 3.7, 4.7; DB-17, DB-21, DB-22, DB-43, DB-53, DB-55).
 *
 * @remarks
 * Owns: the folder and files, the order of opening (identify, pragmas, back up, migrate, check),
 * `install-id`, the two backups and what happens to a file that cannot be used.
 * Does not own: the steps (`migrate.ts`), the fingerprint (`fingerprint.ts`) or where the folder is
 * and what time it is, which main passes in.
 * Runs in: the database thread. Synchronous; it reads no clock.
 *
 * Recovery is rebuild, not repair. A file that is not ours, cannot be read, fails a check or has a
 * schema the migrations did not make is replaced: the new file is built as `catalogue.next.db` with
 * the rows that exist only in the database (settings, library folders, recent files and pins), then
 * the old one is renamed to `catalogue.broken-<n>.db` and the new one takes its name. Everything
 * else is an index that the next scan writes again.
 *
 * Two backups lie beside the database, each a whole copy. `catalogue.before-v<n>.db` is made before
 * an existing file is migrated to version `n`. `catalogue.backup.db` is made after a change of the
 * library folders or the recent files and at quit. A rebuild takes from it what the damaged file no
 * longer gives, and a start that finds no database, or an empty one, takes it all from there.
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
  copyFileSync,
  existsSync,
  fsyncSync,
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
import type * as z from 'zod/mini';
import type { SqlDriver } from './driver.ts';
import { schemaFingerprint, SCHEMA_FINGERPRINTS } from './fingerprint.ts';
import { MIGRATIONS, runMigrations, userVersion } from './migrate.ts';
import { openNodeSqliteDriver } from './node-sqlite-driver.ts';
import { insertMeta, selectMeta, upsertMeta } from './queries/catalogue.ts';
import { bindQuery } from './queries/define-query.ts';
import {
  insertPinRow,
  insertRecentRow,
  insertRootRow,
  selectPinRows,
  selectRecentRows,
  selectRootRows,
} from './queries/local.ts';
import { selectSetting, upsertSetting } from './queries/settings.ts';
import { parseStoredSetting } from './repos/settings-repo.ts';

/** `PRAGMA application_id` of our file: "MLTD". Fixed for ever. */
const APPLICATION_ID = 0x4d4c5444;
const DATABASE = 'catalogue.db';
const NEXT = 'catalogue.next.db';
const BACKUP = 'catalogue.backup.db';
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
  'foreign' | 'unreadable' | 'check-failed' | 'fingerprint' | 'migration' | 'copied' | 'missing';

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

/**
 * Copies the open database to `target`, replacing it in one step. With the log moved into the file
 * and this connection the only writer, the file alone is the whole database. (`VACUUM INTO` would
 * need an attached database, which DB-52 refuses.)
 */
function copyDatabase(driver: SqlDriver, file: string, target: string): void {
  const moved = driver.prepare<[], { busy: number }>('PRAGMA wal_checkpoint(TRUNCATE)').get();
  if (moved?.busy !== 0) throw new Error('storage.backup');
  const temp = `${target}.tmp`;
  removeDatabase(temp);
  copyFileSync(file, temp);
  chmodSync(temp, 0o600);
  const handle = openSync(temp, 'r+');
  try {
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
  // A log of the copy that was there before must not be read into the new one.
  for (const suffix of SIDE_FILES) rmSync(`${target}${suffix}`, { force: true });
  renameSync(temp, target);
}

/** Replaces `catalogue.backup.db` with a copy of the open catalogue of `folder`. */
export function backUpCatalogue(driver: SqlDriver, folder: string): void {
  copyDatabase(driver, join(folder, DATABASE), join(folder, BACKUP));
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
    const held = userVersion(driver);
    const latest = MIGRATIONS.at(-1)?.version ?? 0;
    // DB-22: a copy of an existing file before its schema changes.
    if (held > 0 && held < latest) {
      copyDatabase(driver, path, join(options.folder, `catalogue.before-v${String(latest)}.db`));
    }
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

type RootRow = z.infer<typeof selectRootRows.row>;
type RecentRow = z.infer<typeof selectRecentRows.row>;
type PinRow = z.infer<typeof selectPinRows.row>;

/** What one file still gives of the rows that exist only in the database (DB-04, class L). */
interface LocalRows {
  /** A key is here when the file answered for it: its row, or `null` when it has none. */
  readonly settings: Map<SettingKey, SavedSetting | null>;
  /** The keys whose stored value no longer parses. */
  readonly invalid: SettingKey[];
  /** Absent when the table could not be read. */
  roots?: RootRow[];
  recent?: RecentRow[];
  pins?: PinRow[];
}

/** The rows of a table that still parse, or `undefined` when the table cannot be read. */
function readTable<R extends z.ZodMiniObject>(
  read: () => readonly unknown[],
  schema: R,
): z.infer<R>[] | undefined {
  try {
    return read().flatMap((row) => {
      const parsed = schema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return undefined;
  }
}

/** Reads what it can of an old or backed-up file of ours. */
function readLocal(path: string): LocalRows {
  const found: LocalRows = { settings: new Map(), invalid: [] };
  if (!existsSync(path)) return found;
  let driver: SqlDriver | undefined;
  try {
    driver = openNodeSqliteDriver(path);
    if (applicationId(driver) !== APPLICATION_ID) return found;
    const select = bindQuery(selectSetting, driver.prepare(selectSetting.sql), true);
    // SAFETY: the registry's keys are the setting keys.
    for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
      try {
        const row = select.get(key);
        if (row === undefined) {
          found.settings.set(key, null);
        } else if (parseStoredSetting(key, row.value) === undefined) {
          found.invalid.push(key);
        } else {
          found.settings.set(key, { key, value: row.value, updatedAtMs: row.updated_at_ms });
        }
      } catch {
        // one damaged page must not lose the other keys
      }
    }
    const source = driver;
    const roots = readTable(() => source.prepare(selectRootRows.sql).all(), selectRootRows.row);
    const recent = readTable(
      () => source.prepare(selectRecentRows.sql).all(),
      selectRecentRows.row,
    );
    const pins = readTable(() => source.prepare(selectPinRows.sql).all(), selectPinRows.row);
    if (roots !== undefined) found.roots = roots;
    if (recent !== undefined) found.recent = recent;
    if (pins !== undefined) found.pins = pins;
  } catch {
    // nothing can be read
  } finally {
    driver?.close();
  }
  return found;
}

/** Writes the rows into a new catalogue, each part from the first of `sources` that gives it. */
function restoreLocal(driver: SqlDriver, sources: readonly LocalRows[]): void {
  const setting = bindQuery(upsertSetting, driver.prepare(upsertSetting.sql), false);
  const root = bindQuery(insertRootRow, driver.prepare(insertRootRow.sql), false);
  const recent = bindQuery(insertRecentRow, driver.prepare(insertRecentRow.sql), false);
  const pin = bindQuery(insertPinRow, driver.prepare(insertPinRow.sql), false);
  driver.transaction(() => {
    // SAFETY: the registry's keys are the setting keys.
    for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
      const row = sources.find((source) => source.settings.has(key))?.settings.get(key);
      if (row != null) setting.run(row.key, row.value, row.updatedAtMs);
    }
    for (const r of sources.find((source) => source.roots !== undefined)?.roots ?? []) {
      root.run(r.root_id, r.kind, r.abs_path, r.label, r.added_at_ms, r.last_scan_ms, r.status);
    }
    for (const r of sources.find((source) => source.recent !== undefined)?.recent ?? []) {
      recent.run(r.kind, r.locator, r.uid, r.title, r.opened_at_ms, r.open_count);
    }
    for (const r of sources.find((source) => source.pins !== undefined)?.pins ?? []) {
      pin.run(r.kind, r.uid, r.pinned_at_ms);
    }
  });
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

/**
 * Replaces `catalogue.db` with a new one that holds what could be saved of it, and from the backup
 * what it no longer gives.
 */
function rebuild(folder: string, options: OpenOptions): StorageEvent[] {
  const file = join(folder, DATABASE);
  const next = join(folder, NEXT);
  const old = readLocal(file);
  const sources = [old, readLocal(join(folder, BACKUP))];
  const events: StorageEvent[] = old.invalid.map((key) => ({ event: 'storage.rebuilt', key }));
  removeDatabase(next);
  const fresh = openFile(next, options);
  if (fresh === 'newer') throw new Error('storage.rebuild');
  try {
    restoreLocal(fresh.driver, sources);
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
    // A database that had to be made anew while a backup lies beside it was lost, not never there.
    const backup = join(options.folder, BACKUP);
    if (from === 0 && existsSync(backup)) {
      restoreLocal(driver, [readLocal(backup)]);
      events.push({ event: 'storage.rebuilt', reason: 'missing' });
    }
    if (from !== to) events.push({ event: 'storage.migrated', from, to });
    if (copied) events.push({ event: 'storage.rebuilt', reason: 'copied' });
    const state = from === to ? 'existing' : from === 0 ? 'created' : 'migrated';
    return { ok: true, driver, state, version: to, events };
  } catch {
    return { ok: false, code: 'storage.unavailable', events };
  }
}
