/**
 * The oldest version of the manifest that says all of a pack, for the one who writes it (ADR-0094).
 *
 * @remarks
 * Owns: which fields of version 4 a pack uses, and its manifest without them.
 * Does not own: reading a manifest (`pack-manifest.ts`) or the step from 3 to 4 (`migrations/`), of which this
 * is the way back.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A pack that uses nothing new stays readable for an application that knows only version 3.
 */
import type { PackManifestAsV3 } from '../schemas/pack-manifest-v3.ts';
import type { PackManifest } from '../schemas/pack-manifest-v4.ts';

/** A field that version 4 brought; `height` stands for heights and layers in what was said of a kept file. */
export type PackFieldV4 = 'isEstimate' | 'objects' | 'joinedFrom' | 'area' | 'height';

/** The fields of version 4 in which `manifest` says something that version 3 cannot. */
export function packFieldsV4(manifest: PackManifest): PackFieldV4[] {
  const { sources, layers, analysisGrid, originals, joinedFrom, area } = manifest;
  const isUsed: Readonly<Record<PackFieldV4, boolean>> = {
    isEstimate: sources.some((source) => source.isEstimate),
    objects:
      (analysisGrid?.objects ?? null) !== null || layers.some(({ key }) => key === 'objects'),
    joinedFrom: joinedFrom.length > 0,
    area: area !== null,
    height: originals.some(({ said }) => said?.shapes === 'height' || said?.layers !== undefined),
  };
  return (Object.keys(isUsed) as PackFieldV4[]).filter((field) => isUsed[field]);
}

/** `value` without the fields `names`. */
const without = (value: object, ...names: string[]): object =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !names.includes(name)));

/** `manifest` as a pack stores it: in version 3 when it uses no field of version 4. */
export function storedPackManifest(manifest: PackManifest): PackManifest | PackManifestAsV3 {
  if (packFieldsV4(manifest).length > 0) return manifest;
  const { analysisGrid, sources } = manifest;
  // Nothing in it is a value that only version 4 has, as was looked at above.
  return {
    ...without(manifest, 'joinedFrom', 'area'),
    schemaVersion: 3,
    sources: sources.map((source) => without(source, 'isEstimate')),
    analysisGrid: analysisGrid && without(analysisGrid, 'objects'),
  } as PackManifestAsV3;
}
