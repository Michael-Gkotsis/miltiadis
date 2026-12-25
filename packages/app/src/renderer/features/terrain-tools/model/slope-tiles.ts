/**
 * Which slope tiles a view of the map needs (M2 plan 4.11, 8).
 *
 * @remarks
 * Owns: the level at which slopes are drawn, the tiles in view and the cells round a tile.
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

/** A tile with one cell of its neighbours on each side, so that smooth edges run on from tile to tile. */
export const WIDE_CELLS = TILE_CELLS + 2;
const NONE = 255;

/** `tileAt` gives the bands of the neighbour so many tiles to the east and north; without it, no bands. */
export function withMargin(
  tileAt: (dCol: number, dRow: number) => Uint8Array | undefined,
): Uint8Array {
  const wide = new Uint8Array(WIDE_CELLS * WIDE_CELLS).fill(NONE);
  const last = TILE_CELLS - 1;
  for (const dRow of [-1, 0, 1]) {
    const [west, middle, east] = [tileAt(-1, dRow), tileAt(0, dRow), tileAt(1, dRow)];
    const [from, to] = dRow === 0 ? [0, last] : dRow < 0 ? [last, last] : [0, 0];
    for (let row = from; row <= to; row += 1) {
      const at = (dRow * TILE_CELLS + row + 1) * WIDE_CELLS;
      const start = row * TILE_CELLS;
      if (west !== undefined) wide[at] = west[start + last] ?? NONE;
      if (middle !== undefined) wide.set(middle.subarray(start, start + TILE_CELLS), at + 1);
      if (east !== undefined) wide[at + WIDE_CELLS - 1] = east[start] ?? NONE;
    }
  }
  return wide;
}
