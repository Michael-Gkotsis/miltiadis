/**
 * The packaged end-to-end application that the journeys drive (M0 plan 10.5, 11.2).
 *
 * @remarks
 * Owns: finding the unpacked folder (`MILTIADIS_E2E_APP`, else
 * `packages/app/out/package/e2e/<linux|win>-unpacked`) and refusing anything that is not the
 * end-to-end flavour. It never builds.
 * Does not own: packaging or the check of a package (`@miltiadis/tools`, `src/release/`, which `app`
 * may not import; the few lines of the archive's header are read here for that reason).
 * Runs in: Node 24 (Playwright's runner).
 *
 * The flavour is read from the build manifest before the launch, because an application with its
 * inspect fuse off cannot say anything to Playwright: the launch would only time out.
 */
import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BuildManifest } from '@miltiadis/domain';

const HOW = 'Build it with `pnpm package:e2e`, or set MILTIADIS_E2E_APP to an unpacked e2e folder.';

/** The text of a file at the root of an ASAR archive. */
function fromArchive(archive: string, name: string): string {
  const file = openSync(archive, 'r');
  try {
    const read = (length: number, position: number): Buffer => {
      const bytes = Buffer.alloc(length);
      readSync(file, bytes, 0, length, position);
      return bytes;
    };
    // Two nested pickles: the size of the header's pickle, then the JSON text with its length.
    const sizes = read(16, 0);
    const header = JSON.parse(read(sizes.readUInt32LE(12), 16).toString('utf8')) as {
      readonly files: Partial<
        Record<string, { readonly size: number; readonly offset?: string | undefined }>
      >;
    };
    const entry = header.files[name];
    if (entry?.offset === undefined) throw new Error(`e2e: ${archive} holds no ${name}`);
    return read(entry.size, 8 + sizes.readUInt32LE(4) + Number(entry.offset)).toString('utf8');
  } finally {
    closeSync(file);
  }
}

/** The executable of the end-to-end application; throws, saying what to run, when there is none. */
export function e2eExecutable(): string {
  const windows = process.platform === 'win32';
  const folder = resolve(
    process.env['MILTIADIS_E2E_APP'] ??
      join(
        import.meta.dirname,
        '../../out/package/e2e',
        windows ? 'win-unpacked' : 'linux-unpacked',
      ),
  );
  const executable = join(folder, windows ? 'Miltiadis.exe' : 'miltiadis');
  if (!existsSync(executable)) throw new Error(`e2e: no application in ${folder}. ${HOW}`);
  const { flavour } = BuildManifest.parse(
    JSON.parse(fromArchive(join(folder, 'resources', 'app.asar'), 'build-manifest.json')),
  );
  if (flavour !== 'e2e') {
    throw new Error(`e2e: ${folder} is the ${flavour} flavour, not the end-to-end one. ${HOW}`);
  }
  return executable;
}
