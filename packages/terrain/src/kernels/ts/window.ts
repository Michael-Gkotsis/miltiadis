/**
 * The window of a viewshed: the heights around an observer as one block of cells. The TypeScript twin of
 * `crates/tk-core/src/window.rs` (M2 plan 3.6, 4.10).
 *
 * @remarks
 * Owns: `buildRowTs`, which copies a row from the tiles; `tileRank`, what the rank map holds.
 * Does not own: the walk over the window (`viewshed-r2.ts`); where tiles and window lie
 * (`viewshed-calls.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-BLOCK-V1): what blocks a line is as in `tile-cursor.ts`.
 * ASSUMPTION(TER-CURV-V1): with curvature each cell is lowered by the drop at its distance from the
 * observer, rounded to 1 mm.
 *
 * UNITS: millimetres; heights above the ground in quarter metres.
 * DETERMINISM: integers, every product below 2^53: a window reaches 30 km each way, so 3 d^2 stays below
 * 5.4e15. Test: `viewshed-r2.parity.test.ts`.
 */
import { GRID_TILE_CELLS, max, min } from '@miltiadis/domain';
import { CURVATURE_DENOMINATOR, divFloor } from '@miltiadis/domain/det-math';
import {
  MAX_BASE,
  MAX_SHIFT,
  MIN_BASE,
  NO_HEIGHT,
  OBJECT_MM,
  valueAt,
  type GroundTile,
  type Tiles,
} from './tile-cursor.ts';

const TILE_BITS = 9;
const WITHIN = GRID_TILE_CELLS - 1;
/** The drop at the distance d is 3 d^2 / this. */
const HALF_DENOMINATOR = CURVATURE_DENOMINATOR / 2;

/** Where a window lies, in cells of the frame. The observer is inside it. */
export interface WindowPlace {
  readonly frameCols: number;
  readonly winCol: number;
  readonly winRow: number;
  readonly winCols: number;
  readonly winRows: number;
  readonly obsCol: number;
  readonly obsRow: number;
  readonly cellMm: number;
  readonly isCurved: boolean;
}

/** One row of a window. */
export interface WindowRow {
  readonly blocking: Int32Array;
  /** What stands on the ground, as far as `blocking` includes it; or the ground itself, from `mean`. */
  readonly under: Uint8Array | Int32Array;
}

const divided = (n: number): [quotient: number, rest: number] => {
  const quotient = divFloor(n, HALF_DENOMINATOR);
  return [quotient, n - quotient * HALF_DENOMINATOR];
};

/** Lowers the heights of a row by the drop, carried from column to column without dividing. */
function lower(place: WindowPlace, row: number, heights: Int32Array): void {
  const square = place.cellMm * place.cellMm;
  const [dx, dy] = [place.winCol - place.obsCol, row - place.obsRow];
  let [mm, rest] = divided(3 * square * (dx * dx + dy * dy) + HALF_DENOMINATOR / 2);
  let [step, stepRest] = divided(3 * square * (2 * dx + 1));
  const [growth, growthRest] = divided(6 * square);
  for (let i = 0; i < heights.length; i += 1) {
    const height = heights[i] ?? 0;
    if (height !== NO_HEIGHT) heights[i] = height - mm;
    mm += step;
    rest += stepRest;
    if (rest >= HALF_DENOMINATOR) {
      rest -= HALF_DENOMINATOR;
      mm += 1;
    }
    step += growth;
    stepRest += growthRest;
    if (stepRest >= HALF_DENOMINATOR) {
      stepRest -= HALF_DENOMINATOR;
      step += 1;
    }
  }
}

const isGround = (tile: GroundTile | null): tile is GroundTile =>
  tile !== null && tile.base >= MIN_BASE && tile.base <= MAX_BASE && tile.shift <= MAX_SHIFT;

const groundMm = (tile: GroundTile, cell: number): number => {
  const q = valueAt(tile, cell);
  return q === 0xffff ? NO_HEIGHT : 10 * (tile.base + (q << tile.shift));
};

/**
 * Writes the row `row` of the frame, as far as the window goes. With `mean` the ground comes from there, and
 * the tiles hold the highest of each cell. False when a tile is not pinned.
 */
export function buildRowTs(
  tiles: Tiles,
  mean: Tiles | null,
  place: WindowPlace,
  row: number,
  { blocking, under }: WindowRow,
): boolean {
  const tileCols = (place.frameCols + WITHIN) >> TILE_BITS;
  for (let at = 0; at < blocking.length;) {
    const col = place.winCol + at;
    const end = min(blocking.length, at + GRID_TILE_CELLS - (col & WITHIN));
    const tile = (row >> TILE_BITS) * tileCols + (col >> TILE_BITS);
    const first = ((row & WITHIN) << TILE_BITS) + (col & WITHIN) - at;
    const ground = tiles.ground(tile);
    const surface = tiles.surface?.(tile);
    const canopy = tiles.canopy?.(tile);
    if (!isGround(ground) || surface === null || canopy === null) return false;
    const own = mean === null ? undefined : mean.ground(tile);
    if (own !== undefined && !isGround(own)) return false;
    for (let i = at; i < end; i += 1) {
      const cell = first + i;
      const mm = groundMm(ground, cell);
      const above = surface === undefined ? 0 : valueAt(surface, cell);
      const trees = surface === undefined || canopy === undefined ? 0 : valueAt(canopy, cell);
      const isKnown = mm !== NO_HEIGHT && above !== 0xff && trees !== 0xff;
      const object = isKnown && trees === 0 ? above : 0;
      blocking[i] = isKnown ? mm + OBJECT_MM * object : NO_HEIGHT;
      under[i] = own === undefined ? object : groundMm(own, cell);
    }
    at = end;
  }
  if (place.isCurved) {
    lower(place, row, blocking);
    if (under instanceof Int32Array) lower(place, row, under);
  }
  return true;
}

/** Largest source rank of the layers of tile `index`; null when a tile is not pinned. */
export function tileRank(tiles: Tiles, index: number): number | null {
  const ground = tiles.ground(index);
  const surface = tiles.surface?.(index);
  const canopy = tiles.canopy?.(index);
  if (ground === null || surface === null || canopy === null) return null;
  return max(ground.rank, surface?.rank ?? 0, canopy?.rank ?? 0);
}
