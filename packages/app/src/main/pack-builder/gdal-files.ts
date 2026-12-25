/**
 * The GDAL programs that ship beside the application: that they are the ones of this build
 * (M2 plan 11; `ci/gdal-app/README.md`).
 *
 * @remarks
 * Owns: `checkGdalFiles`, the comparison of a folder with the list inside the archive.
 * Does not own: making the list (`packages/tools/src/release/gdal-set.ts`) or starting a program.
 * Runs in: Electron main.
 *
 * SECURITY: the integrity check of Electron covers the archive and what lies in it, so also the list, but
 * not the programs beside it. A program or library that differs, and one that is not on the list, is
 * reported, and then nothing is started. GEOS is the exception that its licence asks for (LGPL-2.1,
 * section 6): a user may put their own build in its place.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod/mini';

const FileList = z.record(z.string(), z.string().check(z.regex(/^[0-9a-f]{64}$/)));

/** The library that a user may replace, on both systems. */
const REPLACEABLE = /^libgeos_c\.(?:so\.\d+|dll)$/;

async function digestOf(file: string): Promise<string> {
  const hash = createHash('sha256');
  // SAFETY: a stream without an encoding gives buffers.
  for await (const part of createReadStream(file)) hash.update(part as Buffer);
  return hash.digest('hex');
}

/** Whether `folder` holds the files of `listText` and no others. */
export async function checkGdalFiles(folder: string, listText: string): Promise<boolean> {
  const listed = FileList.parse(JSON.parse(listText));
  const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => []);
  const found = entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .map((path) => path.replaceAll('\\', '/'));
  if (found.length !== Object.keys(listed).length) return false;
  for (const path of found) {
    const wanted = listed[path];
    if (wanted === undefined) return false;
    if (REPLACEABLE.test(path)) continue;
    if ((await digestOf(join(folder, path))) !== wanted) return false;
  }
  return true;
}
