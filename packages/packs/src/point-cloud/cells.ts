/**
 * Laser points sorted into the cells of a raster: the height of the ground and the highest point of each cell.
 *
 * @remarks
 * Owns: which classes of points are ground and which stand on it, the cells, and the height of the ground in
 * the middle of a cell out of the points around it.
 * Does not own: reading points (`las.ts`), files and gaps wider than a few cells (`../from-files/point-rasters.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { NO_DATA } from '../grid/raw-raster.ts';
import type { PointRun } from './las.ts';

/** Classes after ASPRS that are the ground: bare earth, key points of it in old files, rails and roads. */
export const GROUND = new Set([2, 8, 10, 11]);
/** Wires: a sight line passes them. */
export const WIRES = new Set([13, 14, 16]);

/** West, south, east and north in the units of a file. */
export type Bounds = readonly [number, number, number, number];

/** Whole cells from the origin of the system on, so that the cells of neighbouring files fit together. */
export interface Cells {
  readonly cell: number;
  readonly col0: number;
  readonly row0: number;
  readonly cols: number;
  readonly rows: number;
}

export function cellsIn([west, south, east, north]: Bounds, cell: number): Cells {
  const [col0, row0] = [Math.floor(west / cell), Math.floor(south / cell)];
  const cols = Math.max(1, Math.floor(east / cell) + 1 - col0);
  return { cell, col0, row0, cols, rows: Math.max(1, Math.floor(north / cell) + 1 - row0) };
}

/** The numbers of GDAL for a raster of these cells. */
export const transformOf = ({ cell, col0, row0, rows }: Cells) =>
  [col0 * cell, cell, 0, (row0 + rows) * cell, 0, -cell] as const;

/** Counts squares of a box in which something lies. */
export class Cover {
  readonly #marked: Uint8Array;
  readonly #cols: number;
  readonly #rows: number;
  readonly #west: number;
  readonly #south: number;
  readonly #side: readonly [number, number];

  constructor([west, south, east, north]: Bounds, side: readonly [number, number]) {
    [this.#west, this.#south, this.#side] = [west, south, side];
    this.#cols = Math.max(1, Math.ceil((east - west) / side[0]));
    this.#rows = Math.max(1, Math.ceil((north - south) / side[1]));
    this.#marked = new Uint8Array(this.#cols * this.#rows);
  }

  #at(x: number, y: number): number {
    const col = Math.floor((x - this.#west) / this.#side[0]);
    const row = Math.floor((y - this.#south) / this.#side[1]);
    const inside = (value: number, count: number): number =>
      Math.max(0, Math.min(count - 1, value));
    return inside(row, this.#rows) * this.#cols + inside(col, this.#cols);
  }

  add(x: number, y: number): void {
    this.#marked[this.#at(x, y)] = 1;
  }

  holds(x: number, y: number): boolean {
    return this.#marked[this.#at(x, y)] === 1;
  }

  /** The part of the squares that is marked. */
  get share(): number {
    return this.#marked.reduce((sum, one) => sum + one, 0) / this.#marked.length;
  }
}

/** Cells on each side of a cell whose points say how high the ground is in its middle. */
export const AROUND = 2;
/** Added to the square of a distance, in cells: a point in the middle itself does not count without limit. */
const SOFTENING = 0.02;

/**
 * The points of a block of cells: the mean of the ground points in each, and the highest point of any kind.
 * Rows lie from the south.
 */
export class CellSums {
  readonly #cells: Cells;
  readonly #count: Uint16Array;
  readonly #x: Float32Array;
  readonly #y: Float32Array;
  readonly #ground: Float32Array;
  readonly highest: Float32Array;

  constructor(cells: Cells) {
    const size = cells.cols * cells.rows;
    this.#cells = cells;
    this.#count = new Uint16Array(size);
    this.#x = new Float32Array(size);
    this.#y = new Float32Array(size);
    this.#ground = new Float32Array(size);
    this.highest = new Float32Array(size).fill(NO_DATA);
  }

  /** Adds the points of `run` that lie in the block, and marks their squares in `cover`. */
  add(run: PointRun, cover: Cover): void {
    const { cell, col0, row0, cols, rows } = this.#cells;
    for (let i = 0; i < run.count; i += 1) {
      const kind = run.classOf(i);
      if (kind < 0) continue;
      const [x, y] = [run.coordinate(i, 0), run.coordinate(i, 1)];
      const [across, up] = [x / cell - col0, y / cell - row0];
      if (across < 0 || up < 0 || across >= cols || up >= rows) continue;
      const [col, row] = [Math.floor(across), Math.floor(up)];
      const height = run.coordinate(i, 2);
      const at = row * cols + col;
      cover.add(x, y);
      if (GROUND.has(kind)) this.#addGround(at, across - col, up - row, height);
      if (!WIRES.has(kind) && height > (this.highest[at] ?? 0)) this.highest[at] = height;
    }
  }

  #addGround(at: number, x: number, y: number, height: number): void {
    const count = Math.min(65_535, (this.#count[at] ?? 0) + 1);
    this.#count[at] = count;
    const near = (all: Float32Array, value: number): void => {
      const mean = all[at] ?? 0;
      all[at] = mean + (value - mean) / count;
    };
    near(this.#x, x);
    near(this.#y, y);
    near(this.#ground, height);
  }

  /**
   * The height of the ground in the middle of a cell: on the plane that fits the points around it best, nearer
   * ones counting more. It never leaves the range of their heights. `NO_DATA` without a point around.
   */
  groundAt(col: number, row: number): number {
    const { cols, rows } = this.#cells;
    // Sums of the weights, places and heights, for the plane by least squares.
    let [n, sx, sy, sz, xx, xy, yy, xz, yz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let [first, low, high] = [0, Infinity, -Infinity];
    for (let r = Math.max(0, row - AROUND); r <= Math.min(rows - 1, row + AROUND); r += 1) {
      for (let c = Math.max(0, col - AROUND); c <= Math.min(cols - 1, col + AROUND); c += 1) {
        const at = r * cols + c;
        if (this.#count[at] === 0) continue;
        const [height, x, y] = [
          this.#ground[at] ?? 0,
          c - col + (this.#x[at] ?? 0) - 0.5,
          r - row + (this.#y[at] ?? 0) - 0.5,
        ];
        if (n === 0) first = height;
        const z = height - first;
        const near = x * x + y * y + SOFTENING;
        const weight = 1 / (near * near);
        n += weight;
        sx += weight * x;
        sy += weight * y;
        sz += weight * z;
        xx += weight * x * x;
        xy += weight * x * y;
        yy += weight * y * y;
        xz += weight * x * z;
        yz += weight * y * z;
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
    if (n === 0) return NO_DATA;
    const [mx, my, mz] = [sx / n, sy / n, sz / n];
    const [a, b, d] = [xx / n - mx * mx, xy / n - mx * my, yy / n - my * my];
    const [p, q] = [xz / n - mx * mz, yz / n - my * mz];
    const size = a * d - b * b;
    // Points on one line do not hold a plane.
    const isPlane = size > 0.05 * (a + d) * (a + d);
    const slopeX = isPlane ? (p * d - q * b) / size : 0;
    const slopeY = isPlane ? (q * a - p * b) / size : 0;
    return Math.min(high, Math.max(low, first + mz - slopeX * mx - slopeY * my));
  }
}
