/**
 * Which slope tiles a view of the map needs (M2 plan 4.11, 8).
 *
 * @remarks
 * Owns: the level at which slopes are drawn and the tiles in view.
 * Does not own: working them out (the terrain service) or drawing them (`slope-layer.ts`).
 * Runs in: Electron renderer.
 */
import type { GridBox } from '../lib/places.ts';

/** Cells on a side of a tile. */
export const TILE_CELLS = 512;
/** Tiles drawn at once: the next coarser level is taken rather than more. */
const MAX_TILES = 24;

export interface SlopeView {
  readonly level: number;
  readonly cellMm: number;
  readonly tiles: readonly { readonly level: number; readonly col: number; readonly row: number }[];
}

/** `nativeLevel` is the finest one with measured heights; a cell is about as large as a pixel, or larger. */
export function slopeViewOf(
  box: GridBox,
  metresPerPixel: number,
  grid: { readonly cellMm: number; readonly nativeLevel: number; readonly levelCount: number },
): SlopeView {
  for (let level = grid.nativeLevel; ; level += 1) {
    const cellMm = grid.cellMm * 2 ** level;
    const side = cellMm * TILE_CELLS;
    const [col0, col1] = [Math.floor(box.west / side), Math.floor(box.east / side)];
    const [row0, row1] = [Math.floor(box.south / side), Math.floor(box.north / side)];
    const count = (col1 - col0 + 1) * (row1 - row0 + 1);
    const isFine = cellMm >= metresPerPixel * 750 && count <= MAX_TILES;
    if (!isFine && level < grid.levelCount - 1) continue;
    const tiles = [];
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) tiles.push({ level, col, row });
    }
    return { level, cellMm, tiles };
  }
}
