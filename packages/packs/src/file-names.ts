/**
 * What the names of map files say: the part that the files of a set share, and which folders are one data set.
 *
 * @remarks
 * Owns: `stemOf`, `isInDataset`, `mainFileOf`.
 * Does not own: which files a planner chose (`from-files/planner-files.ts`) or how they are kept
 * (`steps/originals.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** The name of the file at `path` without the ending that says what it is; `.osm.pbf` is one ending. */
export const stemOf = (path: string): string =>
  basename(path)
    .replace(/\.(?:osm\.pbf|gdb\.zip|shp\.zip)$/i, '')
    .replace(/\.[^.]+$/, '');

/** Whether the folder of the file at `path` is one data set: a geodatabase or a grid of Esri. */
export const isInDataset = (path: string): boolean =>
  /\.gdb$/i.test(dirname(path)) || /\.adf$/i.test(path);

/**
 * What GDAL is given for the folder at `path` when it is one data set, or null for a folder of files. A grid
 * of Esri is named by its head, `hdr.adf`, for a step that wants a file.
 */
export function mainFileOf(path: string): string | null {
  if (/\.gdb$/i.test(path)) return path;
  const head = join(path, 'hdr.adf');
  return existsSync(head) ? head : null;
}
