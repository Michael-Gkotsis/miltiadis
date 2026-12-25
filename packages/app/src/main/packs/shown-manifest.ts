/**
 * Refuses a pack that says something which this version of the application cannot show (ADR-0094).
 *
 * @remarks
 * Owns: which fields of version 4 of the manifest the application shows.
 * Does not own: the fields themselves (`packFieldsV4` in `@miltiadis/domain`).
 * Runs in: Electron main.
 *
 * Without it an estimate would look like a measured height. Whoever makes the application show a field adds it
 * to `SHOWN` in the same change; the file goes when every field is there.
 */
import {
  DataError,
  err,
  packFieldsV4,
  parsePackManifest,
  type PackFieldV4,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';

/** The fields that the application shows. */
const SHOWN: ReadonlySet<PackFieldV4> = new Set<PackFieldV4>(['height', 'isEstimate', 'objects']);

/** Reads a manifest; one with a field that is not shown yet is refused as that of a newer version. */
export function parseShownManifest(bytes: Uint8Array): Result<PackManifest, DataError> {
  const read = parsePackManifest(bytes);
  if (!read.ok) return read;
  const field = packFieldsV4(read.value).find((used) => !SHOWN.has(used));
  return field === undefined
    ? read
    : err(new DataError('pack.newer-schema', { file: 'manifest.json', field }));
}
