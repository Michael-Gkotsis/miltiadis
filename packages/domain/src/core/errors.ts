/**
 * The four error classes of the project, each with a stable code (STD-ERR-01, STD-TS-08).
 *
 * @remarks
 * Owns: `UserError` (the person can fix it), `DataError` (a file is wrong; it names the file and the
 * field when they are known), `InvariantError` (a bug) and `AbortError` (cancelled), and the `code`
 * and `data` every one of them carries.
 * Does not own: the translated message shown to a person (the interface chooses it by `code`); the
 * plain-data form that crosses IPC or a worker boundary (`{ code, message, data }`, M00-T14).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A code is a stable dotted name such as `det.math.banned`. It is the contract: tests, the
 * interface and the logs match on it, never on the message. Expected failures are returned in a
 * `Result`; only `InvariantError` is thrown for a broken rule, and nothing catches it except the
 * top-level handler of a runtime (STD-ERR-02).
 */

/** Small, serialisable facts about an error: ids, counts, codes. Never content or full paths (STD-LOG-02). */
export type ErrorData = Readonly<Record<string, string | number | boolean | null>>;

/** What every error class takes besides its code. */
export interface ErrorDetails {
  /** English text for developers; defaults to the code. The interface never shows it. */
  readonly message?: string;
  /** Facts about the failure (STD-LOG-02 applies). */
  readonly data?: ErrorData;
  /** The error this one wraps, if any. */
  readonly cause?: unknown;
}

/** Base of the four classes: a stable `code` and optional `data`. Not exported; use a subclass. */
abstract class CodedError extends Error {
  /** The stable dotted code. */
  readonly code: string;
  /** Facts about the failure, or an empty object. */
  readonly data: ErrorData;

  /** Sets the code, the data and the message (the code when no message is given). */
  constructor(code: string, details?: ErrorDetails) {
    super(
      details?.message ?? code,
      details?.cause === undefined ? undefined : { cause: details.cause },
    );
    this.code = code;
    this.data = details?.data ?? {};
  }
}

/** A failure the person can fix, such as a name already in use. */
export class UserError extends CodedError {
  override readonly name: string = 'UserError';
}

/** Where a data error was found: the file and the field, when they are known. */
export interface DataErrorWhere {
  /** The file's base name or a path inside a bundle; never a full path (STD-LOG-02). */
  readonly file?: string;
  /** The field, as a JSON pointer or a dotted path. */
  readonly field?: string;
}

/** Input that breaks its format or schema: a wrong file, field or byte string. */
export class DataError extends CodedError {
  override readonly name: string = 'DataError';
  /** The file, or undefined when the input did not come from a file. */
  readonly file: string | undefined;
  /** The field, or undefined when the whole input is wrong. */
  readonly field: string | undefined;

  /** Makes a data error with the stable `code` and, when known, where it was found. */
  constructor(code: string, where?: DataErrorWhere, details?: ErrorDetails) {
    super(code, details);
    this.file = where?.file;
    this.field = where?.field;
  }
}

/** A broken rule inside the program: a bug. Thrown, and caught only by a runtime's top-level handler. */
export class InvariantError extends CodedError {
  override readonly name: string = 'InvariantError';
}

/** Work that was cancelled on request. */
export class AbortError extends CodedError {
  override readonly name: string = 'AbortError';

  /** Makes an abort error; the code defaults to `aborted`. */
  constructor(code = 'aborted', details?: ErrorDetails) {
    super(code, details);
  }
}
