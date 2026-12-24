/**
 * The migration runner: forward-only, one transaction each (M0 plan 3.7, 4.7; DB-39).
 *
 * @remarks
 * Owns: `MIGRATIONS`, the steps in order, and `runMigrations`. A step is `BEGIN IMMEDIATE`, its SQL,
 * `PRAGMA user_version`, its audit row, `COMMIT`, so a step that fails leaves the version before it.
 * Does not own: the SQL texts (`migrations/`), or what happens after a failure (`open.ts`).
 * Runs in: the database thread. It reads no clock: the times come with the call.
 *
 * Each step names its script and its version as constants, because `exec` takes nothing else
 * (DB-51). The first step also marks the file as ours with `application_id` 0x4D4C5444, "MLTD".
 */
import { createHash } from 'node:crypto';
import type { SqlDriver } from './driver.ts';
import { CACHE, FOUNDATION, TERRAIN } from './migrations/index.ts';
import { insertMigration } from './queries/catalogue.ts';
import { bindQuery } from './queries/define-query.ts';

/** One migration step. */
export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
  /** Runs the step's statements, ending with the new `user_version`. */
  readonly apply: (driver: SqlDriver) => void;
}

/** Every step, in order of version. */
export const MIGRATIONS: readonly Migration[] = [
  {
    ...FOUNDATION,
    apply: (driver) => {
      driver.exec(FOUNDATION.sql);
      driver.exec('PRAGMA application_id = 1296847940');
      driver.exec('PRAGMA user_version = 1');
    },
  },
  {
    ...TERRAIN,
    apply: (driver) => {
      driver.exec(TERRAIN.sql);
      driver.exec('PRAGMA user_version = 2');
    },
  },
  {
    ...CACHE,
    apply: (driver) => {
      driver.exec(CACHE.sql);
      driver.exec('PRAGMA user_version = 3');
    },
  },
];

/** What the audit row records besides the step itself. */
export interface MigrationStamp {
  readonly appVersion: string;
  /** Wall clock, Unix epoch milliseconds. */
  readonly nowMs: number;
  /** A clock that only counts up, in milliseconds, for the duration of a step. */
  readonly elapsedMs: () => number;
}

/** The file's schema version: `PRAGMA user_version`, the authority (DB-39). */
export function userVersion(driver: SqlDriver): number {
  return (
    driver.prepare<[], { user_version: number }>('PRAGMA user_version').get()?.user_version ?? 0
  );
}

/** Applies every step above the file's version; returns the versions before and after. */
export function runMigrations(
  driver: SqlDriver,
  migrations: readonly Migration[],
  stamp: MigrationStamp,
): { from: number; to: number } {
  const from = userVersion(driver);
  let to = from;
  for (const step of migrations) {
    if (step.version <= to) continue;
    driver.transaction(() => {
      const started = stamp.elapsedMs();
      step.apply(driver);
      bindQuery(insertMigration, driver.prepare(insertMigration.sql), false).run(
        step.version,
        step.name,
        createHash('sha256').update(step.sql).digest(),
        stamp.appVersion,
        stamp.nowMs,
        Math.max(0, Math.round(stamp.elapsedMs() - started)),
      );
    });
    to = step.version;
  }
  return { from, to };
}
