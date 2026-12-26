/**
 * Points in other formats than LAS: PLY, PCD, E57 and lines of text. They are written once as LAS, and everything
 * after that reads one format.
 *
 * @remarks
 * Owns: by what each format is known, and the copy.
 * Does not own: the formats (`ply.ts`, `pcd.ts`, `e57.ts`, `text-points.ts`) or what is made of the points
 * (`../from-files/point-files.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DataError } from '@miltiadis/domain';
import { hasRoom } from '../disk-room.ts';
import { withFile } from '../open-file.ts';
import { readE57 } from './e57.ts';
import { LasWriter } from './las-writer.ts';
import { readPcd } from './pcd.ts';
import { readPly } from './ply.ts';
import { isCloudTable, isThirdHeight, pointsInText, readTextPoints } from './text-points.ts';

/** A format of points. */
export type PointFormat = 'ply' | 'pcd' | 'e57' | 'text';

/** The format of points at `path` by its first bytes, or null. Text is known by its ending only. */
export function pointFormatOf(path: string): Exclude<PointFormat, 'text'> | null {
  if (statSync(path, { throwIfNoEntry: false })?.isFile() !== true) return null;
  const bytes = Buffer.alloc(256);
  const file = openSync(path, 'r');
  try {
    readSync(file, bytes, 0, bytes.length, 0);
  } finally {
    closeSync(file);
  }
  const text = bytes.toString('latin1');
  if (/^ply\r?\n/.test(text)) return 'ply';
  if (text.startsWith('ASTM-E57')) return 'e57';
  return /^(?:#[^\n]*\n)*VERSION \S+\s+FIELDS /.test(text) ? 'pcd' : null;
}

/** Whether the file at `path` may hold points as lines of text. */
export const isTextPoints = (path: string): boolean => /\.(?:xyz|txt|pts|xyzrgb|csv)$/i.test(path);

/** The first bytes of a file that say whether it holds points. */
const HEAD_BYTES = 64 * 1024;

/**
 * What the text file at `path` holds: points of which only the place is said, as heights in even rows are, points
 * with colours or classes, or neither.
 */
export function pointsInTextFile(path: string): 'plain' | 'described' | null {
  const file = openSync(path, 'r');
  try {
    const bytes = Buffer.alloc(HEAD_BYTES);
    return pointsInText(bytes.subarray(0, readSync(file, bytes, 0, HEAD_BYTES, 0)));
  } finally {
    closeSync(file);
  }
}

/** Whether the table at `path` is a cloud of points and no list of measured ones. */
export const isCloud = (path: string): Promise<boolean> => withFile(path, isCloudTable);

/** Whether a raster that GDAL makes of the text at `path` holds its heights (`isThirdHeight`). */
export const isHeightTable = (path: string): Promise<boolean> => withFile(path, isThirdHeight);

/**
 * The points at `path` as a LAS file in `workDir`; made once, however often the file is looked at.
 *
 * @returns The path of the copy, or why there is none: `no-map` for a 3D model without points of its own.
 */
export async function lasCopyOf(
  path: string,
  format: PointFormat,
  workDir: string,
): Promise<{ readonly path: string } | 'unreadable' | 'no-map' | 'empty'> {
  const { size, mtimeMs } = statSync(path);
  const key = createHash('sha256')
    .update(JSON.stringify([path, size, mtimeMs]))
    .digest('hex');
  const copy = join(workDir, `points-${key.slice(0, 16)}.las`);
  if (existsSync(copy)) return { path: copy };
  // A record of LAS is 20 bytes; three coordinates take 12 at least, in every format but E57.
  if (!hasRoom(workDir, size * 2)) return 'unreadable';
  const part = `${copy}.part`;
  const writer = new LasWriter(part);
  let isDone = false;
  try {
    let wkt: string | null = null;
    const isPoints = await withFile(path, async (file) => {
      if (format === 'ply') return readPly(file, writer.add);
      if (format === 'pcd') await readPcd(file, writer.add);
      else if (format === 'e57') wkt = await readE57(file, writer.add);
      else await readTextPoints(file, writer.add);
      return true;
    });
    if (!isPoints) return 'no-map';
    if (writer.count === 0) return 'empty';
    writer.finish(wkt);
    isDone = true;
  } catch (error) {
    if (error instanceof DataError || error instanceof RangeError) return 'unreadable';
    throw error;
  } finally {
    writer.close();
    if (isDone) renameSync(part, copy);
    else rmSync(part, { force: true });
  }
  return { path: copy };
}
