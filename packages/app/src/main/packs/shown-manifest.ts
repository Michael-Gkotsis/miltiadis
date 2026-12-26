/**
 * Refuses a pack that says something which this version of the application cannot show (ADR-0094).
 *
 * @remarks
 * Owns: which fields of version 4 of the manifest the application shows, and reading a manifest of either kind.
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
  parseOverviewManifest,
  parsePackManifest,
  type OverviewManifest,
  type PackFieldV4,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';

/** The fields that the application shows. */
const SHOWN: ReadonlySet<PackFieldV4> = new Set<PackFieldV4>([
  'area',
  'joinedFrom',
  'isEstimate',
  'objects',
]);

/** The manifest of a pack of the library. */
export type AnyManifest = PackManifest | OverviewManifest;

/** Whether a pack is an overview, in which nothing can be calculated. */
export const isOverview = (manifest: AnyManifest): manifest is OverviewManifest =>
  manifest.kind === 'overview-pack';

/** Reads a manifest; one with a field that is not shown yet is refused as that of a newer version. */
export function parseShownManifest(bytes: Uint8Array): Result<PackManifest, DataError> {
  const read = parsePackManifest(bytes);
  if (!read.ok) return read;
  const field = packFieldsV4(read.value).find((used) => !SHOWN.has(used));
  return field === undefined
    ? read
    : err(new DataError('pack.newer-schema', { file: 'manifest.json', field }));
}

/** Reads the manifest of a pack of either kind: one to work in, or an overview. */
export function parseAnyManifest(bytes: Uint8Array): Result<AnyManifest, DataError> {
  return parseOverviewManifest(bytes) ?? parseShownManifest(bytes);
}
