/**
 * The cells of the grid that lie in a drawn area (M2 plan, T84).
 *
 * @remarks
 * Owns: how large the cells are that an area is read in, and which of them have their middle in it.
 * Does not own: what is read there (`../model/area-figures.ts`) or the edge (`features/measure`).
 * Runs in: Electron renderer.
 */
import { GeoStatus, gridMmFromGeodetic, type Geodetic, type PackFrame } from '@miltiadis/domain';

export interface AreaGrid {
  /** Of the finest cells of the grid, on level 0. */
  readonly cellMm: number;
  /** The finest level with measured heights. */
  readonly nativeLevel: number;
  readonly levelCount: number;
}

export interface AreaCells {
  readonly level: number;
  /** Side of a cell of that level. */
  readonly cellMm: number;
  /** From one cell that is read to the next: more than a cell where the coarsest level has too many. */
  readonly everyMm: number;
  /** Column and row of each cell, from the south-western corner of the grid. */
  readonly cells: readonly (readonly [col: number, row: number])[];
  /** Part of the area lies off the grid. */
  readonly isCut: boolean;
}

/** So many cells are read at once in well under a second; what holds more is read in the next coarser level. */
export const MOST_CELLS = 20_000;

type Point = readonly [x: number, y: number];

/** The edge in cells of `cellMm`; null where a place of it cannot be told on this grid. */
function onGrid(frame: PackFrame, edge: readonly Geodetic[], cellMm: number): Point[] | null {
  const out = new Int32Array(2);
  const points: Point[] = [];
  for (const { latDeg, lonDeg } of edge) {
    if (gridMmFromGeodetic(frame, latDeg, lonDeg, out) !== GeoStatus.Ok) return null;
    points.push([(out[0] ?? 0) / cellMm, (out[1] ?? 0) / cellMm]);
  }
  return points;
}

/**
 * The stretches of columns inside `points` along the middle of `row`.
 *
 * @remarks
 * What the edge goes round more than once is inside too, as it is drawn: a corridor that turns back over
 * itself has no hole there.
 */
function stretchesOf(points: readonly Point[], row: number): Point[] {
  const y = row + 0.5;
  const crossings: { readonly x: number; readonly turn: number }[] = [];
  let before = points.at(-1);
  for (const point of points) {
    if (before !== undefined && before[1] > y !== point[1] > y) {
      const x = before[0] + ((y - before[1]) / (point[1] - before[1])) * (point[0] - before[0]);
      crossings.push({ x, turn: point[1] > before[1] ? 1 : -1 });
    }
    before = point;
  }
  crossings.sort((a, b) => a.x - b.x);
  const stretches: Point[] = [];
  let turns = 0;
  let from = 0;
  for (const { x, turn } of crossings) {
    if (turns === 0) from = x;
    turns += turn;
    if (turns === 0) stretches.push([from, x]);
  }
  return stretches;
}

/** The columns and rows of a level, and the number that stands for a cell of it. */
interface Level {
  readonly cols: number;
  readonly rows: number;
}

interface Found {
  /** Each cell once, as `row * cols + col`. */
  readonly inside: ReadonlySet<number>;
  readonly isCut: boolean;
}

/** The cells whose middle lies in one of `edges`; null as soon as there are more than `most`. */
function middlesIn(edges: readonly Point[][], { cols, rows }: Level, most: number): Found | null {
  const inside = new Set<number>();
  let isCut = false;
  for (const points of edges) {
    const [west, south, east, north] = points.reduce(
      ([x0, y0, x1, y1], [x, y]) => [
        Math.min(x0, x),
        Math.min(y0, y),
        Math.max(x1, x),
        Math.max(y1, y),
      ],
      [Infinity, Infinity, -Infinity, -Infinity],
    );
    isCut ||= west < 0 || south < 0 || east > cols || north > rows;
    for (let row = Math.max(0, Math.floor(south)); row < Math.min(rows, north); row += 1) {
      for (const [from, to] of stretchesOf(points, row)) {
        const [start, end] = [Math.ceil(from - 0.5), Math.ceil(to - 0.5)];
        for (let col = Math.max(0, start); col < Math.min(cols, end); col += 1) {
          inside.add(row * cols + col);
          if (inside.size > most) return null;
        }
      }
    }
  }
  return { inside, isCut };
}

/** The cells that `edges` themselves pass through; null as soon as there are more than `most`. */
function cellsAlong(
  edges: readonly Point[][],
  { cols, rows }: Level,
  most: number,
): ReadonlySet<number> | null {
  const along = new Set<number>();
  for (const points of edges) {
    let [x0, y0] = points.at(-1) ?? [0, 0];
    for (const [x, y] of points) {
      const steps = Math.max(1, Math.ceil(2 * Math.max(Math.abs(x - x0), Math.abs(y - y0))));
      for (let i = 0; i <= steps; i += 1) {
        const col = Math.floor(x0 + ((x - x0) * i) / steps);
        const row = Math.floor(y0 + ((y - y0) * i) / steps);
        if (col >= 0 && row >= 0 && col < cols && row < rows) along.add(row * cols + col);
        if (along.size > most) return null;
      }
      [x0, y0] = [x, y];
    }
  }
  return along;
}

/**
 * The cells that lie in any of `edges`, each once, in the finest level that has few enough of them.
 *
 * @remarks
 * What is narrower than a cell holds few of their middles, or none: it is read in the cells that its edge
 * passes through as well.
 *
 * @returns Null where all of it lies off the grid.
 */
export function cellsWithin(
  frame: PackFrame,
  edges: readonly (readonly Geodetic[])[],
  { cellMm: finestMm, nativeLevel, levelCount }: AreaGrid,
): AreaCells | null {
  const finest: Point[][] = [];
  for (const edge of edges) {
    const points = onGrid(frame, edge, finestMm);
    if (points === null) return null;
    if (points.length > 0) finest.push(points);
  }
  for (let level = nativeLevel; ; level += 1) {
    const side = 2 ** level;
    const cellMm = finestMm * side;
    const size: Level = {
      cols: Math.ceil((frame.widthM * 1000) / cellMm),
      rows: Math.ceil((frame.heightM * 1000) / cellMm),
    };
    const most = level < levelCount - 1 ? MOST_CELLS : Infinity;
    const scaled = finest.map((points) => points.map(([x, y]): Point => [x / side, y / side]));
    const found = middlesIn(scaled, size, most);
    const along = found === null ? null : cellsAlong(scaled, size, most);
    if (found === null || along === null) continue;
    const { inside, isCut } = found;
    const isNarrow = 2 * inside.size < along.size;
    const all = isNarrow ? new Set([...inside, ...along]) : inside;
    if (all.size === 0) return null;
    const step = Math.ceil(Math.sqrt(all.size / MOST_CELLS));
    const cells = Array.from(
      all,
      (cell) => [cell % size.cols, Math.floor(cell / size.cols)] as const,
    ).filter(([col, row]) => col % step === 0 && row % step === 0);
    return { level, cellMm, everyMm: step * cellMm, cells, isCut };
  }
}
