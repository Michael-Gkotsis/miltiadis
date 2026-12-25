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
  /** Column and row of each cell, from the south-western corner of the grid. */
  readonly cells: readonly (readonly [col: number, row: number])[];
  /** Part of the area lies off the grid. */
  readonly isCut: boolean;
}

/** So many cells are read at once in well under a second; of a larger area the next coarser level is read. */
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

/** The area inside a closed line, in its own units squared. */
function sizeOf(points: readonly Point[]): number {
  let twice = 0;
  let before = points.at(-1);
  for (const point of points) {
    if (before !== undefined) twice += before[0] * point[1] - point[0] * before[1];
    before = point;
  }
  return Math.abs(twice) / 2;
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

/** Null where the area lies off the grid; an area smaller than a cell is read in the one it lies in. */
export function cellsWithin(
  frame: PackFrame,
  edge: readonly Geodetic[],
  { cellMm: finestMm, nativeLevel, levelCount }: AreaGrid,
): AreaCells | null {
  const points = onGrid(frame, edge, finestMm);
  const [first] = points ?? [];
  if (points === null || first === undefined) return null;
  const size = sizeOf(points);
  let level = nativeLevel;
  while (size / 4 ** level > MOST_CELLS && level < levelCount - 1) level += 1;
  const side = 2 ** level;
  const scaled = points.map(([x, y]): Point => [x / side, y / side]);
  const cellMm = finestMm * side;
  const cols = Math.ceil((frame.widthM * 1000) / cellMm);
  const rows = Math.ceil((frame.heightM * 1000) / cellMm);
  const ys = scaled.map(([, y]) => y);
  const [south, north] = [Math.floor(Math.min(...ys)), Math.ceil(Math.max(...ys))];
  let isCut = south < 0 || north > rows;
  const cells: (readonly [number, number])[] = [];
  for (let row = Math.max(0, south); row < Math.min(rows, north); row += 1) {
    for (const [from, to] of stretchesOf(scaled, row)) {
      const [start, end] = [Math.ceil(from - 0.5), Math.ceil(to - 0.5)];
      isCut ||= start < 0 || end > cols;
      for (let col = Math.max(0, start); col < Math.min(cols, end); col += 1)
        cells.push([col, row]);
    }
  }
  if (cells.length === 0 && !isCut) {
    const cell = [Math.floor(first[0] / side), Math.floor(first[1] / side)] as const;
    if (cell[0] >= 0 && cell[1] >= 0 && cell[0] < cols && cell[1] < rows) cells.push(cell);
  }
  return cells.length === 0 ? null : { level, cellMm, cells, isCut };
}
