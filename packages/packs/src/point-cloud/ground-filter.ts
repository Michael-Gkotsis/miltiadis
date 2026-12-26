/**
 * The ground among laser points that nobody sorted: an estimate, never a measurement (ADR-0096, M18-T05).
 *
 * @remarks
 * Owns: the estimate and every number that it rests on.
 * Does not own: reading points (`las.ts`) or the raster that the ground points give (`cells.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * It starts from the lowest point of each cell and takes out, in this order:
 * 1. roofs: patches without a step inside whose rim mostly stands above what lies around them;
 * 2. what vanishes when the surface is opened with a growing window, as trees, cars and small houses do (after
 *    Pingel, Clarke and McBride, "An improved simple morphological filter", 2013).
 * The ground goes on over the holes, and a point close to it is a ground point.
 *
 * Its error, measured against sorted points of the same places, is in ADR-0096. It takes a ramp that leads onto
 * a roof, and a bridge, for ground.
 */
import { NO_DATA } from '../grid/raw-raster.ts';

/** The numbers of the estimate. Lengths are in metres. */
export const GROUND_FILTER = {
  /** A step between neighbouring cells of 1 m that still belongs to one roof or one piece of ground. */
  step: 0.8,
  /** How far the rim of a roof stands above the cell beside it. */
  drop: 1,
  /** The part of the rim that has to stand so high. */
  rim: 0.4,
  /** No roof is larger, in square metres. */
  largestRoof: 40_000,
  /** Nor larger than this part of the survey: else the upper of two terraces is one. */
  mostOfAll: 0.25,
  /** Roofs are widened by this: walls and gutters. */
  eaves: 2,
  /** Pieces between roofs smaller than this are yards or parts of a roof, in square metres. */
  leastYard: 400,
  /** The steepest rise of the ground over the width of the window. */
  slope: 0.2,
  /** Half the width of the largest window. */
  window: 18,
  /** How far a ground point may lie from the ground: this, and more on a slope. */
  near: { flat: 0.25, onSlope: 0.6 },
  /** A single point that lies as deep below its neighbours is a wrong echo. */
  tooDeep: 5,
} as const;

/** A grid of heights in metres, rows from the south; `NO_DATA` where no point lies. */
export interface HeightGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellM: number;
  readonly heights: Float32Array;
}

/** Times that filled cells are smoothed: without it steps stand where the fillings of two sides meet. */
const SMOOTHING = 60;

/** The four cells beside a cell, for a grid of `cols` columns. */
function forBeside(at: number, cols: number, size: number, each: (other: number) => void): void {
  const col = at % cols;
  if (col > 0) each(at - 1);
  if (col < cols - 1) each(at + 1);
  if (at >= cols) each(at - cols);
  if (at + cols < size) each(at + cols);
}

/** `heights` with every empty cell filled from the nearest ones around it, then smoothed. */
function filled(heights: Float32Array, cols: number): Float32Array {
  const own = Float32Array.from(heights);
  const queue = new Uint32Array(own.length);
  let end = 0;
  const empty = own.map((height) => (height === NO_DATA ? 1 : 0));
  for (const [at, height] of own.entries()) if (height !== NO_DATA) queue[end++] = at;
  if (end === 0 || end === own.length) return own;
  const known = end;
  for (let i = 0; i < end; i += 1) {
    const at = queue[i] ?? 0;
    forBeside(at, cols, own.length, (other) => {
      if (own[other] !== NO_DATA) return;
      own[other] = own[at] ?? NO_DATA;
      queue[end++] = other;
    });
  }
  const holes = queue.subarray(known, end);
  for (let time = 0; time < SMOOTHING; time += 1) {
    for (const at of holes) {
      let [sum, count] = [0, 0];
      forBeside(at, cols, own.length, (other) => {
        sum += own[other] ?? 0;
        count += 1;
      });
      if (empty[at] === 1) own[at] = sum / count;
    }
  }
  return own;
}

/** Cells that belong together, found one pair after another. */
class Patches {
  readonly #parent: Uint32Array;

  constructor(size: number) {
    this.#parent = Uint32Array.from({ length: size }, (_, at) => at);
  }

  of(at: number): number {
    let own = at;
    for (let up = this.#parent[own] ?? own; up !== own; up = this.#parent[own] ?? own) {
      this.#parent[own] = this.#parent[up] ?? up;
      own = up;
    }
    return own;
  }

  join(a: number, b: number): void {
    const [first, second] = [this.of(a), this.of(b)];
    // The smaller number leads, so that the result never depends on the order.
    if (first < second) this.#parent[second] = first;
    else this.#parent[first] = second;
  }
}

/** Calls `each` with every pair of neighbouring cells. */
function forPairs(cols: number, size: number, each: (a: number, b: number) => void): void {
  for (let at = 0; at < size; at += 1) {
    if ((at + 1) % cols !== 0) each(at, at + 1);
    if (at + cols < size) each(at, at + cols);
  }
}

/** Marks the cells of roofs: patches whose rim stands above what lies around them. */
function roofsIn(heights: Float32Array, cols: number, cellM: number): Uint8Array {
  const size = heights.length;
  const { step, drop, rim, largestRoof, mostOfAll, eaves, leastYard } = GROUND_FILTER;
  const patches = new Patches(size);
  const rise = (a: number, b: number): number => (heights[b] ?? 0) - (heights[a] ?? 0);
  forPairs(cols, size, (a, b) => {
    if (Math.abs(rise(a, b)) <= step * cellM) patches.join(a, b);
  });
  const [cells, border, high] = [0, 1, 2].map(() => new Uint32Array(size)) as [
    Uint32Array,
    Uint32Array,
    Uint32Array,
  ];
  const count = (all: Uint32Array, at: number): void => {
    all[at] = (all[at] ?? 0) + 1;
  };
  for (let at = 0; at < size; at += 1) count(cells, patches.of(at));
  forPairs(cols, size, (a, b) => {
    const [first, second] = [patches.of(a), patches.of(b)];
    if (first === second) return;
    count(border, first);
    count(border, second);
    if (rise(a, b) < -drop) count(high, first);
    if (rise(a, b) > drop) count(high, second);
  });
  const largest = Math.min(largestRoof / cellM ** 2, mostOfAll * size);
  let roofs = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) {
    const own = patches.of(at);
    const isRoof = (high[own] ?? 0) > rim * (border[own] ?? 0) && (cells[own] ?? 0) < largest;
    roofs[at] = isRoof ? 1 : 0;
  }
  for (let time = 0; time < Math.round(eaves / cellM); time += 1) roofs = widened(roofs, cols);

  const between = new Patches(size);
  forPairs(cols, size, (a, b) => {
    if (roofs[a] === 0 && roofs[b] === 0) between.join(a, b);
  });
  cells.fill(0);
  for (let at = 0; at < size; at += 1) count(cells, between.of(at));
  return roofs.map((roof, at) =>
    roof === 1 || (cells[between.of(at)] ?? 0) < leastYard / cellM ** 2 ? 1 : 0,
  );
}

/** `marked` with the eight cells around each marked one. */
function widened(marked: Uint8Array, cols: number): Uint8Array<ArrayBuffer> {
  const own = new Uint8Array(marked.length);
  for (const [at, mark] of marked.entries()) {
    if (mark === 0) continue;
    const col = at % cols;
    for (let row = at - col - cols; row <= at - col + cols; row += cols) {
      if (row < 0 || row >= marked.length) continue;
      own.fill(1, row + Math.max(0, col - 1), row + Math.min(cols, col + 2));
    }
  }
  return own;
}

/**
 * The lowest, or with `sign` -1 the highest, of the `2 * half + 1` values around each, along lines of `count`
 * values that lie `stride` apart. It looks at each value twice, however wide the window is.
 */
function extremes(
  values: Float32Array,
  { count, stride, half, sign }: { count: number; stride: number; half: number; sign: 1 | -1 },
): Float32Array {
  const own = new Float32Array(values.length);
  // The places that can still be the lowest of a window, from low to high.
  const line = new Int32Array(count);
  const starts = values.length / count;
  for (let i = 0; i < starts; i += 1) {
    const start = stride === 1 ? i * count : i;
    const at = (place: number): number => sign * (values[start + place * stride] ?? 0);
    let [first, end] = [0, 0];
    for (let place = 0; place < count + half; place += 1) {
      if (place < count) {
        const value = at(place);
        while (end > first && at(line[end - 1] ?? 0) >= value) end -= 1;
        line[end++] = place;
      }
      const middle = place - half;
      if (middle < 0) continue;
      while ((line[first] ?? 0) < middle - half) first += 1;
      own[start + middle * stride] = sign * at(line[first] ?? 0);
    }
  }
  return own;
}

/** `heights` without what is narrower than a square window of `2 * half + 1` cells. */
function opened(heights: Float32Array, cols: number, half: number): Float32Array {
  const along = { count: cols, stride: 1, half } as const;
  const up = { count: heights.length / cols, stride: cols, half } as const;
  const low = extremes(extremes(heights, { ...along, sign: 1 }), { ...up, sign: 1 });
  return extremes(extremes(low, { ...along, sign: -1 }), { ...up, sign: -1 });
}

/** What the estimate says of single points. */
export interface EstimatedGround {
  /** Whether a point at `x`, `y`, in metres from the south-west corner, is one of the ground. */
  readonly holds: (x: number, y: number, height: number) => boolean;
}

/** Estimates the ground from the lowest points in each cell of `lowest`. */
export function estimateGround({ cols, rows, cellM, heights }: HeightGrid): EstimatedGround {
  const { slope, window, near, tooDeep } = GROUND_FILTER;
  const whole = filled(heights, cols);
  // Turned over, a wrong echo far below is a peak of one cell.
  const over = whole.map((height) => -height);
  const smooth = opened(over, cols, 1);
  const out = over.map((height, at) => (height - (smooth[at] ?? 0) > tooDeep ? 1 : 0));
  const roofs = roofsIn(whole, cols, cellM);
  for (const [at, roof] of roofs.entries()) if (roof === 1) out[at] = 1;

  const without = (): Float32Array =>
    filled(
      whole.map((height, at) => (out[at] === 1 ? NO_DATA : height)),
      cols,
    );
  let last = without();
  for (let half = 1; half <= Math.ceil(window / cellM); half += 1) {
    const next = opened(last, cols, half);
    for (const [at, height] of last.entries()) {
      if (height - (next[at] ?? 0) > slope * cellM * half) out[at] = 1;
    }
    last = next;
  }
  for (const [at, height] of heights.entries()) if (height === NO_DATA) out[at] = 1;
  const ground = without();

  const at = (col: number, row: number): number =>
    ground[Math.max(0, Math.min(rows - 1, row)) * cols + Math.max(0, Math.min(cols - 1, col))] ?? 0;
  return {
    holds: (x, y, height) => {
      const [across, up] = [x / cellM - 0.5, y / cellM - 0.5];
      const [col, row] = [Math.floor(across), Math.floor(up)];
      const [u, v] = [across - col, up - row];
      const [a, b, c, d] = [at(col, row), at(col + 1, row), at(col, row + 1), at(col + 1, row + 1)];
      const here = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      const rise = Math.hypot((b + d - a - c) / 2, (c + d - a - b) / 2) / cellM;
      return Math.abs(height - here) <= near.flat + near.onSlope * rise;
    },
  };
}
