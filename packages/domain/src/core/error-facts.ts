/**
 * What the diagnostics log may say of a caught error (STD-LOG-02, STD-ERR-02).
 *
 * @remarks
 * Owns: `errorFacts`: a class name, a code and a place.
 * Does not own: the error classes (`errors.ts`) or writing the record.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a message can quote a value, a path or a host name, and `name`, `code` and `stack` are
 * plain properties that any code can set. Each fact is taken only when it has the shape of an
 * identifier; a place is the base name of a script file with its line and column.
 */

/** The facts of one error. */
export interface ErrorFacts {
  /** The class name, or the type of a thrown value that is no `Error`. */
  readonly name: string;
  /** The stable code, when the error carries one. */
  readonly code?: string;
  /** `file.js:line:column` of the top stack frame that names a script file. */
  readonly place?: string;
}

const NAME = /^[A-Za-z][A-Za-z0-9]{0,63}$/;
const CODE = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/;
const FRAME = /^\s+at (?:.*[\\/ (])?([\w.-]{1,80}\.(?:[cm]?js|tsx?):\d+:\d+)\)?$/;

/** The place of the first frame in `stack`; the message before the frames is never read. */
function placeOf(stack: string, message: string): string | undefined {
  const start = stack.indexOf(message);
  if (start < 0) return undefined;
  for (const line of stack.slice(start + message.length).split('\n')) {
    const found = FRAME.exec(line)?.[1];
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The facts of `error`, whatever was thrown. */
export function errorFacts(error: unknown): ErrorFacts {
  if (!(error instanceof Error)) return { name: error === null ? 'null' : typeof error };
  const code = (error as { readonly code?: unknown }).code;
  const place = error.stack === undefined ? undefined : placeOf(error.stack, error.message);
  return {
    name: NAME.test(error.name) ? error.name : 'Error',
    ...(typeof code === 'string' && CODE.test(code) ? { code } : {}),
    ...(place === undefined ? {} : { place }),
  };
}
