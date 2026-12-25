/**
 * Which tiles a request reads, and what they are made of (M2 plan 3.8, 4.14).
 *
 * @remarks
 * Owns: the tiles of a box and those beside a line; `packTile`, one word for a tile; `tilesDigest`, the
 * part of the key of a cached layer that changes when a tile does.
 * Does not own: pinning (`../jobs/terrain-jobs.ts`); the numbers of pages (`../cache/page-table.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 */
import {
  abs,
  cellsAtLevel,
  createSha256,
  floor,
  GRID_TILE_CELLS,
  max,
  min,
  tilesAtLevel,
} from '@miltiadis/domain';
import type { OpenGridFile } from '../cache/grid-file-source.ts';
import type { PageMap, TileAddress } from '../cache/page-table.ts';
import { LAYER_KINDS, PLANE, TILE_FLAG, tileKey } from '../gridstore/format.ts';

/** Cells of a level: the first ones and how many. */
export interface CellBox {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}
/** A layer kind and one of its planes. */
export type LayerPlane = readonly [kind: number, plane: number];
/** A tile of a level by its place alone. */
type Place = readonly [col: number, row: number];

/** The tiles that hold cells of the box. */
export function tilesOfBox({ col, row, cols, rows }: CellBox): Place[] {
  const places: Place[] = [];
  for (let y = row >> 9; y <= (row + rows - 1) >> 9; y += 1) {
    for (let x = col >> 9; x <= (col + cols - 1) >> 9; x += 1) places.push([x, y]);
  }
  return places;
}

/**
 * The tiles within a cell of the line between the centres of two cells of a grid of `cols` by `rows`.
 *
 * @remarks
 * In each column (or row) of tiles that the longer axis crosses, the line covers a span of the other axis;
 * the span is taken a cell wider on both sides, for the two cells between which a height is interpolated.
 */
export function tilesOfLine(a: Place, b: Place, [cols, rows]: Place): Place[] {
  const isEast = abs(b[0] - a[0]) >= abs(b[1] - a[1]);
  const along = ([col, row]: Place): number => (isEast ? col : row);
  const across = ([col, row]: Place): number => (isEast ? row : col);
  const [from, to] = along(a) <= along(b) ? [a, b] : [b, a];
  const [start, end] = [along(from), along(to)];
  const slope = (across(to) - across(from)) / max(1, end - start);
  const acrossAt = (x: number): number => across(from) + slope * (min(max(x, start), end) - start);
  const [first, last] = [max(0, start - 1), min(along([cols, rows]) - 1, end + 1)];
  const places: Place[] = [];
  for (let tile = first >> 9; tile <= last >> 9; tile += 1) {
    const one = acrossAt(tile * GRID_TILE_CELLS - 1);
    const two = acrossAt((tile + 1) * GRID_TILE_CELLS);
    const low = max(0, floor(min(one, two)) - 1);
    const high = min(across([cols, rows]) - 1, floor(max(one, two)) + 2);
    for (let other = low >> 9; other <= high >> 9; other += 1) {
      places.push(isEast ? [tile, other] : [other, tile]);
    }
  }
  return places;
}

/** The tile as one word: kind, plane, level, column and row. */
export const packTile = ({ kind, plane, level, col, row }: TileAddress): number =>
  ((kind << 18) | (plane << 17) | (level << 14) | (col << 7) | row) >>> 0;

/** The tile of a word. */
export const unpackTile = (map: PageMap, word: number): TileAddress =>
  map.tile(word >>> 18, (word >>> 17) & 1, (word >>> 14) & 7, (word >>> 7) & 127, word & 127);

/** The tiles of the planes at the places, each once. */
export function tilesOf(
  map: PageMap,
  level: number,
  planes: readonly LayerPlane[],
  places: readonly Place[],
): TileAddress[] {
  const tiles = new Map<number, TileAddress>();
  for (const [kind, plane] of planes) {
    for (const [col, row] of places) {
      const tile = map.tile(kind, plane, level, col, row);
      tiles.set(tile.page, tile);
    }
  }
  return [...tiles.values()].sort((a, b) => a.page - b.page);
}

/**
 * The files that a tile is made of, and its row in the index of each: those that have it, down to the first
 * without a hole.
 */
function storedIn(files: readonly OpenGridFile[], map: PageMap, tile: TileAddress) {
  const rows: { readonly file: OpenGridFile; readonly at: number }[] = [];
  const number = tile.row * tilesAtLevel(map.frame.cols, tile.level) + tile.col;
  const key = tileKey(tile.plane, tile.level, number);
  for (const file of files) {
    if (file.header.layer !== LAYER_KINDS[tile.kind]?.key) continue;
    const at = file.index.keys.indexOf(key);
    if (at < 0) continue;
    rows.push({ file, at });
    if (((file.index.flags[at] ?? 0) & TILE_FLAG.hasNoData) === 0) return { rows, isWhole: true };
  }
  return { rows, isWhole: false };
}

/**
 * A hash of what the tiles hold: page, checksum, rank and the scale of the heights of each. For a tile that no
 * file has it takes those from which it is made.
 */
export function tilesDigest(
  files: readonly OpenGridFile[],
  map: PageMap,
  tiles: readonly TileAddress[],
): Uint8Array {
  const words = new Map<number, readonly number[]>();
  const add = (tile: TileAddress): void => {
    if (words.has(tile.page)) return;
    const { rows: stored, isWhole } = storedIn(files, map, tile);
    const facts = stored.flatMap(({ file, at }) => {
      const rank = file.sourceRanks[file.index.sourceIxs[at] ?? 0] ?? 15;
      // The checksum covers the payload; the rest of a height, and a tile of one value, stand in the index.
      const { crcs, bases, minQs, shifts } = file.index;
      return [crcs[at] ?? 0, rank, bases[at] ?? 0, minQs[at] ?? 0, shifts[at] ?? 0];
    });
    words.set(tile.page, facts.length === 0 ? [0, 0, 0, 0, 0] : facts);
    const native = map.nativeLevel(tile.kind);
    const steps = native - tile.level;
    if (isWhole || steps <= 0) return;
    const span = (at: number, cells: number): [first: number, count: number] => {
      const low = max(0, ((at * GRID_TILE_CELLS) >> steps) - 1);
      const last = cellsAtLevel(cells, native) - 1;
      return [low, min(last, (((at + 1) * GRID_TILE_CELLS) >> steps) + 1) - low + 1];
    };
    const [col, cols] = span(tile.col, map.frame.cols);
    const [row, rows] = span(tile.row, map.frame.rows);
    for (const [x, y] of tilesOfBox({ col, row, cols, rows })) {
      add(map.tile(tile.kind, PLANE.value, native, x, y));
    }
  };
  tiles.forEach(add);
  const rows = [...words].sort(([a], [b]) => a - b);
  const packed = Uint32Array.from(
    rows.flatMap(([page, facts]) => [page, ...facts.map((n) => n >>> 0)]),
  );
  return createSha256().update(new Uint8Array(packed.buffer)).digest();
}
