/**
 * The `SqlDriver` port: what storage needs of a SQLite binding (M0 plan 2.6, 7.7; DB-12).
 *
 * @remarks
 * Owns: `SqlDriver`, `Stmt` and `SqlValue`, exactly as DB-12 writes them.
 * Does not own: the binding (`node-sqlite-driver.ts`, the only file that imports `node:sqlite`).
 * A second binding (better-sqlite3, the fallback of DB-11) is a second file that meets the same
 * contract test.
 * Runs in: the database thread; types only, so it loads anywhere.
 */

/** A value that a statement binds or returns. */
export type SqlValue = null | number | bigint | string | Uint8Array;

/** A prepared statement with parameters `P` and rows `R`. */
export interface Stmt<P extends readonly SqlValue[], R> {
  get(...params: P): R | undefined;
  all(...params: P): R[];
  run(...params: P): { changes: number; lastInsertRowid: number };
  columns(): { name: string; table: string | null; type: string | null }[];
}

/** One open connection. Every call is synchronous except the backup. */
export interface SqlDriver {
  /** Runs a script; for migrations and pragmas only (DB-51). */
  exec(sql: string): void;
  /** Prepares once and returns the same statement for the same text and options afterwards. */
  prepare<P extends readonly SqlValue[], R>(
    sql: string,
    options?: { bigInts?: boolean },
  ): Stmt<P, R>;
  /** Runs `fn` between `BEGIN IMMEDIATE` and `COMMIT`; a throw rolls back and is rethrown. */
  transaction<T>(fn: () => T): T;
  /** Writes a consistent copy of the database to `path` (SQLite's online backup). */
  backupTo(path: string): Promise<void>;
  close(): void;
}
