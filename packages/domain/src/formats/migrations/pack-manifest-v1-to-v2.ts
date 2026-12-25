/**
 * The step of a terrain pack manifest from version 1 to version 2 (M2 plan 3.3; STD-SCHEMA-02).
 *
 * @remarks
 * Owns: what a version 1 manifest means in version 2. A released step is never edited.
 * Does not own: checking either side; `parsePackManifest` does.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: pure. Version 1 states no errors and has no analysis grid, so those fields are null and
 * the analysis tools stay off. The pack on disk is never rewritten, and its hashes keep their values.
 */
import type { PackManifestAsV2 } from '../../schemas/pack-manifest-v2.ts';
import type { PackManifestAsV1 } from '../../schemas/pack-manifest.ts';

/** `manifest` in the shape of version 2. */
export const packManifestV1ToV2 = (manifest: PackManifestAsV1): PackManifestAsV2 => ({
  ...manifest,
  schemaVersion: 2,
  sources: manifest.sources.map((source) => ({
    ...source,
    verticalErrorMm: null,
    verticalErrorBasis: null,
    nativeCellMm: null,
  })),
  layers: manifest.layers.map((layer) => ({ ...layer, verticalErrorMm: null, acquiredOn: null })),
  analysisGrid: null,
});
