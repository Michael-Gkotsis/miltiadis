/**
 * The better heights that a planner added to a pack: finding, opening, placing and removing them
 * (M2 plan 3.3, T22).
 *
 * @remarks
 * Owns: where the patches of a pack lie, which of them belong to it, the number of the next one, and
 * taking one away.
 * Does not own: making a patch (`../pack-builder/`), the shape of `patch.json` (`@miltiadis/domain`), the
 * open handles (`mounts.ts`) or how patches lie over the pack (`@miltiadis/terrain`).
 * Runs in: Electron main and the database thread.
 *
 * A patch is a folder `patches/<id>/` below the pack folder or, for a pack on a disk that cannot be
 * written, below a folder of the application that has the pack's id. Its number says when it was added.
 *
 * SECURITY: the pack folder comes from another person's machine. A patch is taken only when its folder has
 * the fixed form of a number, its files lie inside by their real path, and its manifest names this pack, its
 * grid and its vertical datum. One that does not fit is left out, and the pack opens without it.
 */
import { lstat, mkdir, readdir, realpath, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  parseTerrainPatch,
  TERRAIN_PATCH_MAX_BYTES,
  type PackManifest,
  type TerrainPatch,
} from '@miltiadis/domain';
import { readAt } from '../protocol/pack-range.ts';
import { isAsListed, type ListedFile } from './listed-files.ts';
import { isAbsent, openPackFile, type OpenFile, type PackFile } from './pack-file.ts';

/** The most patches that a pack is opened with; each holds a file open. */
export const MOST_PATCHES = 64;

/** The folder of the patches below the pack folder, and below the pack's folder of the application. */
export const PATCHES = 'patches';

const PATCH_ID = /^p\d{4}$/;
/** What a patch is called while it is built. */
const BUILDING = '.building';

/** A patch with its open file. */
interface OpenPatch {
  readonly patch: TerrainPatch;
  /** Below the pack's address. */
  readonly path: string;
  readonly file: PackFile;
  /** The folder that `path` is below: the pack's own, or that of the application. */
  readonly root: string;
}

/** The folders that may hold patches of a pack: its own, and that of the application. */
export function patchRoots(
  packFolder: string,
  { id }: Pick<PackManifest, 'id'>,
  patchesFolder: string,
): readonly [string, string] {
  // The schema of the manifest holds an id to lower-case letters, digits and hyphens.
  return [packFolder, join(patchesFolder, id)];
}

/**
 * Whether what `parts` name below `root` is not there or lies there itself, and is no link to elsewhere.
 * SECURITY: asked before anything is written or removed, because a pack folder may hold links.
 */
async function isOwn(root: string, ...parts: readonly string[]): Promise<boolean> {
  try {
    return (await realpath(join(root, ...parts))) === join(await realpath(root), ...parts);
  } catch (error) {
    if (!isAbsent(error)) throw error;
    // A link whose target is gone is absent to `realpath`, and present to `lstat`.
    return lstat(join(root, ...parts)).then(
      () => false,
      () => true,
    );
  }
}

/** The numbers that are taken below `root`. */
async function numbersIn(root: string): Promise<string[]> {
  try {
    return (await readdir(join(root, PATCHES))).filter((name) => PATCH_ID.test(name));
  } catch (error) {
    if (isAbsent(error)) return [];
    throw error;
  }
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
  const places = new Map<string, string>();
  for (const root of roots) {
    const ids = await numbersIn(root);
    if (ids.length === 0) continue;
    const real = await realpath(root);
    for (const id of ids) if (id !== except && !places.has(id)) places.set(id, real);
  }
  const open: OpenPatch[] = [];
  try {
    for (const [id, root] of [...places].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
      if (open.length === MOST_PATCHES) break;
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

/** A place for a patch that is about to be built. */
export interface PatchPlace {
  readonly patchId: string;
  /** An empty folder on the disk where the patch will lie. */
  readonly temporary: string;
  /** Gives the finished patch in `folder` its name. */
  readonly keep: (folder: string) => Promise<void>;
}

/**
 * Makes a place for the next patch: in the pack folder, or in that of the application when the pack folder
 * cannot be written. Null when the pack has as many as it can be opened with. One patch of a pack is built at
 * a time, so what a crash left behind is removed here.
 */
export async function placePatch(roots: readonly [string, string]): Promise<PatchPlace | null> {
  const taken = [...(await numbersIn(roots[0])), ...(await numbersIn(roots[1]))];
  const last = Math.max(0, ...taken.map((id) => Number(id.slice(1))));
  if (taken.length >= MOST_PATCHES || last >= 9999) return null;
  const patchId = `p${String(last + 1).padStart(4, '0')}`;
  const make = async (root: string): Promise<PatchPlace> => {
    const patches = join(root, PATCHES);
    const temporary = join(patches, BUILDING);
    await rm(temporary, { recursive: true, force: true });
    await mkdir(temporary, { recursive: true });
    return {
      patchId,
      temporary,
      keep: (folder) => rename(folder, join(patches, patchId)),
    };
  };
  try {
    if (await isOwn(roots[0], PATCHES)) return await make(roots[0]);
    return await make(roots[1]);
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : '';
    if (!['EACCES', 'EPERM', 'EROFS'].includes(code)) throw error;
    return make(roots[1]);
  }
}

/** Removes the patch `id` wherever it lies. No file of it may be open: Windows refuses that. */
export async function removePatch(roots: readonly string[], id: string): Promise<void> {
  if (!PATCH_ID.test(id)) return;
  for (const root of roots) {
    if (!(await isOwn(root, PATCHES))) continue;
    const folder = join(root, PATCHES, id);
    // Of a link the link alone goes.
    if (!(await isOwn(root, PATCHES, id))) {
      await rm(folder, { force: true });
      continue;
    }
    // Without its manifest a folder is no patch, so one that is half removed is gone too.
    await rm(join(folder, 'patch.json'), { force: true });
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}
