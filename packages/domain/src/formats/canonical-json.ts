/**
 * Canonical JSON: one value, one text (M3 plan 3.1, form CPF-1).
 *
 * @remarks
 * Owns: the order of keys, the line breaks, the form of numbers and of text in the files that this
 * application writes.
 * Does not own: which fields a file has (`../schemas/`), reading one (`read-json.ts`), or the Unicode
 * form NFC, which whoever takes text from a planner gives it, because it depends on the runtime.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: keys are sorted by UTF-16 code units and numbers are whole, so equal values give equal
 * bytes on every runtime; proved by `project.test.ts`.
 */
import { InvariantError } from '../core/errors.ts';

/** `TextEncoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fields of `value` that hold something, in the order of the file. */
function fieldsOf(value: Readonly<Record<string, unknown>>): (readonly [string, unknown])[] {
  return Object.entries(value)
    .filter(([, field]) => field !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
}

function scalar(value: unknown): string {
  // Text that no other program could read back is mended here, because refusing it would lose work.
  if (typeof value === 'string') return JSON.stringify(value.toWellFormed());
  if (value === null || typeof value === 'boolean' || Number.isSafeInteger(value)) {
    return JSON.stringify(value);
  }
  throw new InvariantError('canonical-json.not-writable', { data: { type: typeof value } });
}

/** `value` on one line, without white space. */
function compact(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(compact).join(',')}]`;
  if (!isObject(value)) return scalar(value);
  const fields = fieldsOf(value).map(([key, field]) => `${scalar(key)}:${compact(field)}`);
  return `{${fields.join(',')}}`;
}

/** `value` over several lines; what follows its first line is indented by `indent`. */
function pretty(value: unknown, indent: string): string {
  const inner = `${indent}  `;
  const lines = (open: string, parts: readonly string[], close: string): string =>
    parts.length === 0
      ? `${open}${close}`
      : `${open}\n${inner}${parts.join(`,\n${inner}`)}\n${indent}${close}`;
  if (Array.isArray(value)) {
    // One element, one line: a changed drawing is one changed line.
    const isList = value.every(isObject);
    return lines(
      '[',
      value.map((element) => (isList ? compact(element) : pretty(element, inner))),
      ']',
    );
  }
  if (!isObject(value)) return scalar(value);
  const fields = fieldsOf(value).map(([key, field]) => `${scalar(key)}: ${pretty(field, inner)}`);
  return lines('{', fields, '}');
}

/**
 * The bytes of `value` as a canonical JSON file: UTF-8, a final newline, each element of a list of
 * objects on a line of its own. A field that is undefined is left out.
 *
 * @throws InvariantError `canonical-json.not-writable` for a number that is not a safe integer, and for
 * a value that JSON does not have.
 */
export function canonicalJson(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${pretty(value, '')}\n`);
}
