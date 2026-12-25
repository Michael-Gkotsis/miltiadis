/**
 * The analysis grid of a terrain pack: levels of square cells cut into tiles, on the frame of the pack
 * (M2 plan 3.1, 3.2).
 *
 * @remarks
 * Owns: `GridFrame`, how many cells, tiles and levels it has, the number of a tile, and the frame hash.
 * Does not own: the rectangle on the ground (`pack-frame.ts`), the files that hold the tiles (the grid
 * store in `@miltiadis/terrain`) or the schema that stores the frame (`../schemas/pack-manifest-v3.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: column 0 and row 0 are the south-west cell; columns grow east and rows grow north. A cell of
 * level L is `cellMm` times 2 to the power L on each side, and its height applies at its centre.
 *
 * INVARIANT: the origin of a `PackFrame` is a multiple of 512 m, so it lies on a whole cell of every size
 * of the ladder, 0.125 m to 64 m.
 *
 * DETERMINISM: whole numbers only. Test: `grid-frame.test.ts`.
 */
import { toHex } from '../bytes/hex.ts';
import { ceil } from '../det-math/exact.ts';
import { sha256 } from '../hash/sha256.ts';
import type { GRID_CELL_LADDER_MM } from '../schemas/pack-manifest-v3.ts';
import type { PackFrame } from './pack-frame.ts';

/** Cells on each side of a tile, at every level. */
export const GRID_TILE_CELLS = 512;

/** The levels, tiles and cells of a pack's analysis grid. */
export interface GridFrame {
  readonly utmZone: number;
  readonly hemisphere: 'N' | 'S';
  /** The south-west corner, in millimetres. */
  readonly originEastingMm: number;
  readonly originNorthingMm: number;
  /** Side of a cell of level 0; one of `GRID_CELL_LADDER_MM`. */
  readonly cellMm: number;
  /** Cells of level 0 from west to east and from south to north. */
  readonly cols: number;
  readonly rows: number;
  readonly levelCount: number;
}

/** A side of `cells` cells of level 0, in cells of `level`. */
export const cellsAtLevel = (cells: number, level: number): number => ceil(cells / (1 << level));

/** A side of `cells` cells of level 0, in tiles of `level`. */
export const tilesAtLevel = (cells: number, level: number): number =>
  ceil(cellsAtLevel(cells, level) / GRID_TILE_CELLS);

/** How many levels a grid of `cols` by `rows` cells has: up to the first that fits one tile. */
export function levelCountOf(cols: number, rows: number): number {
  let level = 0;
  while (tilesAtLevel(cols, level) > 1 || tilesAtLevel(rows, level) > 1) level += 1;
  return level + 1;
}

/** The tiles of one plane over all levels. */
export function tileCountOf(frame: GridFrame): number {
  let count = 0;
  for (let level = 0; level < frame.levelCount; level += 1) {
    count += tilesAtLevel(frame.cols, level) * tilesAtLevel(frame.rows, level);
  }
  return count;
}

/** The analysis grid with cells of `cellMm` on the frame of a pack. */
export function gridFrameOf(
  frame: PackFrame,
  cellMm: (typeof GRID_CELL_LADDER_MM)[number],
): GridFrame {
  const cols = (frame.widthM * 1000) / cellMm;
  const rows = (frame.heightM * 1000) / cellMm;
  return {
    utmZone: frame.utmZone,
    hemisphere: frame.hemisphere,
    originEastingMm: frame.originEastingM * 1000,
    originNorthingMm: frame.originNorthingM * 1000,
    cellMm,
    cols,
    rows,
    levelCount: levelCountOf(cols, rows),
  };
}

/** The zone and hemisphere as one 16-bit number, as a grid file holds them. */
export const zoneWord = (frame: Pick<GridFrame, 'utmZone' | 'hemisphere'>): number =>
  frame.utmZone + (frame.hemisphere === 'S' ? 0x8000 : 0);

/**
 * The frame hash: equal in every grid file of a pack and of its patches.
 *
 * @remarks
 * SHA-256 over bytes 11 to 27 and 32 to 47 of the file header, little-endian: the level count, the tile
 * size, the zone, the cell, the columns and rows, and the origin.
 */
export function frameHashOf(frame: GridFrame): string {
  const view = new DataView(new ArrayBuffer(33));
  view.setUint8(0, frame.levelCount);
  view.setUint16(1, GRID_TILE_CELLS, true);
  view.setUint16(3, zoneWord(frame), true);
  view.setUint32(5, frame.cellMm, true);
  view.setUint32(9, frame.cols, true);
  view.setUint32(13, frame.rows, true);
  view.setBigInt64(17, BigInt(frame.originEastingMm), true);
  view.setBigInt64(25, BigInt(frame.originNorthingMm), true);
  return toHex(sha256(new Uint8Array(view.buffer)));
}
