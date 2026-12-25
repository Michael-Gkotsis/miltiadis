/**
 * Terrain for kernel tests: a frame of pinned tiles in a shared memory, without files, cache or pool.
 *
 * @remarks
 * Owns: `putFrame`, which writes tiles and their page words, and the description of a layer.
 * Does not own: how the application gets tiles there (`cache/`).
 * Runs in: Vitest workers and the threads of `kernel:fuzz`; never imported by product code.
 */
import { GRID_TILE_CELLS, max, min } from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import { FIXED_BYTES, SIZES } from '@miltiadis/domain/layout';
import { PAGE, setColumns, sharedTables } from '../cache/page-table.ts';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { NO_PAGE } from '../kernels/ts/pinned-tiles.ts';
import { u16At, u8At } from '../memory/views.ts';

/** One value everywhere, with rectangles of others over it; null where nothing is known. */
export interface PlaneSpec {
  readonly fill: number | null;
  /** West, south, east and north cell, all inside, and the value. */
  readonly spots: readonly (readonly [number, number, number, number, number | null])[];
}

/** Cells row by row from the south-west. */
export interface CellsSpec {
  readonly cols: number;
  readonly cells: readonly (number | null)[];
}

/** A layer: centimetres for the ground, quarter metres above it for the others. */
export type LayerSpec = PlaneSpec | CellsSpec;

/** What `putFrame` writes. */
export interface FrameSpec {
  readonly cols: number;
  readonly rows: number;
  readonly ground: LayerSpec;
  readonly surface?: LayerSpec | null;
  readonly canopy?: LayerSpec | null;
  /** Source ranks of the three layers. */
  readonly ranks?: readonly number[];
}

/** The first page of each layer, `NO_PAGE` for one that is not there. */
export interface FramePages {
  readonly groundPage: number;
  readonly surfacePage: number;
  readonly canopyPage: number;
}

/** What stands for a cell of which nothing is known. */
const UNKNOWN = -0x8000_0000;

/** The values of the tile whose south-west cell is given, `UNKNOWN` outside the frame. */
function tileValues(
  layer: LayerSpec,
  size: Pick<FrameSpec, 'cols' | 'rows'>,
  west: number,
  south: number,
): Int32Array {
  const values = new Int32Array(GRID_TILE_CELLS * GRID_TILE_CELLS).fill(UNKNOWN);
  const width = min(GRID_TILE_CELLS, size.cols - west);
  const height = min(GRID_TILE_CELLS, size.rows - south);
  const paint = (
    from: readonly [col: number, row: number],
    to: readonly [col: number, row: number],
    value: number | null,
  ): void => {
    const [first, last] = [max(from[0], 0), min(to[0] + 1, width)];
    if (last <= first) return;
    for (let row = max(from[1], 0); row < min(to[1] + 1, height); row += 1) {
      values.fill(value ?? UNKNOWN, row * GRID_TILE_CELLS + first, row * GRID_TILE_CELLS + last);
    }
  };
  if ('cells' in layer) {
    for (let row = 0; row < height; row += 1) {
      const from = (south + row) * layer.cols + west;
      for (let col = 0; col < width; col += 1) {
        values[row * GRID_TILE_CELLS + col] = layer.cells[from + col] ?? UNKNOWN;
      }
    }
    return values;
  }
  paint([0, 0], [width, height], layer.fill);
  for (const [left, bottom, right, top, value] of layer.spots) {
    paint([left - west, bottom - south], [right - west, top - south], value);
  }
  return values;
}

/** Whether every cell of the tile whose south-west cell is given has the value of the plane. */
const isEven = (layer: LayerSpec, col: number, row: number): boolean =>
  'spots' in layer &&
  layer.spots.every(
    ([west, south, east, north]) =>
      west >= col + GRID_TILE_CELLS || east < col || south >= row + GRID_TILE_CELLS || north < row,
  );

/** Writes the tiles of `spec` into the pool of `memory` from its first block on. */
export function putFrame(memory: WasmMemory, spec: FrameSpec): FramePages {
  const tables = sharedTables(memory);
  const { cols, rows, ground, surface = null, canopy = null, ranks = [0, 0, 0] } = spec;
  let block = 0;
  const put = (layer: LayerSpec | null, kind: number): number => {
    if (layer === null) return NO_PAGE;
    const first = 2 * kind * SIZES.tilesPerPlane;
    const cellBytes = kind === 0 ? 2 : 1;
    const none = cellBytes === 2 ? 0xffff : 0xff;
    let page = first;
    for (let south = 0; south < rows; south += GRID_TILE_CELLS) {
      for (let west = 0; west < cols; west += GRID_TILE_CELLS) {
        const isConstant = isEven(layer, west, south);
        const values = isConstant
          ? Int32Array.of('fill' in layer ? (layer.fill ?? UNKNOWN) : UNKNOWN)
          : tileValues(layer, spec, west, south);
        let [least, most] = [Infinity, -Infinity];
        for (const value of values) {
          if (value === UNKNOWN) continue;
          if (value < least) least = value;
          if (value > most) most = value;
        }
        const base = kind === 0 && most >= least ? least : 0;
        let shift = 0;
        while (most - base > (none - 1) << shift) shift += 1;
        const q = (value: number): number =>
          value === UNKNOWN ? none : divFloor(value - base, 1 << shift);
        setColumns(tables, page, {
          base,
          shift,
          minQ: 0,
          maxQ: none,
          crc: 0,
          flags: 0,
          sourceRank: ranks[kind] ?? 0,
          codec: 0,
        });
        if (isConstant) {
          tables.pageWords[page] = PAGE.constant | q(values[0] ?? UNKNOWN);
        } else {
          const offset = FIXED_BYTES + block * SIZES.poolBlockBytes;
          const cells =
            cellBytes === 2
              ? u16At(memory, offset, values.length)
              : u8At(memory, offset, values.length);
          for (let i = 0; i < values.length; i += 1) cells[i] = q(values[i] ?? UNKNOWN);
          tables.pageWords[page] = PAGE.resident | (2 * block);
          block += 1;
        }
        page += 1;
      }
    }
    return first;
  };
  return { groundPage: put(ground, 0), surfacePage: put(surface, 1), canopyPage: put(canopy, 2) };
}
