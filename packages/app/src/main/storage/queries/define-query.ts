/**
 * Typed statements: SQL text declared once with the schema of its parameters and its row (DB-44).
 *
 * @remarks
 * Owns: `Query`, `defineQuery` and `bindQuery`, which turns a prepared statement into a typed one.
 * Does not own: the statements (`settings.ts`, `catalogue.ts`) or preparing them: the caller writes
 * `driver.prepare(query.sql)`, so that the lint rule sees a constant (DB-51).
 * Runs in: the database thread.
 *
 * A test walks every declared query against a fresh database and compares its columns with the keys
 * of `row`. Rows are parsed in development and test builds only (DB-44).
 */
import type * as z from 'zod/mini';
import type { SqlValue, Stmt } from '../driver.ts';

/** One statement: its text, the tuple it binds and the shape of a row (`{}` when it returns none). */
export interface Query<P extends z.ZodMiniTuple, R extends z.ZodMiniObject> {
  readonly sql: string;
  readonly params: P;
  readonly row: R;
}

/** Declares a query. */
export function defineQuery<P extends z.ZodMiniTuple, R extends z.ZodMiniObject>(
  query: Query<P, R>,
): Query<P, R> {
  return Object.freeze(query);
}

/** A prepared query. */
export interface BoundQuery<P, R> {
  get(...params: P & unknown[]): R | undefined;
  all(...params: P & unknown[]): R[];
  run(...params: P & unknown[]): void;
}

/** Types `statement`, the prepared form of `query`; `validateRows` also parses each row. */
export function bindQuery<P extends z.ZodMiniTuple, R extends z.ZodMiniObject>(
  query: Query<P, R>,
  statement: Stmt<readonly SqlValue[], unknown>,
  validateRows: boolean,
): BoundQuery<z.infer<P>, z.infer<R>> {
  // SAFETY: the statement was prepared from this query's text, whose columns the query test holds
  // to `row`; with `validateRows` the value is checked as well.
  const row = (value: unknown): z.infer<R> =>
    (validateRows ? query.row.parse(value) : value) as z.infer<R>;
  // SAFETY: a parsed tuple of `params` holds bindable values only.
  const bind = (params: readonly unknown[]) => params as readonly SqlValue[];
  return {
    get: (...params) => {
      const found = statement.get(...bind(params));
      return found === undefined ? undefined : row(found);
    },
    all: (...params) => statement.all(...bind(params)).map(row),
    run: (...params) => {
      statement.run(...bind(params));
    },
  };
}
