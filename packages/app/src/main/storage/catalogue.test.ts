import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { seededInts } from '@miltiadis/domain/testing';
import { afterEach, expect, test } from 'vitest';
import type { SqlDriver } from './driver.ts';
import { schemaFingerprint, SCHEMA_FINGERPRINTS } from './fingerprint.ts';
import { MIGRATIONS, runMigrations } from './migrate.ts';
import { openNodeSqliteDriver } from './node-sqlite-driver.ts';
import { backUpCatalogue, closeCatalogue, openCatalogue, type OpenOptions } from './open.ts';
import { temporaryCatalogue } from './temp-folder.ts';

const ID = '00000000-0000-4000-8000-000000000001';
const removals: (() => void)[] = [];
afterEach(() => {
  for (const remove of removals.splice(0)) remove();
});

function setUp(): OpenOptions {
  const { folder, remove } = temporaryCatalogue();
  removals.push(remove);
  return { folder, nowMs: 1_000, appVersion: '0.0.0', freshInstallId: ID, elapsedMs: () => 0 };
}

function opened(options: OpenOptions) {
  const result = openCatalogue(options);
  if (!result.ok) throw new Error(`did not open: ${result.code}`);
  return result;
}

const applicationId = (driver: SqlDriver) => driver.prepare('PRAGMA application_id').get();
const version = (driver: SqlDriver) => driver.prepare('PRAGMA user_version').get();
const OURS = { application_id: 0x4d4c5444 };

const setting = (driver: SqlDriver, key: string): string | undefined =>
  driver.prepare<[string], { value: string }>('SELECT value FROM setting WHERE key = ?').get(key)
    ?.value;

const insertSetting = (driver: SqlDriver, key: string, json: string): void => {
  driver.prepare('INSERT INTO setting (key, value, updated_at_ms) VALUES (?, ?, 1)').run(key, json);
};

/** 8 KiB that no database starts with. */
function randomBytes(seed: number): Uint8Array {
  const next = seededInts(seed);
  return Uint8Array.from({ length: 8192 }, () => next.below(256));
}

// slow: it writes a real database file twice, and waits for the disk.
test(
  'a new catalogue is migrated, checked and marked as ours, and a second open changes nothing',
  { tags: ['format', 'slow'] },
  () => {
    const options = setUp();
    // A folder and an empty file that someone made with wider rights are narrowed.
    const file = join(options.folder, 'catalogue.db');
    mkdirSync(options.folder, { recursive: true });
    writeFileSync(file, '');
    if (process.platform !== 'win32') {
      chmodSync(options.folder, 0o755);
      chmodSync(file, 0o644);
    }
    const digestOf = (name: string): string =>
      createHash('sha256')
        .update(readFileSync(new URL(`./migrations/${name}.sql`, import.meta.url)))
        .digest('hex');
    const names = ['0001_foundation', '0002_terrain', '0003_cache'];
    const digests = Object.fromEntries(names.map((name) => [name, digestOf(name)]));
    const checksums = readFileSync(new URL('./migrations/checksums.json', import.meta.url), 'utf8');
    expect(JSON.parse(checksums)).toEqual(digests);

    const first = opened(options);
    const { driver } = first;
    expect(first).toMatchObject({ state: 'created', version: 3 });
    expect(first.events).toEqual([{ event: 'storage.migrated', from: 0, to: 3 }]);
    expect(applicationId(driver)).toEqual(OURS);
    expect(version(driver)).toEqual({ user_version: 3 });
    expect(driver.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(driver.prepare('PRAGMA quick_check').all()).toEqual([{ quick_check: 'ok' }]);
    expect(schemaFingerprint(driver)).toBe(SCHEMA_FINGERPRINTS[3]);
    const audit = driver.prepare<[], Record<string, unknown>>('SELECT * FROM schema_migration');
    const rows = audit.all();
    expect(rows).toMatchObject(names.map((name, i) => ({ version: i + 1, name })));
    expect(
      rows.map((row) => [row['name'], Buffer.from(row['checksum'] as Uint8Array).toString('hex')]),
    ).toEqual(Object.entries(digests));
    const meta = () =>
      driver.prepare<[], { key: string; value: string }>('SELECT * FROM meta ORDER BY key').all();
    const before = meta();
    expect(before).toContainEqual({ key: 'install_id', value: ID });
    expect(before).toContainEqual({ key: 'clean_shutdown', value: '0' });
    expect(readFileSync(join(options.folder, 'install-id'), 'utf8')).toBe(ID);
    if (process.platform !== 'win32') {
      const mode = (name: string) => statSync(join(options.folder, name)).mode & 0o777;
      expect(statSync(options.folder).mode & 0o777).toBe(0o700);
      for (const name of ['catalogue.db', 'catalogue.db-wal', 'install-id']) {
        expect(mode(name), name).toBe(0o600);
      }
    }
    closeCatalogue(driver);
    expect(readdirSync(options.folder).sort()).toEqual(['catalogue.db', 'install-id']);

    const second = opened({ ...options, nowMs: 2_000, freshInstallId: 'another' });
    expect(second).toMatchObject({ state: 'existing', events: [] });
    expect(second.driver.prepare('SELECT version FROM schema_migration').all()).toHaveLength(3);
    const after = second.driver.prepare('SELECT * FROM meta ORDER BY key').all();
    expect(after).toEqual(before);
    closeCatalogue(second.driver);
  },
);

test(
  'a migration step that throws leaves the version and the schema as they were',
  { tags: ['format'] },
  () => {
    const driver = openNodeSqliteDriver(':memory:');
    const broken = MIGRATIONS.map((step) => ({
      ...step,
      apply: (target: SqlDriver) => {
        step.apply(target);
        throw new Error('the step failed after its statements');
      },
    }));
    const stamp = { appVersion: '0.0.0', nowMs: 1, elapsedMs: () => 0 };
    expect(() => runMigrations(driver, broken, stamp)).toThrow('the step failed');
    expect(version(driver)).toEqual({ user_version: 0 });
    expect(applicationId(driver)).toEqual({ application_id: 0 });
    expect(driver.prepare('SELECT name FROM sqlite_schema').all()).toEqual([]);
    driver.close();
  },
);

test(
  'random bytes and another application’s database are set aside and replaced; a newer file is kept',
  { tags: ['format'] },
  () => {
    const options = setUp();
    const file = join(options.folder, 'catalogue.db');
    const aside = (n: number) => join(options.folder, `catalogue.broken-${String(n)}.db`);
    mkdirSync(options.folder, { recursive: true });

    const noise = randomBytes(1);
    writeFileSync(file, noise);
    const first = opened(options);
    expect(first.events).toContainEqual({ event: 'storage.rebuilt', reason: 'unreadable' });
    expect(Uint8Array.from(readFileSync(aside(1)))).toEqual(noise);
    expect(applicationId(first.driver)).toEqual(OURS);
    closeCatalogue(first.driver);

    // A valid SQLite file that another application made: nothing of it is taken over.
    rmSync(file);
    const foreign = openNodeSqliteDriver(file);
    foreign.prepare('PRAGMA application_id = 42').run();
    foreign.prepare('CREATE TABLE setting (key TEXT, value TEXT, updated_at_ms INTEGER)').run();
    insertSetting(foreign, 'ui.locale', '"el"');
    foreign.close();
    const second = opened(options);
    expect(second.events).toContainEqual({ event: 'storage.rebuilt', reason: 'foreign' });
    expect(setting(second.driver, 'ui.locale')).toBeUndefined();
    const old = openNodeSqliteDriver(aside(2));
    expect(applicationId(old)).toEqual({ application_id: 42 });
    old.close();

    second.driver.prepare('PRAGMA user_version = 4').run();
    closeCatalogue(second.driver);
    const newer = readFileSync(file);
    expect(openCatalogue(options)).toEqual({ ok: false, code: 'storage.newer', events: [] });
    expect(readFileSync(file).equals(newer)).toBe(true);
    expect(existsSync(aside(3))).toBe(false);
  },
);

test(
  'settings written before a rebuild of a readable file are there after it, also when the rebuild was cut short',
  { tags: ['format'] },
  () => {
    const options = setUp();
    const file = join(options.folder, 'catalogue.db');
    const first = opened(options);
    insertSetting(first.driver, 'ui.locale', '"el"');
    insertSetting(first.driver, 'window.bounds', '{"x":1}');
    // A trigger the schema does not have: the fingerprint differs, the rows still read.
    first.driver.prepare('CREATE TRIGGER extra AFTER INSERT ON setting BEGIN SELECT 1; END').run();
    closeCatalogue(first.driver);

    const rebuilt = opened(options);
    expect(rebuilt.events).toEqual([
      { event: 'storage.rebuilt', key: 'window.bounds' },
      { event: 'storage.rebuilt', reason: 'fingerprint' },
    ]);
    expect(setting(rebuilt.driver, 'ui.locale')).toBe('"el"');
    expect(setting(rebuilt.driver, 'window.bounds')).toBeUndefined();
    expect(schemaFingerprint(rebuilt.driver)).toBe(SCHEMA_FINGERPRINTS[3]);
    expect(existsSync(join(options.folder, 'catalogue.broken-1.db'))).toBe(true);
    closeCatalogue(rebuilt.driver);

    // The process stopped after the old file was set aside and before the new one took its name:
    // the log and index of the old file are still there and must not reach the new one.
    renameSync(file, join(options.folder, 'catalogue.next.db'));
    writeFileSync(`${file}-wal`, randomBytes(2));
    writeFileSync(`${file}-shm`, randomBytes(3));
    const resumed = opened(options);
    expect(resumed).toMatchObject({ state: 'existing', events: [] });
    expect(setting(resumed.driver, 'ui.locale')).toBe('"el"');
    closeCatalogue(resumed.driver);
    expect(readdirSync(options.folder).sort()).toEqual([
      'catalogue.broken-1.db',
      'catalogue.broken-1.db-shm',
      'catalogue.broken-1.db-wal',
      'catalogue.db',
      'install-id',
    ]);
  },
);

// slow: it writes three database files, and waits for the disk.
test(
  'a catalogue of the first release is copied, then migrated to the schema of a new one',
  { tags: ['format', 'slow'] },
  () => {
    const options = setUp();
    mkdirSync(options.folder, { recursive: true });
    const fixture = new URL('./fixtures/catalogue.v1.db', import.meta.url);
    copyFileSync(fixture, join(options.folder, 'catalogue.db'));

    const migrated = opened(options);
    expect(migrated).toMatchObject({ state: 'migrated', version: 3 });
    expect(migrated.events).toEqual([{ event: 'storage.migrated', from: 1, to: 3 }]);
    expect(schemaFingerprint(migrated.driver)).toBe(SCHEMA_FINGERPRINTS[3]);
    expect(setting(migrated.driver, 'ui.locale')).toBe('"el"');
    closeCatalogue(migrated.driver);

    const before = openNodeSqliteDriver(join(options.folder, 'catalogue.before-v3.db'));
    expect(version(before)).toEqual({ user_version: 1 });
    expect(setting(before, 'ui.locale')).toBe('"el"');
    before.close();
  },
);

/** The rows that only the database has, as one list. */
function localRows(driver: SqlDriver): string[] {
  const rows = [
    driver.prepare('SELECT abs_path AS it FROM library_root ORDER BY root_id').all(),
    driver.prepare('SELECT locator AS it FROM recent_file ORDER BY locator').all(),
    driver.prepare('SELECT uid AS it FROM pin ORDER BY uid').all(),
    driver.prepare("SELECT value AS it FROM setting WHERE key = 'ui.locale'").all(),
  ];
  return rows.flat().map((row) => (row as { it: string }).it);
}

// slow: it writes a real database file four times, and waits for the disk.
test(
  'library folders, recent packs and pins outlive a damaged catalogue and a lost one',
  { tags: ['format', 'slow'] },
  () => {
    const options = setUp();
    const file = join(options.folder, 'catalogue.db');
    const first = opened(options);
    const addRoot = (driver: SqlDriver, path: string): void => {
      driver
        .prepare(
          `INSERT INTO library_root (kind, abs_path, label, added_at_ms)
           VALUES ('library', ?, 'maps', 1)`,
        )
        .run(path);
    };
    addRoot(first.driver, '/maps/one');
    first.driver
      .prepare(
        `INSERT INTO recent_file (kind, locator, uid, title, opened_at_ms)
         VALUES ('terrain_pack', '/maps/one/a.tpack', 'a', 'a', 1)`,
      )
      .run();
    first.driver.prepare("INSERT INTO pin VALUES ('terrain_pack', 'a', 1)").run();
    insertSetting(first.driver, 'ui.locale', '"el"');
    backUpCatalogue(first.driver, options.folder);
    // Added after the last backup: only the file itself has it.
    addRoot(first.driver, '/maps/two');
    first.driver.prepare('CREATE TRIGGER extra AFTER INSERT ON setting BEGIN SELECT 1; END').run();
    closeCatalogue(first.driver);
    const backedUp = ['/maps/one', '/maps/one/a.tpack', 'a', '"el"'];
    const all = ['/maps/one', '/maps/two', '/maps/one/a.tpack', 'a', '"el"'];

    /** Opens, reads and closes; returns the reasons of the rebuild and the rows. */
    const reopen = () => {
      const next = opened(options);
      const found = {
        reasons: next.events.flatMap((e) => ('reason' in e ? [e.reason] : [])),
        rows: localRows(next.driver),
      };
      closeCatalogue(next.driver);
      return found;
    };
    // A file that still reads gives its own rows.
    expect(reopen()).toEqual({ reasons: ['fingerprint'], rows: all });
    // One that does not: the backup gives what it had.
    writeFileSync(file, randomBytes(4));
    expect(reopen()).toEqual({ reasons: ['unreadable'], rows: backedUp });
    // No file, or an empty one, beside a backup was lost.
    rmSync(file);
    expect(reopen()).toEqual({ reasons: ['missing'], rows: backedUp });
    writeFileSync(file, '');
    expect(reopen()).toEqual({ reasons: ['missing'], rows: backedUp });
  },
);
