/**
 * `pack synth-grid`: the grid files of a made-up area of any size, straight from whole numbers and
 * without GDAL (`T-synth-20k` when it is 20,480 cells wide; M2 plan 10.1).
 *
 * @remarks
 * Owns: the surface, its trees and houses, and its holes.
 * Does not own: writing tiles (`write-layer.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The surface is midpoint displacement: a lattice of random heights 8,192 m apart, halved again and
 * again, where each new point is the mean of its neighbours plus a random step that shrinks with the
 * lattice. Every random number is a hash of the seed and the point, so a tile is made without the rest.
 *
 * UNITS: cells of 1 m; heights in centimetres, heights above ground in quarter metres.
 *
 * DETERMINISM: integers only. The content hashes are the check: the same seed and size give the same.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { GRID_TILE_CELLS, gridFrameOf, packFrameOf, type GridFrame } from '@miltiadis/domain';
import { heightTile, NO_ABOVE_GROUND, NO_HEIGHT_CM } from '@miltiadis/terrain';
import {
  builtGridKernels,
  writeGridLayer,
  type GridLayerFile,
  type NativeTile,
} from '@miltiadis/packs';

const N = GRID_TILE_CELLS;

/** Spacing of the first lattice, a power of two. */
const COARSEST = 8192;

/** A random whole number of 32 bits that belongs to a seed, a purpose and a point. */
function hashOf(seed: number, purpose: number, x: number, y: number): number {
  let h = Math.imul(seed ^ 0x9e37_79b9, 0x85eb_ca6b) ^ purpose;
  h = Math.imul(h ^ x, 0xc2b2_ae35);
  h = Math.imul(h ^ (h >>> 15) ^ y, 0x27d4_eb2f);
  h = Math.imul(h ^ (h >>> 13), 0x1656_67b1);
  return (h ^ (h >>> 16)) >>> 0;
}

/** From `-most` to `most`. */
const step = (h: number, most: number): number => (h % (2 * most + 1)) - most;

/**
 * The displaced surface at the cells of the tile at `col0`, `row0`. `mostAt` is the largest step at a
 * lattice of the given spacing.
 */
function displaced(
  seed: number,
  purpose: number,
  col0: number,
  row0: number,
  finest: number,
  mostAt: (spacing: number) => number,
): (col: number, row: number) => number {
  // The lattice around the tile, one point wider than it on the far sides.
  let spacing = COARSEST;
  let [x0, y0] = [Math.floor(col0 / spacing), Math.floor(row0 / spacing)];
  let side = 2;
  let points = new Int32Array(4);
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = [x0 + (i & 1), y0 + (i >> 1)];
    points[i] = step(hashOf(seed, purpose, x * spacing, y * spacing), mostAt(spacing));
  }
  while (spacing > finest) {
    const half = spacing >> 1;
    const [nx0, ny0] = [Math.floor(col0 / half), Math.floor(row0 / half)];
    const wide = Math.floor((col0 + N - 1) / half) - nx0 + 2;
    const next = new Int32Array(wide * wide);
    const most = mostAt(half);
    for (let j = 0; j < wide; j += 1) {
      for (let i = 0; i < wide; i += 1) {
        const [x, y] = [nx0 + i, ny0 + j];
        const [px, py] = [(x >> 1) - x0, (y >> 1) - y0];
        const at = py * side + px;
        const [dx, dy] = [x & 1, (y & 1) * side];
        const a = points[at] ?? 0;
        if ((x & 1) === 0 && (y & 1) === 0) {
          next[j * wide + i] = a;
          continue;
        }
        const sum =
          a + (points[at + dx] ?? 0) + (points[at + dy] ?? 0) + (points[at + dx + dy] ?? 0);
        next[j * wide + i] = (sum >> 2) + step(hashOf(seed, purpose, x * half, y * half), most);
      }
    }
    [points, side, x0, y0, spacing] = [next, wide, nx0, ny0, half];
  }
  const [grid, width, west, south] = [points, side, x0, y0];
  return (col, row) =>
    grid[(Math.floor(row / finest) - south) * width + Math.floor(col / finest) - west] ?? 0;
}

/** Whether a cell lies in one of the blocks of 64 by 64 cells without data, one in a hundred. */
const isHole = (seed: number, col: number, row: number): boolean =>
  hashOf(seed, 3, col >> 6, row >> 6) % 100 === 0;

function eachCell(col0: number, row0: number, make: (col: number, row: number) => number) {
  return Int32Array.from({ length: N * N }, (_, at) =>
    make(col0 + (at % N), row0 + ((at / N) | 0)),
  );
}

/** Heights around 500 m, rougher where the lattice is wide. */
const elevation =
  (seed: number): NativeTile =>
  (col0, row0) => {
    const ground = displaced(seed, 1, col0, row0, 1, (spacing) => 2 + spacing * 3);
    return heightTile(
      eachCell(col0, row0, (col, row) =>
        isHole(seed, col, row) ? NO_HEIGHT_CM : 50_000 + ground(col, row),
      ),
    );
  };

/** Woods of trees from 4 to 20 m, in stands a few hundred metres wide. */
const canopy =
  (seed: number): NativeTile =>
  (col0, row0) => {
    const stands = displaced(seed, 2, col0, row0, 8, (spacing) => Math.min(spacing, 512));
    const cells = eachCell(col0, row0, (col, row) => {
      if (isHole(seed, col, row)) return NO_ABOVE_GROUND;
      return stands(col, row) > 200 ? 16 + (hashOf(seed, 4, col >> 2, row >> 2) & 63) : 0;
    });
    return { cells: Uint8Array.from(cells), base: 0, shift: 0 };
  };

/** The trees, and houses of 12 by 12 cells in some of the open ground. */
const surface =
  (seed: number): NativeTile =>
  (col0, row0) => {
    const { cells, base, shift } = canopy(seed)(col0, row0);
    const both = eachCell(col0, row0, (col, row) => {
      const trees = cells[(row - row0) * N + col - col0] ?? 0;
      const isHouse =
        trees === 0 &&
        (col & 31) < 12 &&
        (row & 31) < 12 &&
        hashOf(seed, 5, col >> 5, row >> 5) % 50 === 0;
      return isHouse ? 32 : trees;
    });
    return { cells: Uint8Array.from(both), base, shift };
  };

/** The frame of a synthetic grid of `cells` by `cells` cells of 1 m. */
export const synthFrame = (cells: number): GridFrame =>
  gridFrameOf(
    packFrameOf({
      frame: {
        utmZone: 34,
        hemisphere: 'N',
        originEastingM: 512_000,
        originNorthingM: 4_096_000,
        widthM: cells,
        heightM: cells,
      },
    }),
    1000,
  );

/** Writes `elevation.tgs`, `surface.tgs` and `canopy.tgs` of `cells` by `cells` cells into `outDir`. */
export async function synthGrid(
  seed: number,
  cells: number,
  outDir: string,
): Promise<GridLayerFile[]> {
  mkdirSync(outDir, { recursive: true });
  const frame = synthFrame(cells);
  const kernels = await builtGridKernels();
  const files: GridLayerFile[] = [];
  for (const [key, make] of [
    ['elevation', elevation],
    ['surface', surface],
    ['canopy', canopy],
  ] as const) {
    const spec = { key, frame, nativeLevel: 0, sourceIx: 0, flags: 0 };
    files.push(await writeGridLayer(join(outDir, `${key}.tgs`), spec, make(seed), kernels));
  }
  return files;
}
