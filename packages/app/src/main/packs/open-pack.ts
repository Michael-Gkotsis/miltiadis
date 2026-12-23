/**
 * Opens a terrain pack folder: every check, one handle for each archive and the mount
 * (M1 plan 2.5).
 *
 * @remarks
 * Owns: `openPack`, the order of the checks and their codes.
 * Does not own: which folder is opened (the `packs:*` handlers), reading the manifest
 * (`read-manifest.ts`), the rules of the mount table (`mounts.ts`) or the contents of the tiles,
 * which only the sandboxed renderer parses.
 * Runs in: Electron main.
 *
 * SECURITY: a pack comes from another person's machine. It is mounted only when every file the
 * manifest lists lies in the pack folder by its real path, has exactly the listed size and begins as
 * PMTiles version 3. The digests of the manifest are not checked here: hashing gigabytes would hold
 * up the map (M1 plan 3.7 leaves them to the library's indexer).
 */
import { realpath, stat } from 'node:fs/promises';
import { err, ok, type PackManifest, type Result } from '@miltiadis/domain';
import { PM_HEADER_BYTES } from '@miltiadis/domain/pmtiles';
import type { PackErrorCode } from '../../ipc-contract/errors.ts';
import { readAt } from '../protocol/pack-range.ts';
import { closeArchives, type PackMounts } from './mounts.ts';
import { isAbsent, openFile, openPackFile, type OpenFile, type PackFile } from './pack-file.ts';
import { readPackManifest } from './read-manifest.ts';

/** An opened pack: the answer of `packs:open`. */
export interface OpenedPack {
  /** The segment of `app://bundle/~pack/<mountId>/<file>`. */
  readonly mountId: string;
  readonly manifest: PackManifest;
}

/** The first 8 bytes of a PMTiles version 3 archive: `PMTiles` and the version. */
const PMTILES_V3 = [0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 3];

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

async function isPmtiles({ handle, bytes }: PackFile): Promise<boolean> {
  if (bytes < PM_HEADER_BYTES) return false;
  const start = new Uint8Array(PMTILES_V3.length);
  await readAt(handle, start, 0);
  return PMTILES_V3.every((byte, i) => start[i] === byte);
}

/**
 * Opens one handle for each file the layers list, into `archives`, and answers the first fault. The
 * caller closes what `archives` holds, whatever the answer.
 */
async function openArchives(
  realDir: string,
  manifest: PackManifest,
  openPath: OpenFile,
  archives: Map<string, PackFile>,
): Promise<PackErrorCode | null> {
  for (const layer of manifest.layers) {
    let archive = archives.get(layer.path);
    if (archive === undefined) {
      const file = await openPackFile(realDir, layer.path, openPath);
      if (!file.ok) return file.error === 'outside' ? 'pack.invalid' : 'pack.file-missing';
      archive = file.value;
      archives.set(layer.path, archive);
    }
    if (archive.bytes !== layer.bytes) return 'pack.size-mismatch';
    if (!(await isPmtiles(archive))) return 'pack.not-pmtiles';
  }
  return null;
}

/**
 * Opens the pack in `folder` and mounts it in `mounts`. A refused pack leaves no handle open and the
 * mounted packs as they were.
 */
export async function openPack(
  folder: string,
  mounts: PackMounts,
  openPath: OpenFile = openFile,
): Promise<Result<OpenedPack, PackErrorCode>> {
  const realDir = await realFolder(folder);
  if (realDir === null) return err('pack.missing');
  const read = await readPackManifest(realDir, openPath);
  if (!read.ok) {
    const { code } = read.error;
    return err(code === 'pack.missing' || code === 'pack.newer-schema' ? code : 'pack.invalid');
  }
  const manifest = read.value;
  const mountId = manifest.contentHash.slice(0, 16);

  const archives = new Map<string, PackFile>();
  let held = false;
  try {
    const fault = await openArchives(realDir, manifest, openPath, archives);
    if (fault !== null) return err(fault);
    held = true;
    const mounted = await mounts.add({ mountId, realDir, archives });
    // Refused: another folder holds this id (`mounts.ts`).
    return mounted ? ok({ mountId, manifest }) : err('pack.invalid');
  } finally {
    if (!held) await closeArchives(archives);
  }
}
