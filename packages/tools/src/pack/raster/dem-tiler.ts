/**
 * The raster tiler of the display elevation: one warped Float32 raster of a zoom cut into 512-pixel
 * Terrarium PNG tiles (M1 plan 3.4, 3.5, 4.9).
 *
 * @remarks
 * Owns: reading the raw raster block by block and adding its tiles to the archive in tile-id order.
 * Does not own: the warp that makes the raster (`../steps/elevation.ts`), the encoding
 * (`terrarium.ts`), the PNG (`png.ts`) or the container (`../../pmtiles/writer.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: the raw raster is `256 * 2` pixels per tile each way, little-endian Float32 metres, row after
 * row from the north edge (the ENVI format of GDAL).
 *
 * Memory holds one tile at a time, whatever the size of the zoom.
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { endianness } from 'node:os';
import { DataError, InvariantError, type DeflatePort } from '@miltiadis/domain';
import { tileIdFromZxy } from '@miltiadis/domain/pmtiles';
import type { PmtilesWriter } from '../../pmtiles/writer.ts';
import { ELEVATION_TILE_PX } from '../read-archive.ts';
import type { TileRange } from './mercator.ts';
import { encodePng } from './png.ts';
import { encodeTerrarium } from './terrarium.ts';

const SIDE = ELEVATION_TILE_PX;

/** The tiles of a range in ascending tile id. */
export function inTileIdOrder(range: TileRange): { id: number; x: number; y: number }[] {
  const tiles = [];
  for (let y = range.minY; y <= range.maxY; y += 1) {
    for (let x = range.minX; x <= range.maxX; x += 1) {
      tiles.push({ id: tileIdFromZxy(range.z, x, y), x, y });
    }
  }
  return tiles.sort((a, b) => a.id - b.id);
}

/**
 * Cuts the raster at `path`, which covers `range` exactly, into tiles and adds them to `writer`. Zooms
 * are added in ascending order.
 *
 * @throws DataError `pack.raster-size` when the file is not the raster of the range.
 */
export async function tileElevation(
  path: string,
  range: TileRange,
  demStepInv: number,
  writer: PmtilesWriter,
  deflate: DeflatePort,
): Promise<void> {
  // The raster is read as it is stored, and GDAL stores it in the order of the machine.
  if (endianness() !== 'LE') throw new InvariantError('pack.big-endian');
  const columns = range.maxX - range.minX + 1;
  const rows = range.maxY - range.minY + 1;
  const stride = columns * SIDE * 4;
  const file = openSync(path, 'r');
  try {
    const expected = stride * rows * SIDE;
    if (fstatSync(file).size !== expected) {
      const message = `the warped raster of zoom ${String(range.z)} has the wrong size`;
      throw new DataError('pack.raster-size', {}, { message });
    }
    const heights = new Float32Array(SIDE * SIDE);
    const bytes = new Uint8Array(heights.buffer);
    const rgb = new Uint8Array(SIDE * SIDE * 3);
    for (const { id, x, y } of inTileIdOrder(range)) {
      const left = (x - range.minX) * SIDE * 4;
      const top = (y - range.minY) * SIDE;
      for (let row = 0; row < SIDE; row += 1) {
        const at = (top + row) * stride + left;
        const read = readSync(file, bytes, row * SIDE * 4, SIDE * 4, at);
        if (read !== SIDE * 4) throw new InvariantError('pack.raster-short', { data: { at } });
      }
      encodeTerrarium(heights, demStepInv, rgb);
      writer.add(id, await encodePng({ width: SIDE, height: SIDE, rgb }, deflate));
    }
  } finally {
    closeSync(file);
  }
}
