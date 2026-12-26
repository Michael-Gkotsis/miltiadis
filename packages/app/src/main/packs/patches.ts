/**
 * The better heights that a planner added to a pack: which there are, and opening them (M2 plan 3.3, T22).
 *
 * @remarks
 * Owns: which patches belong to a pack, and `PATCH_SHELF`, the kind of folder that they lie in.
 * Does not own: finding, placing and removing the folders (`beside-pack.ts`), making a patch
 * (`../pack-builder/`), the shape of `patch.json` (`@miltiadis/domain`), the
 * open handles (`mounts.ts`) or how patches lie over the pack (`@miltiadis/terrain`).
 * Runs in: Electron main and the database thread.
 *
 * SECURITY: the pack folder comes from another person's machine. A patch is taken only when its folder has
 * the fixed form of a number, its files lie inside by their real path, and its manifest names this pack, its
 * grid and its vertical datum. One that does not fit is left out, and the pack opens without it.
 */
import {
  parseTerrainPatch,
  TERRAIN_PATCH_MAX_BYTES,
  type PackManifest,
  type TerrainPatch,
} from '@miltiadis/domain';
import { readAt } from '../protocol/pack-range.ts';
import { createShelf } from './beside-pack.ts';
import { isAsListed, type ListedFile } from './listed-files.ts';
import { openPackFile, type OpenFile, type PackFile } from './pack-file.ts';

/** The most patches that a pack is opened with; each holds a file open. */
export const MOST_PATCHES = 64;

/** The folder of the patches below the pack folder, and below the pack's folder of the application. */
export const PATCHES = 'patches';

/** The numbered folders of the patches. */
export const PATCH_SHELF = createShelf({
  folder: PATCHES,
  letter: 'p',
  record: 'patch.json',
  most: MOST_PATCHES,
});

/** A patch with its open file. */
interface OpenPatch {
  readonly patch: TerrainPatch;
  /** Below the pack's address. */
  readonly path: string;
  readonly file: PackFile;
  /** The folder that `path` is below: the pack's own, or that of the application. */
  readonly root: string;
}

/** The file of the catalogue and of the mount that `patch` has. */
export function patchFile({ patchId, layers }: TerrainPatch, cellMm: number): ListedFile {
  const [layer] = layers;
  if (layer === undefined) throw new Error('a patch has one layer');
  const { key, file, bytes, contentHash, nativeLevel, verticalErrorMm, acquiredOn } = layer;
  return {
    key: `patch.${patchId}.${key}`,
    format: 'gridstore',
    path: `${PATCHES}/${patchId}/${file}`,
    bytes,
    cellMm: cellMm * 2 ** nativeLevel,
    verticalErrorMm,
    acquiredOn,
    contentHash,
    fileSha256: null,
  };
}

/** Reads `patch.json` of the patch `id`; null when there is none that can be used for this pack. */
async function readPatch(
  root: string,
  id: string,
  manifest: PackManifest,
  openPath: OpenFile,
): Promise<TerrainPatch | null> {
  const file = await openPackFile(root, `${PATCHES}/${id}/patch.json`, openPath);
  if (!file.ok) return null;
  const { handle, bytes } = file.value;
  try {
    if (bytes > TERRAIN_PATCH_MAX_BYTES) return null;
    const content = new Uint8Array(bytes);
    const length = await readAt(handle, content, 0);
    const read = parseTerrainPatch(content.subarray(0, length));
    if (!read.ok) return null;
    const { patchId, packId, frameHash, verticalDatum } = read.value;
    const isOfPack =
      patchId === id &&
      packId === manifest.id &&
      frameHash === manifest.analysisGrid?.frame.frameHash &&
      verticalDatum === manifest.verticalDatum;
    return isOfPack ? read.value : null;
  } finally {
    await handle.close();
  }
}

/**
 * The patches of a pack, but the one numbered `except`, in the order in which they were added, each with its
 * file open. The caller closes the files.
 */
export async function openPatches(
  roots: readonly string[],
  manifest: PackManifest,
  openPath: OpenFile,
  except?: string,
): Promise<OpenPatch[]> {
  const cellMm = manifest.analysisGrid?.frame.cellMm;
  if (cellMm === undefined) return [];
  const open: OpenPatch[] = [];
  try {
    for (const [id, root] of await PATCH_SHELF.list(roots)) {
      if (open.length === MOST_PATCHES) break;
      if (id === except) continue;
      const patch = await readPatch(root, id, manifest, openPath);
      if (patch === null) continue;
      const listed = patchFile(patch, cellMm);
      const file = await openPackFile(root, listed.path, openPath);
      if (!file.ok) continue;
      if (file.value.bytes === listed.bytes && (await isAsListed(listed, file.value))) {
        open.push({ patch, path: listed.path, file: file.value, root });
      } else await file.value.handle.close();
    }
    return open;
  } catch (error) {
    await Promise.allSettled(open.map(({ file }) => file.handle.close()));
    throw error;
  }
}
