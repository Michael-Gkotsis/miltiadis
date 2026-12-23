/**
 * The imagery packer: the XYZ folder of `gdal raster tile` put into one archive in tile-id order
 * (M1 plan 3.4, 4.9).
 *
 * @remarks
 * Owns: finding the tiles of the folder and adding them in order.
 * Does not own: cutting the tiles (`../steps/imagery.ts`) or the container (`../../pmtiles/writer.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tileIdFromZxy } from '@miltiadis/domain/pmtiles';
import type { PmtilesWriter } from '../../pmtiles/writer.ts';

/** A tile file of the folder. */
export interface TileFile {
  readonly id: number;
  readonly path: string;
}

/** The names in a folder that are whole numbers, with `suffix` taken off. */
function numbered(folder: string, suffix: string): { n: number; name: string }[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(suffix))
    .map((name) => ({ n: Number(name.slice(0, name.length - suffix.length)), name }))
    .filter(({ n }) => Number.isInteger(n) && n >= 0);
}

/** The tiles `<z>/<x>/<y>.<extension>` of `folder`, in ascending tile id. */
export function tileFiles(folder: string, extension: string): TileFile[] {
  const tiles: TileFile[] = [];
  for (const z of numbered(folder, '')) {
    for (const x of numbered(join(folder, z.name), '')) {
      for (const y of numbered(join(folder, z.name, x.name), `.${extension}`)) {
        const path = join(folder, z.name, x.name, y.name);
        tiles.push({ id: tileIdFromZxy(z.n, x.n, y.n), path });
      }
    }
  }
  return tiles.sort((a, b) => a.id - b.id);
}

/** Adds every tile of `tiles` to `writer`, as the bytes of its file. */
export function packTiles(tiles: readonly TileFile[], writer: PmtilesWriter): void {
  for (const { id, path } of tiles) writer.add(id, readFileSync(path));
}
