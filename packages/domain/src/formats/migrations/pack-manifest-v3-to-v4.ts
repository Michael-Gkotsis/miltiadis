/**
 * The step of a terrain pack manifest from version 3 to version 4 (ADR-0094; STD-SCHEMA-02).
 *
 * @remarks
 * Owns: what a version 3 manifest means in version 4. A released step is never edited.
 * Does not own: checking either side; `parsePackManifest` does.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: pure. No pack of version 3 or older holds an estimate of a building or tree, or says what it
 * was joined from or cut out of. The pack on disk is never rewritten, and its hashes keep their values.
 */
import type { PackManifestAsV3 } from '../../schemas/pack-manifest-v3.ts';
import type { PackManifest } from '../../schemas/pack-manifest-v4.ts';

/** `manifest` in the shape of version 4. */
export const packManifestV3ToV4 = (manifest: PackManifestAsV3): PackManifest => ({
  ...manifest,
  schemaVersion: 4,
  sources: manifest.sources.map((source) => ({ ...source, isEstimate: false })),
  analysisGrid: manifest.analysisGrid && { ...manifest.analysisGrid, objects: null },
  joinedFrom: [],
  area: null,
});
