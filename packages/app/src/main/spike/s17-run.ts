/**
 * Spike S-17, the part inside the application: `kernels.wasm` is read from the ASAR archive and no
 * copy of it is written anywhere (M0 plan 10.4, 11.1).
 *
 * @remarks
 * Owns: the read through `fs`, the search of the temporary folder for copies, the control that shows
 * the search can see one, and the measurements.
 * Does not own: building and packaging the spike application, the temporary folder it starts with,
 * reading its fuses back or comparing the digest with the built module (`@miltiadis/tools`).
 * Runs in: Electron main, in a build made with `--mode spike` only.
 *
 * Electron serves `readFile` (and, in Electron 45, `open`) from inside an archive. Loading a file as a
 * native library is what still copies it out, to the temporary folder. The control does that once with
 * the kernel module, which then fails to load, so a search that finds nothing is known to be able to
 * find a copy.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageResult } from './run-spike.ts';

/** Asks the system to load `file` as a native library; Electron copies it out of the archive first. */
function forceExtraction(file: string): void {
  try {
    process.dlopen({ exports: {} }, file);
  } catch {
    // a Wasm module is not a native library; the copy is made before the system refuses it
  }
}

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** How many files under `folder` hold exactly the bytes with this size and digest. */
async function copiesUnder(folder: string, size: number, sha256: string): Promise<number> {
  let copies = 0;
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    if ((await stat(file)).size === size && digest(await readFile(file)) === sha256) copies += 1;
  }
  return copies;
}

/**
 * Runs the spike.
 *
 * @param file - `kernels.wasm` inside the archive.
 * @param appPath - `app.getAppPath()`: the archive in a packaged application.
 * @param temporary - The temporary folder of the process, empty of kernel modules at start.
 */
export async function runS17(
  file: string,
  appPath: string,
  temporary: string,
): Promise<PageResult> {
  const bytes = await readFile(file);
  const sha256 = digest(bytes);
  const copiesAfterRead = await copiesUnder(temporary, bytes.length, sha256);
  forceExtraction(file);
  const copiesAfterControl = await copiesUnder(temporary, bytes.length, sha256);

  const inArchive = appPath.endsWith('app.asar');
  const unpackedFolder = await stat(`${appPath}.unpacked`).then(
    () => true,
    () => false,
  );
  const isWasm = bytes.subarray(0, 4).equals(Buffer.from([0, 0x61, 0x73, 0x6d]));
  const pass =
    inArchive && !unpackedFolder && isWasm && copiesAfterRead === 0 && copiesAfterControl > 0;
  return {
    outcome: pass ? 'pass' : 'fail',
    measured: {
      inArchive,
      unpackedFolder,
      kernelsBytes: bytes.length,
      kernelsSha256: sha256,
      copiesAfterRead,
      copiesAfterDlopenControl: copiesAfterControl,
    },
    note: pass
      ? 'kernels.wasm read from app.asar with readFile: no copy in the temporary folder, and the dlopen control made one.'
      : 'kernels.wasm was not read from the archive without extraction; see the measurements.',
  };
}
