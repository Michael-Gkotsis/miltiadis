/**
 * Unpacks a zipped terrain pack into the application's own library folder (M2 plan 1.6; ADR-0057).
 *
 * @remarks
 * Owns: finding the one pack of a zip, which of its files are taken, the free space, the temporary
 * folder, checking the digests of the map archives while the bytes are written (a grid file has none in the
 * manifest and is held to the CRC-32 of the zip), and the final name.
 * Does not own: reading a zip (`../storage/zip.ts`), opening the pack that results (`open-pack.ts`) or
 * whether the library holds it already under another name (the `packs:*` handlers).
 * Runs in: Electron main.
 *
 * SECURITY: only names that the pack format knows are written, below a folder that this module makes;
 * what else a zip holds is left out. The sizes come from the manifest, and a file that is larger or
 * smaller refuses the zip before anything is unpacked.
 *
 * INVARIANT: a folder named `*.tpack` appears only when all of it is on the disk and checked. After a
 * refusal, a cancel or a full disk the temporary folder is gone; one that a crash left behind is removed
 * by the next unpacking.
 */
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  rename,
  rm,
  statfs,
  type FileHandle,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  err,
  ok,
  PACK_MANIFEST_MAX_BYTES,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import type { PackErrorCode, ZipErrorCode } from '../../ipc-contract/errors.ts';
import { listZip, readEntry, ZipEntryError, type ZipEntry } from '../storage/zip.ts';
import { listedFiles } from './listed-files.ts';
import { isOverview, parseAnyManifest, type AnyManifest } from './shown-manifest.ts';

/** Why a zip was not unpacked. `cancelled` is the person's own wish. */
export type UnpackFault = PackErrorCode | ZipErrorCode | 'cancelled';

/** What a zip holds, known before a byte of it is unpacked. */
export interface ZippedPack {
  readonly manifest: AnyManifest;
  /** Of all files that will be written. */
  readonly bytes: number;
  /** Writes the pack below `library` and gives its folder. */
  readonly unpack: (
    library: string,
    progress: (doneBytes: number) => void,
    signal: AbortSignal,
  ) => Promise<Result<string, UnpackFault>>;
}

const MANIFEST = 'manifest.json';
/** What a pack holds beside the files of its manifest (`docs/formats/terrain-pack-v1.md`). */
const EXTRAS = /^(?:datacard\.md|build-report\.json|licences\/[^/]{1,120}\.txt)$/;
const MAX_EXTRA_BYTES = 4 * 1024 * 1024;
const MAX_EXTRAS = 64;
/** Left free for the catalogue and the system. */
const SPARE_BYTES = 256 * 1024 * 1024;
const TEMPORARY = '.unpacking-';

/** The folder of the zip in which the pack lies, with its `/`: the root, or one `*.tpack` folder. */
function findPack(
  entries: readonly ZipEntry[],
): Result<string, 'zip.no-pack' | 'zip.several-packs'> {
  const folders = entries
    .filter(({ name }) => /^(?:[^/]+\.tpack\/)?manifest\.json$/i.test(name))
    .map(({ name }) => name.slice(0, -MANIFEST.length));
  const [folder] = folders;
  if (folder === undefined) return err('zip.no-pack');
  return folders.length === 1 ? ok(folder) : err('zip.several-packs');
}

/** The files that a pack kept; an overview keeps none. */
const originalsOf = (manifest: AnyManifest): PackManifest['originals'] =>
  isOverview(manifest) ? [] : manifest.originals;

/**
 * A name that every system takes for a folder, from the name and the content of the pack. The content hash
 * leaves the kept files out, so the name tells the same pack with and without them apart.
 */
export function folderNameOf(manifest: AnyManifest): string {
  const kept = originalsOf(manifest).length > 0 ? '-files' : '';
  return `${plainName(manifest.name)}-${manifest.contentHash.slice(0, 16)}${kept}.tpack`;
}

/** The letters and digits of `name`, as a part of the name of a folder. */
export const plainName = (name: string): string =>
  name
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
    // Half of a character that takes two units is no name.
    .toWellFormed();

const isFull = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && ['ENOSPC', 'EDQUOT'].includes(String(error.code));

async function manifestOf(handle: FileHandle, entry: ZipEntry): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for await (const part of readEntry(handle, entry, new AbortController().signal)) parts.push(part);
  return Buffer.concat(parts);
}

/** Reads what the zip behind `handle` holds. The caller closes the handle after unpacking. */
export async function readZippedPack(
  handle: FileHandle,
  fileBytes: number,
): Promise<Result<ZippedPack, UnpackFault>> {
  const listed = await listZip(handle, fileBytes);
  if (!listed.ok) return err(listed.error === 'unsafe' ? 'zip.unsafe' : 'zip.damaged');
  const found = findPack(listed.value);
  if (!found.ok) return found;
  const entries = new Map(
    listed.value
      .filter(({ name }) => name.startsWith(found.value))
      .map((entry) => [entry.name.slice(found.value.length), entry]),
  );
  const own = entries.get(MANIFEST);
  if (own === undefined) return err('zip.no-pack');
  if (own.bytes > PACK_MANIFEST_MAX_BYTES) return err('pack.invalid');
  let text: Uint8Array;
  try {
    text = await manifestOf(handle, own);
  } catch (error) {
    if (error instanceof ZipEntryError) return err('zip.damaged');
    throw error;
  }
  const parsed = parseAnyManifest(text);
  if (!parsed.ok) {
    return err(parsed.error.code === 'pack.newer-schema' ? 'pack.newer-schema' : 'pack.invalid');
  }
  const manifest = parsed.value;

  /** What is written: the path in the pack, its entry and the digest that the manifest states. */
  const wanted: { path: string; entry: ZipEntry; sha256: string | null }[] = [];
  const paths = new Set<string>();
  const originals = originalsOf(manifest).map((file) => ({ ...file, fileSha256: file.sha256 }));
  for (const { path, bytes, fileSha256 } of [...listedFiles(manifest), ...originals]) {
    const entry = entries.get(path);
    if (entry === undefined) return err('pack.file-missing');
    if (entry.bytes !== bytes) return err('pack.size-mismatch');
    if (paths.has(path)) continue;
    paths.add(path);
    wanted.push({ path, entry, sha256: fileSha256 });
  }
  const extras = [...entries]
    .filter(([path, { bytes }]) => EXTRAS.test(path) && bytes <= MAX_EXTRA_BYTES)
    .slice(0, MAX_EXTRAS);
  for (const [path, entry] of extras) wanted.push({ path, entry, sha256: null });
  wanted.push({ path: MANIFEST, entry: own, sha256: null });
  const total = wanted.reduce((sum, { entry }) => sum + entry.bytes, 0);

  async function write(
    folder: string,
    progress: (doneBytes: number) => void,
    signal: AbortSignal,
  ): Promise<Result<void, UnpackFault>> {
    let done = 0;
    for (const { path, entry, sha256 } of wanted) {
      const target = join(folder, path);
      await mkdir(dirname(target), { recursive: true });
      const file = await open(target, 'wx');
      try {
        const digest = createHash('sha256');
        for await (const chunk of readEntry(handle, entry, signal)) {
          signal.throwIfAborted();
          digest.update(chunk);
          await file.writeFile(chunk);
          done += chunk.length;
          progress(done);
        }
        if (sha256 !== null && digest.digest('hex') !== sha256) return err('zip.damaged');
        await file.sync();
      } finally {
        await file.close();
      }
    }
    return ok(undefined);
  }

  return ok({
    manifest,
    bytes: total,
    async unpack(library, progress, signal) {
      const folder = join(library, folderNameOf(manifest));
      let temporary: string | null = null;
      try {
        await mkdir(library, { recursive: true });
        for (const name of await readdir(library)) {
          if (name === folderNameOf(manifest)) return ok(folder);
          // One pack is unpacked at a time, so this is what a crash left behind.
          if (name.startsWith(TEMPORARY)) await rm(join(library, name), { recursive: true });
        }
        const { bavail, bsize } = await statfs(library);
        if (bavail * bsize < total + SPARE_BYTES) return err('zip.no-space');
        temporary = await mkdtemp(join(library, TEMPORARY));
        const written = await write(temporary, progress, signal);
        if (!written.ok) return written;
        signal.throwIfAborted();
        await rename(temporary, folder);
        temporary = null;
        return ok(folder);
      } catch (error) {
        if (signal.aborted) return err('cancelled');
        if (error instanceof ZipEntryError) return err('zip.damaged');
        if (isFull(error)) return err('zip.no-space');
        throw error;
      } finally {
        if (temporary !== null) await rm(temporary, { recursive: true, force: true });
      }
    },
  });
}
