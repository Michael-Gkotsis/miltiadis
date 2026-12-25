/**
 * The step of a terrain pack manifest from version 2 to version 3 (ADR-0088; STD-SCHEMA-02).
 *
 * @remarks
 * Owns: what a version 2 manifest means in version 3. A released step is never edited.
 * Does not own: checking either side; `parsePackManifest` does.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: pure. Version 2 says nothing about quality, differences or originals, so those are null and
 * empty. The pack on disk is never rewritten, and its hashes keep their values.
 */
import type { PackManifestAsV2 } from '../../schemas/pack-manifest-v2.ts';
import type { PackManifestAsV3 } from '../../schemas/pack-manifest-v3.ts';

/** `manifest` in the shape of version 3. */
export const packManifestV2ToV3 = (manifest: PackManifestAsV2): PackManifestAsV3 => ({
  ...manifest,
  schemaVersion: 3,
  quality: null,
  sources: manifest.sources.map((source) => ({ ...source, fileCount: 1, difference: null })),
  originals: [],
});
