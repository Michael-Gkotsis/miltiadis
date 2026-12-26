/**
 * The manifest of a pack of the library, whichever of the two kinds it is.
 *
 * @remarks
 * Owns: telling an overview from a pack to work in, and reading either.
 * Does not own: what the manifests hold (`@miltiadis/domain`) or finding them in a folder (`read-manifest.ts`).
 * Runs in: Electron main.
 */
import {
  parseOverviewManifest,
  parsePackManifest,
  type DataError,
  type OverviewManifest,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';

/** The manifest of a pack of the library. */
export type AnyManifest = PackManifest | OverviewManifest;

/** Whether a pack is an overview, in which nothing can be calculated. */
export const isOverview = (manifest: AnyManifest): manifest is OverviewManifest =>
  manifest.kind === 'overview-pack';

/** Reads the manifest of a pack of either kind: one to work in, or an overview. */
export function parseAnyManifest(bytes: Uint8Array): Result<AnyManifest, DataError> {
  return parseOverviewManifest(bytes) ?? parsePackManifest(bytes);
}
