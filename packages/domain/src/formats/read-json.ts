/**
 * Bytes of a JSON file from another person's machine, as a value that no schema has checked yet.
 *
 * @remarks
 * Owns: the byte limit, the decoding, and telling a file of a later version from a broken one.
 * Does not own: the shape of any format; each parser in this folder checks the value.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: the bytes are limited before they are decoded, and no answer holds text of the file
 * (STD-SEC-09, STD-LOG-02).
 */
import { err, ok, type Result } from '../core/result.ts';

/** `TextDecoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextDecoder: new (
  label: 'utf-8',
  options: { readonly fatal: true },
) => { decode(bytes: Uint8Array): string };

/** Why bytes are not a JSON value. */
export type JsonFault = 'too-large' | 'not-utf8' | 'not-json';

/** The JSON value in `bytes`, of which there may be `maxBytes`. */
export function readJson(bytes: Uint8Array, maxBytes: number): Result<unknown, JsonFault> {
  if (bytes.byteLength > maxBytes) return err('too-large');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return err('not-utf8');
  }
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return err('not-json');
  }
}

/** The version that a file of `kind` states, or undefined for another kind or no whole number. */
export function versionOf(json: unknown, kind: string): number | undefined {
  if (typeof json !== 'object' || json === null) return undefined;
  if (!('kind' in json) || !('schemaVersion' in json)) return undefined;
  const { schemaVersion } = json;
  const isStated = typeof schemaVersion === 'number' && Number.isInteger(schemaVersion);
  return json.kind === kind && isStated ? schemaVersion : undefined;
}
