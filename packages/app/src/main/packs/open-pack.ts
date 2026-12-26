/**
 * Opens a terrain pack folder: every check, one handle for each archive and the mount
 * (M1 plan 2.5).
 *
 * @remarks
 * Owns: `openPack` and `openOverview`, `hasListedFiles` for a pack that is only read, the order of the checks and their codes.
 * Does not own: which folder is opened (the `packs:*` handlers), reading the manifest
 * (`read-manifest.ts`), the rules of the mount table (`mounts.ts`) or the contents of the tiles,
 * which only the sandboxed renderer parses.
 * Runs in: Electron main.
 *
 * SECURITY: a pack comes from another person's machine. It is mounted only when every file the manifest lists
 * lies in the pack folder by its real path, has exactly the listed size and begins as its kind does: PMTiles
 * version 3, or the grid file whose content the manifest states. The digests of the manifest are not checked
 * here: hashing gigabytes would hold up the map (M1 plan 3.7 leaves them to the library's indexer).
 */
import { realpath, stat } from 'node:fs/promises';
import {
  err,
  ok,
  type DataError,
  type MapSheet,
  type OverviewManifest,
  type PackManifest,
  type Result,
  type TerrainPatch,
} from '@miltiadis/domain';
import type { PackErrorCode } from '../../ipc-contract/errors.ts';
import { shelfRoots } from './beside-pack.ts';
import { isAsListed, listedFiles } from './listed-files.ts';
import { closeArchives, type PackMounts } from './mounts.ts';
import { isAbsent, openFile, openPackFile, type OpenFile, type PackFile } from './pack-file.ts';
import { openPatches } from './patches.ts';
import { openSheets } from '../sheets/sheets.ts';
import { readAnyManifest, readPackManifest } from './read-manifest.ts';
import { isOverview, type AnyManifest } from './shown-manifest.ts';

/** An opened pack: the answer of `packs:open`. */
export interface OpenedPack {
  /** The segment of `app://bundle/~pack/<mountId>/<file>`. */
  readonly mountId: string;
  readonly manifest: PackManifest;
  /** The better heights that were added to it, in that order. */
  readonly patches: TerrainPatch[];
  /** The map sheets that lie beside it, in the order in which they were added. */
  readonly sheets: MapSheet[];
}

/** The folder with its links resolved, or `null` when there is no folder. */
async function realFolder(folder: string): Promise<string | null> {
  try {
    const real = await realpath(folder);
    return (await stat(real)).isDirectory() ? real : null;
  } catch (error) {
    if (isAbsent(error)) return null;
    throw error;
  }
}

/**
 * Opens one handle for each file the manifest lists, into `archives`, and answers the first fault. The
 * caller closes what `archives` holds, whatever the answer.
 */
async function openArchives(
  realDir: string,
  manifest: AnyManifest,
  openPath: OpenFile,
  archives: Map<string, PackFile>,
): Promise<PackErrorCode | null> {
  for (const layer of listedFiles(manifest)) {
    let archive = archives.get(layer.path);
    if (archive === undefined) {
      const file = await openPackFile(realDir, layer.path, openPath);
      if (!file.ok) return file.error === 'outside' ? 'pack.invalid' : 'pack.file-missing';
      archive = file.value;
      archives.set(layer.path, archive);
    }
    if (archive.bytes !== layer.bytes) return 'pack.size-mismatch';
    if (!(await isAsListed(layer, archive))) {
      return layer.format === 'pmtiles' ? 'pack.not-pmtiles' : 'pack.invalid';
    }
  }
  return null;
}

/** Whether every file that `manifest` lists lies in the pack folder `realDir` and is as listed. */
export async function hasListedFiles(
  realDir: string,
  manifest: AnyManifest,
  openPath: OpenFile,
): Promise<boolean> {
  const archives = new Map<string, PackFile>();
  try {
    return (await openArchives(realDir, manifest, openPath, archives)) === null;
  } finally {
    await closeArchives(archives);
  }
}

/** The code for a manifest that was not read. */
function refusalOf({ code }: DataError): PackErrorCode {
  return code === 'pack.missing' || code === 'pack.newer-schema' || code === 'pack.overview'
    ? code
    : 'pack.invalid';
}

export interface OpenPackOptions {
  /** The folder of the application for what was added to packs which cannot be written. */
  readonly addedFolder: string;
  readonly openPath?: OpenFile | undefined;
  /** It is only drawn beside the open pack (`mounts.ts`); left out, it is that pack. */
  readonly isBeside?: boolean;
}

/**
 * Opens the pack in `folder` and mounts it in `mounts`. A refused pack leaves no handle open and the
 * mounted packs as they were.
 */
export async function openPack(
  folder: string,
  mounts: PackMounts,
  { openPath = openFile, addedFolder, isBeside = false }: OpenPackOptions,
): Promise<Result<OpenedPack, PackErrorCode>> {
  const realDir = await realFolder(folder);
  if (realDir === null) return err('pack.missing');
  const read = await readPackManifest(realDir, openPath);
  if (!read.ok) {
    return err(refusalOf(read.error));
  }
  const manifest = read.value;
  const mountId = manifest.contentHash.slice(0, 16);

  const archives = new Map<string, PackFile>();
  let held = false;
  try {
    const fault = await openArchives(realDir, manifest, openPath, archives);
    if (fault !== null) return err(fault);
    const roots = shelfRoots(realDir, manifest, addedFolder);
    const added = await openPatches(roots, manifest, openPath);
    for (const { path, file } of added) archives.set(path, file);
    const sheets = await openSheets(roots, manifest, openPath);
    for (const { path, file } of sheets) archives.set(path, file);
    held = true;
    const mounted = await mounts.add({ mountId, realDir, archives, isBeside });
    // Refused: another folder holds this id (`mounts.ts`).
    return mounted
      ? ok({
          mountId,
          manifest,
          patches: added.map(({ patch }) => patch),
          sheets: sheets.map(({ sheet }) => sheet),
        })
      : err('pack.invalid');
  } finally {
    if (!held) await closeArchives(archives);
  }
}

/** An opened overview: the answer of `packs:openOverview`. */
export interface OpenedOverview {
  readonly mountId: string;
  readonly manifest: OverviewManifest;
}

/**
 * Opens the overview pack in `folder` with the checks of a pack and mounts it beside the open one. A folder with
 * a terrain pack is refused.
 */
export async function openOverview(
  folder: string,
  mounts: PackMounts,
  openPath: OpenFile = openFile,
): Promise<Result<OpenedOverview, PackErrorCode>> {
  const realDir = await realFolder(folder);
  if (realDir === null) return err('pack.missing');
  const read = await readAnyManifest(realDir, openPath);
  if (!read.ok) return err(refusalOf(read.error));
  const manifest = read.value;
  if (!isOverview(manifest)) return err('pack.invalid');
  const mountId = manifest.contentHash.slice(0, 16);
  const archives = new Map<string, PackFile>();
  let held = false;
  try {
    const fault = await openArchives(realDir, manifest, openPath, archives);
    if (fault !== null) return err(fault);
    held = true;
    const mounted = await mounts.add({ mountId, realDir, archives, isBeside: true });
    return mounted ? ok({ mountId, manifest }) : err('pack.invalid');
  } finally {
    if (!held) await closeArchives(archives);
  }
}
