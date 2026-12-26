/**
 * Heights between contour lines and spot heights: a raster over the triangles between the measured points,
 * which keep their own heights (M18 plan, T06).
 *
 * @remarks
 * Owns: the blocks in which a large area is worked out, how far a cell may lie from a measured point, and
 * the error that is found by leaving points out.
 * Does not own: reading the points (`vertices.ts`) or bringing the raster into a pack
 * (`../from-files/gather-rasters.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * GDAL makes the triangles (Delaunay) and takes about 700 bytes of memory a point, so an area with many
 * points is cut into blocks. Every block sees the points around it too, so that neighbours fit together.
 *
 * A hill top inside the highest contour comes out flat, and so does a hollow. The file does not say how
 * high they are; the error counts them.
 */
import { closeSync, openSync, readFileSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { ok, type Result, type UserError } from '@miltiadis/domain';
import type { GdalRunner } from '../gdal/runner.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import { readVertices, type VertexFacts } from './vertices.ts';

/** The vertices of one file and what they have in common. */
export interface Vertices {
  readonly path: string;
  readonly facts: VertexFacts;
}

/** The raster to make: whole cells from the south-west corner on. */
export interface TriangleRaster {
  readonly crs: string;
  readonly west: number;
  readonly south: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellM: number;
}

/** How the triangles are made, where it is not the usual way. */
export interface TriangleOptions {
  /** About as many points are taken when there are more: enough for a small picture. */
  readonly mostPoints?: number;
  /** Points that one block is worked out from, about. */
  readonly blockPoints?: number;
  /** How far from a measured point a cell gets a height, in metres, where the distance of the points says little. */
  readonly reachM?: number;
}

/** Points that one block is worked out from, about. */
const BLOCK_POINTS = 400_000;
/** The most cells along a side of a block, so that one block fits in memory. */
const BLOCK_CELLS = 4096;
/** How far from a measured point a cell gets a height, in the usual distance between lines or points. */
const REACH = { lines: 40, points: 10 } as const;
/** One piece in this many is left out to measure the error. */
const LEFT_OUT_EVERY = 20;
/** Blocks in which the error is measured. */
const TRIED_BLOCKS = 4;

/** A part of the raster: its first column and row, counted from the south-west, and its size. */
interface Block {
  readonly col0: number;
  readonly row0: number;
  readonly cols: number;
  readonly rows: number;
}

/** What the sources have in common for the blocks. */
interface Plan {
  readonly raster: TriangleRaster;
  readonly blocks: readonly Block[];
  readonly reachM: number;
}

/** Spreads the pieces that are left out: in every twentieth one, lines of equal length would repeat. */
const isLeftOut = (piece: number): boolean =>
  (Math.imul(piece, 0x9e3779b1) >>> 0) / 2 ** 32 < 1 / LEFT_OUT_EVERY;

/** The cell that keeps what the lines or points say, in metres: half the distance between them. */
export const cellFor = ({ spacingM }: VertexFacts): number =>
  Math.min(100, Math.max(0.1, Number((spacingM / 2).toPrecision(2))));

function planOf(
  sources: readonly Vertices[],
  raster: TriangleRaster,
  { blockPoints = BLOCK_POINTS, reachM }: TriangleOptions = {},
): Plan {
  const count = sources.reduce((sum, { facts }) => sum + facts.count, 0);
  const sides = Math.ceil(Math.sqrt(count / blockPoints));
  const size = Math.min(
    BLOCK_CELLS,
    Math.max(1, Math.ceil(Math.max(raster.cols, raster.rows) / sides)),
  );
  const blocks: Block[] = [];
  for (let row0 = 0; row0 < raster.rows; row0 += size) {
    for (let col0 = 0; col0 < raster.cols; col0 += size) {
      const cols = Math.min(size, raster.cols - col0);
      blocks.push({ col0, row0, cols, rows: Math.min(size, raster.rows - row0) });
    }
  }
  const reaches = sources.map(
    ({ facts }) => facts.spacingM * (facts.isLines ? REACH.lines : REACH.points),
  );
  return { raster, blocks, reachM: reachM ?? Math.max(...reaches) };
}

/** Squares as wide as the reach, marked where a measured point lies in them or in one beside them. */
class Reach {
  readonly #marked = new Set<string>();
  readonly #side: number;

  constructor(side: number) {
    this.#side = side;
  }

  add(x: number, y: number): void {
    const [column, row] = [Math.floor(x / this.#side), Math.floor(y / this.#side)];
    if (this.#marked.has(`${String(column)} ${String(row)} own`)) return;
    this.#marked.add(`${String(column)} ${String(row)} own`);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) this.#marked.add(`${String(column + dx)} ${String(row + dy)}`);
    }
  }

  holds(x: number, y: number): boolean {
    const [column, row] = [Math.floor(x / this.#side), Math.floor(y / this.#side)];
    return this.#marked.has(`${String(column)} ${String(row)}`);
  }
}

/** The points for each of `blocks`, as tables on the disk. */
interface Tables {
  readonly paths: readonly string[];
  /** How many points each table holds. */
  readonly counts: readonly number[];
  readonly reach: Reach;
}

/** Text that is collected before it is written, in characters. */
const TABLE_CHUNK = 1 << 20;

/** Writes the points in and around each block that `isTaken` says are used. */
function writeTables(
  sources: readonly Vertices[],
  { raster, reachM }: Plan,
  blocks: readonly Block[],
  isTaken: (piece: number, index: number) => boolean,
  own: string,
): Tables {
  const { west, south, cellM } = raster;
  const paths = blocks.map((_, i) => `${own}-${String(i)}.csv`);
  const files = paths.map((path) => openSync(path, 'w'));
  const texts = paths.map(() => 'x,y,z\n');
  const counts = paths.map(() => 0);
  const boxes = blocks.map(({ col0, row0, cols, rows }) => {
    const margin = Math.max(2 * reachM, 0.2 * cellM * Math.max(cols, rows));
    const [x, y] = [west + col0 * cellM, south + row0 * cellM];
    return [x - margin, y - margin, x + cols * cellM + margin, y + rows * cellM + margin] as const;
  });
  const reach = new Reach(reachM);
  let index = 0;
  try {
    for (const { path } of sources) {
      readVertices(path, (x, y, height, piece) => {
        index += 1;
        if (!isTaken(piece, index)) return;
        let line = '';
        for (const [i, box] of boxes.entries()) {
          if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) continue;
          line ||= `${x.toFixed(3)},${y.toFixed(3)},${height.toFixed(3)}\n`;
          counts[i] = (counts[i] ?? 0) + 1;
          const text = (texts[i] ?? '') + line;
          const isFull = text.length > TABLE_CHUNK;
          if (isFull) writeSync(files[i] ?? 0, text);
          texts[i] = isFull ? '' : text;
        }
        if (line !== '') reach.add(x, y);
      });
    }
    for (const [i, text] of texts.entries()) writeSync(files[i] ?? 0, text);
  } finally {
    for (const file of files) closeSync(file);
  }
  return { paths, counts, reach };
}

/** Works out one block into the raw raster at `to`, in rows from the north. */
async function gridBlock(
  table: string,
  { col0, row0, cols, rows }: Block,
  { crs, west, south, cellM }: TriangleRaster,
  reach: Reach,
  to: string,
  runner: GdalRunner,
): Promise<Result<Float32Array, UserError>> {
  const [x, y] = [west + col0 * cellM, south + row0 * cellM];
  const run = await runner.run('gdal', [
    ...['vector', 'grid', 'linear', '-q', '--overwrite', '--of', 'ENVI', '--ot', 'Float32'],
    ...['--extent', [x, y, x + cols * cellM, y + rows * cellM].join(',')],
    ...['--size', `${String(cols)},${String(rows)}`, '--crs', crs],
    // No radius: a cell outside every triangle stays empty instead of taking the nearest height.
    ...['--radius', '0', '--nodata', String(NO_DATA)],
    ...['X=x', 'Y=y', 'Z=z'].flatMap((name) => ['--oo', name.replace('=', '_POSSIBLE_NAMES=')]),
    ...[table, to],
  ]);
  if (!run.ok) return run;
  const heights = new Float32Array(new Uint8Array(readFileSync(to)).buffer);
  for (let row = 0; row < rows; row += 1) {
    const cellY = y + (rows - row - 0.5) * cellM;
    for (let col = 0; col < cols; col += 1) {
      if (!reach.holds(x + (col + 0.5) * cellM, cellY)) heights[row * cols + col] = NO_DATA;
    }
  }
  return ok(heights);
}

/**
 * The heights over the triangles between all points of `sources`, which lie in the system of `raster`.
 * Lines and points of several files make one surface.
 *
 * @returns The path of the raster: a small file that points to one raw file for each block with a height, in
 *   `workDir`; null when no cell gets a height.
 */
export async function rasterOfTriangles(
  sources: readonly Vertices[],
  raster: TriangleRaster,
  runner: GdalRunner,
  workDir: string,
  options: TriangleOptions = {},
): Promise<Result<string | null, UserError>> {
  const count = sources.reduce((sum, { facts }) => sum + facts.count, 0);
  const every = Math.max(1, Math.ceil(count / (options.mostPoints ?? Infinity)));
  const isTaken = (_piece: number, index: number): boolean => index % every === 0;
  const plan = planOf(sources, raster, options);
  const own = join(workDir, `triangles-${randomUUID().slice(0, 8)}`);
  const parts: string[] = [];
  // Only a few tables are open at once.
  const together = 64;
  for (let first = 0; first < plan.blocks.length; first += together) {
    const blocks = plan.blocks.slice(first, first + together);
    const { paths, counts, reach } = writeTables(
      sources,
      plan,
      blocks,
      isTaken,
      `${own}-${String(first)}`,
    );
    for (const [i, block] of blocks.entries()) {
      const table = paths[i] ?? '';
      // Files that lie far apart leave blocks without a triangle, which stay out.
      if ((counts[i] ?? 0) < 3) {
        rmSync(table);
        continue;
      }
      const part = `${own}-${String(first + i)}.bin`;
      const made = await gridBlock(table, block, raster, reach, part, runner);
      if (!made.ok) return made;
      rmSync(table);
      if (made.value.every((height) => height === NO_DATA)) {
        for (const kind of ['bin', 'hdr']) rmSync(part.replace(/bin$/, kind), { force: true });
        continue;
      }
      writeFileSync(part, new Uint8Array(made.value.buffer));
      parts.push(part);
    }
  }
  if (parts.length === 0) return ok(null);
  const whole = `${own}.vrt`;
  const joined = await runner.run('gdal', [
    'raster',
    'mosaic',
    '-q',
    '--overwrite',
    // The blocks name the size of a cell with a rounding of their own.
    '--resolution',
    [raster.cellM, raster.cellM].join(','),
    ...parts,
    whole,
  ]);
  return joined.ok ? ok(whole) : joined;
}

/** The height of `heights`, rows from the north, at a place in cells from the south-west; NaN beside it. */
function heightAt(heights: Float32Array, { cols, rows }: Block, x: number, y: number): number {
  const [across, down] = [x - 0.5, rows - y - 0.5];
  const [col, row] = [Math.floor(across), Math.floor(down)];
  if (col < 0 || row < 0 || col + 1 >= cols || row + 1 >= rows) return NaN;
  const [u, v] = [across - col, down - row];
  const [a = NO_DATA, b = NO_DATA] = heights.subarray(row * cols + col);
  const [c = NO_DATA, d = NO_DATA] = heights.subarray((row + 1) * cols + col);
  if (Math.min(a, b, c, d) <= NO_DATA) return NaN;
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/**
 * The root-mean-square error of the surface of `sources` in millimetres, found by leaving out one piece in
 * twenty and comparing; null when too few pieces could be compared.
 *
 * For scattered points it is close to the true error. For contour lines it is above it, because the
 * neighbours of a missing line lie two steps apart.
 */
export async function leftOutErrorMm(
  sources: readonly Vertices[],
  raster: TriangleRaster,
  runner: GdalRunner,
  workDir: string,
  options: TriangleOptions = {},
): Promise<Result<number | null, UserError>> {
  const plan = planOf(sources, raster, options);
  const step = Math.max(1, plan.blocks.length / TRIED_BLOCKS);
  const count = Math.min(TRIED_BLOCKS, plan.blocks.length);
  const blocks = Array.from(
    { length: count },
    (_, i) => plan.blocks[Math.floor((i + 0.5) * step)],
  ).filter((block) => block !== undefined);
  const own = join(workDir, `left-out-${randomUUID().slice(0, 8)}`);
  const isKept = (piece: number): boolean => !isLeftOut(piece);
  const { paths, reach } = writeTables(sources, plan, blocks, isKept, own);
  let [compared, squares] = [0, 0];
  for (const [i, block] of blocks.entries()) {
    const part = `${own}-${String(i)}.bin`;
    const made = await gridBlock(paths[i] ?? '', block, raster, reach, part, runner);
    for (const path of [paths[i] ?? '', part, `${own}-${String(i)}.hdr`])
      rmSync(path, { force: true });
    if (!made.ok) return made;
    for (const { path } of sources) {
      readVertices(path, (x, y, height, piece) => {
        if (!isLeftOut(piece)) return;
        const column = (x - raster.west) / raster.cellM - block.col0;
        const row = (y - raster.south) / raster.cellM - block.row0;
        const difference = heightAt(made.value, block, column, row) - height;
        if (Number.isNaN(difference)) return;
        compared += 1;
        squares += difference * difference;
      });
    }
  }
  return ok(compared < 2 ? null : Math.max(1, Math.ceil(Math.sqrt(squares / compared) * 1000)));
}
