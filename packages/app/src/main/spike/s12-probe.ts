/**
 * Spike S-12: the six points of DB-13 in whichever host runs it (M0 plan 10.4).
 *
 * @remarks
 * Owns: the six checks and what they record, through the product's own driver, opening sequence and
 * migration.
 * Does not own: the hosts and the process that is killed (`s12-entry.ts`, `s12-run.ts`).
 * Runs in: Electron main, a worker thread of it, the utility process and a worker thread inside
 * that, in a build made with `--mode spike` only.
 */
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { SqlDriver } from '../storage/driver.ts';
import { schemaFingerprint, SCHEMA_FINGERPRINTS } from '../storage/fingerprint.ts';
import { openNodeSqliteDriver } from '../storage/node-sqlite-driver.ts';
import { closeCatalogue, openCatalogue } from '../storage/open.ts';

/** What a host is given. */
export interface ProbeInput {
  /** This host's own folder, in the user-data folder. */
  readonly base: string;
  /** This host's copy of the catalogue whose writer was killed. */
  readonly killed: string;
  /** Counts the settings of `file` over a second connection in another thread. */
  readonly countElsewhere: (file: string) => Promise<number>;
}

/** What a host records; `ok` holds only when all six points do. */
export type ProbeRecord = Readonly<Record<string, number | boolean | string>>;

/** Opens the catalogue of `folder` as the application does. */
export function openSpikeCatalogue(folder: string) {
  const result = openCatalogue({
    folder,
    nowMs: Date.now(),
    appVersion: 'spike',
    freshInstallId: randomUUID(),
    elapsedMs: () => performance.now(),
  });
  if (!result.ok) throw new Error(result.code);
  return result;
}

/** Stores one setting row, inside whatever transaction is open. */
export function insertRow(driver: SqlDriver, key: string, json: string): void {
  driver.prepare('INSERT INTO setting (key, value, updated_at_ms) VALUES (?, ?, 0)').run(key, json);
}

/** The number of setting rows the connection sees. */
export function countRows(driver: SqlDriver): number {
  return (
    driver.prepare<[], { n: number }>('SELECT count(*) AS n FROM setting').get()?.n ?? Number.NaN
  );
}

function isSound(driver: SqlDriver): boolean {
  const integrity = driver.prepare('PRAGMA integrity_check').all();
  return (
    JSON.stringify(integrity) === JSON.stringify([{ integrity_check: 'ok' }]) &&
    driver.prepare('PRAGMA foreign_key_check').all().length === 0
  );
}

/** Runs the six points. */
export async function runProbe(input: ProbeInput): Promise<ProbeRecord> {
  // 1: the module loads.
  const memory = openNodeSqliteDriver(':memory:');
  // 2: version and compile options.
  const sqlite =
    memory.prepare<[], { v: string }>('SELECT sqlite_version() AS v').get()?.v ?? 'unknown';
  const options = memory
    .prepare<[], { compile_options: string }>('PRAGMA compile_options')
    .all()
    .map((row) => row.compile_options);
  memory.close();
  const [major = 0, minor = 0] = sqlite.split('.').map(Number);
  const fts5 = options.includes('ENABLE_FTS5');
  const rtree = options.includes('ENABLE_RTREE');

  // 3: WAL mode; a second connection in another thread reads while the first writes; one file left.
  const folder = join(input.base, 'wal');
  const file = join(folder, 'catalogue.db');
  const writer = openSpikeCatalogue(folder).driver;
  const journal = writer.prepare<[], { journal_mode: string }>('PRAGMA journal_mode').get();
  writer.prepare('BEGIN IMMEDIATE').run();
  insertRow(writer, 'spike.wal', '1');
  const during = await input.countElsewhere(file);
  writer.prepare('COMMIT').run();
  const after = await input.countElsewhere(file);
  closeCatalogue(writer);
  const left = readdirSync(folder).sort().join(' ');

  // 4: the migration applied; integrity and foreign keys clean; the fingerprint is the constant.
  const migrated = openSpikeCatalogue(folder);
  const sound = isSound(migrated.driver);
  const fingerprint = schemaFingerprint(migrated.driver) === SCHEMA_FINGERPRINTS[migrated.version];
  closeCatalogue(migrated.driver);

  // 5: a path with Greek characters and spaces.
  const greek = openSpikeCatalogue(join(input.base, 'Σχέδια και χάρτες', 'κατάλογος'));
  const greekOk = greek.state === 'created' && isSound(greek.driver);
  closeCatalogue(greek.driver);

  // 6: the writer of this catalogue was killed inside a transaction.
  const killed = openSpikeCatalogue(input.killed);
  const quick = killed.driver.prepare<[], { quick_check: string }>('PRAGMA quick_check').get();
  const killedOk =
    killed.events.length === 0 && quick?.quick_check === 'ok' && countRows(killed.driver) === 1;
  closeCatalogue(killed.driver);

  const walOk =
    journal?.journal_mode === 'wal' &&
    during === 0 &&
    after === 1 &&
    left === 'catalogue.db install-id';
  return {
    ok:
      (major > 3 || (major === 3 && minor >= 45)) &&
      fts5 &&
      rtree &&
      walOk &&
      sound &&
      fingerprint &&
      greekOk &&
      killedOk,
    load: true,
    sqlite,
    fts5,
    rtree,
    journalMode: journal?.journal_mode ?? 'unknown',
    rowsSeenDuringWrite: during,
    rowsSeenAfterCommit: after,
    filesAfterClose: left,
    migratedAndSound: sound,
    fingerprintMatches: fingerprint,
    greekPath: greekOk,
    opensAfterKill: killedOk,
  };
}
