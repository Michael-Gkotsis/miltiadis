/**
 * The coordinate system that a file with laser points states, and the units of its numbers.
 *
 * @remarks
 * Owns: the way of the system from the file to GDAL, and the units.
 * Does not own: a system that the planner says (`frames.ts`) or where the file keeps its own (`../point-cloud/las.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GdalRunner } from '../gdal/runner.ts';
import type { Las } from '../point-cloud/las.ts';
import { positionOf } from './frames.ts';

/** The tags of a GeoTIFF as a TIFF of one pixel, which GDAL reads the coordinate system from. */
function tiffOf(tags: ReadonlyMap<number, Buffer>): Buffer {
  const long = 4;
  const short = 3;
  const own: [tag: number, type: number, count: number, value: Buffer | number][] = [
    ...[256, 257, 258, 259, 277, 278, 279].map((tag): [number, number, number, number] => [
      ...([tag, short, 1] as const),
      tag === 258 ? 8 : 1,
    ]),
    [262, short, 1, 1],
    [273, long, 1, 8],
  ];
  for (const [tag, bytes] of tags) {
    // 34735 holds numbers of 2 bytes, 34736 of 8, 34737 text.
    const [type, size] = tag === 34_735 ? [short, 2] : tag === 34_736 ? [12, 8] : [2, 1];
    own.push([tag, type, Math.floor(bytes.length / size), bytes]);
  }
  own.sort(([a], [b]) => a - b);
  const head = Buffer.alloc(10 + 2 + own.length * 12 + 4);
  head.write('II*\0', 'latin1');
  // The one pixel lies at byte 8, the list of tags after it.
  head.writeUInt32LE(10, 4);
  head.writeUInt16LE(own.length, 10);
  const values: Buffer[] = [];
  let end = head.length;
  for (const [i, [tag, type, count, value]] of own.entries()) {
    const at = 12 + i * 12;
    head.writeUInt16LE(tag, at);
    head.writeUInt16LE(type, at + 2);
    head.writeUInt32LE(count, at + 4);
    if (typeof value === 'number') head.writeUInt32LE(value, at + 8);
    else if (value.length <= 4) value.copy(head, at + 8);
    else {
      head.writeUInt32LE(end, at + 8);
      values.push(value);
      end += value.length;
    }
  }
  return Buffer.concat([head, ...values]);
}

/** The start of a coordinate system as text. Anything else could name a file or an address to GDAL. */
const IS_WKT =
  /^(?:COMPD_CS|PROJCS|GEOGCS|COMPOUNDCRS|PROJCRS|PROJECTEDCRS|GEOGCRS|BOUNDCRS)\s*[[(]/;

/** The coordinate system that a file with points states; null when it states none. */
export async function systemOf(
  las: Las,
  runner: GdalRunner,
  workDir: string,
): Promise<string | null> {
  if (las.wkt !== null && IS_WKT.test(las.wkt)) return las.wkt;
  if (las.geoTags.size === 0) return null;
  const path = join(workDir, `${randomUUID().slice(0, 8)}.tif`);
  writeFileSync(path, tiffOf(las.geoTags));
  return (await positionOf(path, runner, 'GTiff'))?.crs ?? null;
}

/** Metres for each unit of the coordinates and of the heights. */
export interface Units {
  readonly across: number;
  readonly up: number;
}

const FOOT = 0.3048;

/** The units of the system `wkt`, as GDAL writes it: metres, or feet of any kind. */
export function unitsOf(wkt: string): Units {
  const unit = (text: string): number => (/"[^"]*\b(?:foot|feet)\b[^"]*"/i.test(text) ? FOOT : 1);
  // A system for heights of its own comes last.
  const [across = '', up] = wkt.split(/VERT(?:CRS|ICALCRS|_CS)\[/);
  return { across: unit(across), up: unit(up ?? across) };
}
