/**
 * The GDAL that ships beside the application, as the packaging takes it and the release check reads it
 * back (M2 plan 1.6; `ci/gdal-app/README.md`).
 *
 * @remarks
 * Owns: finding or building the set of a system, the list of its files with their SHA-256 that goes into
 * the archive (`gdal-files.json`), and the comparison of a packaged set with that list.
 * Does not own: how the set is built (`ci/gdal-app/build.sh`) or the check before a start
 * (`packages/app/src/main/pack-builder/`).
 * Runs in: Node 24 and 26 only. A set that is not built yet takes about an hour, on Linux only.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PackageSystem } from './package.ts';

/** The folder of the set beside the archive, and the list inside it. */
export const GDAL_FOLDER = 'gdal';
export const GDAL_LIST = 'gdal-files.json';

/** The mark of a finished build is no part of the set. */
const MARK = '.complete';

/** The folder of the set for `system`, built first when this machine has none. */
export function gdalSet(root: string, system: PackageSystem): string {
  const script = join(root, 'ci', 'gdal-app', 'build.sh');
  const built = spawnSync('bash', [script, system === 'win32' ? 'windows' : 'linux'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const folder = built.stdout.trim().split('\n').at(-1);
  if (built.status !== 0 || folder === undefined || folder === '') {
    throw new Error('package: the GDAL of the application could not be built (ci/gdal-app)');
  }
  return folder;
}

/** The SHA-256 of every file of the set in `folder`, by its path with forward slashes. */
export function gdalDigests(folder: string): Record<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && entry.name !== MARK)
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Object.fromEntries(
    files.map((file) => [
      file.slice(folder.length + 1).replaceAll('\\', '/'),
      createHash('sha256').update(readFileSync(file)).digest('hex'),
    ]),
  );
}

/** The text of `gdal-files.json` for the set in `folder`. */
export const gdalListText = (folder: string): string =>
  `${JSON.stringify(gdalDigests(folder), null, 2)}\n`;

/** Where the set in `folder` differs from `listText`; empty when it does not. */
export function gdalProblems(folder: string, listText: string): string[] {
  const listed = JSON.parse(listText) as Record<string, string>;
  const found = gdalDigests(folder);
  return [...new Set([...Object.keys(listed), ...Object.keys(found)])]
    .filter((name) => listed[name] !== found[name])
    .map((name) => `resources/${GDAL_FOLDER}/${name}: not as ${GDAL_LIST} says`);
}
