/**
 * `Result`: the return value of an operation that can fail in an expected way (STD-TS-08).
 *
 * @remarks
 * Owns: the `Result` union and its two constructors.
 * Does not own: the error types; each operation names its own (a `DataError`, or a union with a
 * literal `code`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Expected failures (a bad file, a failed check, a cancel) are values; a broken rule is a thrown
 * `InvariantError`. A local type of a few lines, not a library.
 */

/** Either `{ ok: true, value }` or `{ ok: false, error }`; test `ok` to narrow it. */
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** A successful result holding `value`. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** A failed result holding `error`. */
export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
