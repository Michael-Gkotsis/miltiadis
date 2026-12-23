/**
 * The `SqlDriver` over `node:sqlite`, the SQLite built into Electron and Node (DB-10).
 *
 * @remarks
 * Owns: the only import of `node:sqlite` in the application, the constructor options of DB-17, the
 * limits of DB-52 and the statement cache.
 * Does not own: the pragmas, the migrations or the files on disk (`open.ts`).
 * Runs in: the database thread of main; the S-12 spike also loads it in main and the utility process.
 *
 * SECURITY: defensive mode, no extensions, no double-quoted string literals, and limits on lengths
 * and attached databases (DB-52). SQL text reaches this file as constants only; the callers are
 * held to that by `local/sql-constant-text` (DB-51).
 */
import * as sqlite from 'node:sqlite';
import type { SqlDriver, SqlValue, Stmt } from './driver.ts';

// DB-10: Node 26.11 names the class `Database` and keeps `DatabaseSync` as a deprecated alias.
const Database =
  (sqlite as { readonly Database?: typeof sqlite.DatabaseSync }).Database ?? sqlite.DatabaseSync;

/** Opens the database file at `path`, creating it when absent; `:memory:` for a test. */
export function openNodeSqliteDriver(path: string): SqlDriver {
  const db = new Database(path, {
    timeout: 5000,
    enableForeignKeyConstraints: true,
    enableDoubleQuotedStringLiterals: false,
    allowExtension: false,
    defensive: true,
    limits: {
      length: 16 * 1024 * 1024,
      sqlLength: 1024 * 1024,
      likePatternLength: 100,
      attach: 0,
    },
  });
  const cache = new Map<string, Stmt<readonly SqlValue[], unknown>>();

  const statement = (sql: string, bigInts: boolean): Stmt<readonly SqlValue[], unknown> => {
    const prepared = db.prepare(sql);
    if (bigInts) prepared.setReadBigInts(true);
    return {
      get: (...params) => prepared.get(...params),
      all: (...params) => prepared.all(...params),
      run: (...params) => {
        const result = prepared.run(...params);
        return {
          changes: Number(result.changes),
          lastInsertRowid: Number(result.lastInsertRowid),
        };
      },
      columns: () => prepared.columns().map(({ name, table, type }) => ({ name, table, type })),
    };
  };

  return {
    exec: (sql) => {
      db.exec(sql);
    },
    prepare<P extends readonly SqlValue[], R>(sql: string, options?: { bigInts?: boolean }) {
      const bigInts = options?.bigInts ?? false;
      const key = `${String(bigInts)} ${sql}`;
      let found = cache.get(key);
      if (found === undefined) {
        found = statement(sql, bigInts);
        cache.set(key, found);
      }
      // SAFETY: the caller states the types of the text it passes; the query test of DB-44 holds
      // the declared row shapes to the statements' columns.
      return found as Stmt<P, R>;
    },
    transaction: (fn) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        // SQLite ends the transaction itself after some errors (a full disk, for one).
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
    },
    backupTo: async (target) => {
      await sqlite.backup(db, target);
    },
    close: () => {
      cache.clear();
      db.close();
    },
  };
}
