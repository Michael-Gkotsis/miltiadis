/**
 * The area in which several viewsheds are counted, and the one level that answers them all (M2 plan 4.16).
 *
 * @remarks
 * Owns: `exposureArea`: the level, the window of each viewshed and the area round them; the
 * classes of a cell by how many see it (`classTable`, `classifyExposure`); the limits of one count.
 * Does not own: the viewsheds and the count itself (`terrain-service.ts`, `../kernels/ts/exposure.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-EXPOSURE-V1): all viewsheds of a count have the cells of one level, the finest that has
 * measured heights at a place and on which they fit the limits. The limits are fixed and do not follow the
 * memory of the computer, so the same question has the same answer everywhere.
 */
import { max, min } from '@miltiadis/domain';
import { MAX_VIEWS } from '../kernels/ts/exposure.ts';
import { BAND_CELLS } from '../jobs/view-bands.ts';

/** Cells of the area, at most: those of one viewshed of the longest radius. */
const MAX_AREA_CELLS = (2 * BAND_CELLS + 1) * (2 * BAND_CELLS + 1);
/** Bytes that the viewsheds of one count take together, at most: one of the longest radius has room. */
const MAX_VIEW_BYTES = 4 * MAX_AREA_CELLS;

/** Cells of a level, from the south-west one. */
export interface CellBox {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

/** A viewshed on one level: its observer's cell and its radius in cells. */
export interface ViewCells {
  readonly cols: number;
  readonly rows: number;
  readonly obsCol: number;
  readonly obsRow: number;
  readonly radiusCells: number;
}

/** The cells of a viewshed that lie on the grid. */
export function windowOf({ cols, rows, obsCol, obsRow, radiusCells }: ViewCells): CellBox {
  const [col, row] = [max(0, obsCol - radiusCells), max(0, obsRow - radiusCells)];
  return {
    col,
    row,
    cols: min(cols, obsCol + radiusCells + 1) - col,
    rows: min(rows, obsRow + radiusCells + 1) - row,
  };
}

/** The smallest box round all of them. */
function boxRound(boxes: readonly CellBox[]): CellBox {
  const col = boxes.reduce((least, box) => min(least, box.col), Infinity);
  const row = boxes.reduce((least, box) => min(least, box.row), Infinity);
  return {
    col,
    row,
    cols: boxes.reduce((most, box) => max(most, box.col + box.cols), 0) - col,
    rows: boxes.reduce((most, box) => max(most, box.row + box.rows), 0) - row,
  };
}

/** The level that answers, and the area on it; undefined when not even `lastLevel` is coarse enough. */
export function exposureArea(
  viewsAt: (level: number) => readonly ViewCells[],
  firstLevel: number,
  lastLevel: number,
): { readonly level: number; readonly area: CellBox } | undefined {
  for (let level = firstLevel; level <= lastLevel; level += 1) {
    const views = viewsAt(level);
    if (views.some(({ radiusCells }) => radiusCells > BAND_CELLS)) continue;
    const boxes = views.map(windowOf);
    const area = boxRound(boxes);
    const bytes = boxes.reduce((sum, { cols, rows }) => sum + 4 * cols * rows, 0);
    if (bytes <= MAX_VIEW_BYTES && area.cols * area.rows <= MAX_AREA_CELLS) return { level, area };
  }
  return undefined;
}

/** Words of the table that `classTable` makes. */
export const CLASS_TABLE_WORDS: number = MAX_VIEWS + 2;
/** The class of a cell that lies in no viewshed. */
export const NO_CLASS = 255;

/** The classes behind those of `steps`: seen by none for certain, hidden from all, not known. */
const [UNCERTAIN, HIDDEN, UNKNOWN, PROBABLE] = [0, 1, 2, 3];
/** How many classes a count with these steps has. */
export const classesOf = (steps: readonly number[]): number => steps.length + 4;
/** The class of a cell that is hidden from all, and the one where only estimated objects hide it. */
export const hiddenClassesOf = (
  steps: readonly number[],
): { readonly hidden: number; readonly probable: number } => ({
  hidden: steps.length + HIDDEN,
  probable: steps.length + PROBABLE,
});

/** By how many see a cell its class, then the number of steps. */
export function classTable(steps: readonly number[]): number[] {
  const last = (seen: number): number => steps.findLastIndex((step) => seen >= step);
  return [...Array.from({ length: CLASS_TABLE_WORDS - 1 }, (_, seen) => last(seen)), steps.length];
}

/** Whether they are ascending, start at 1 and leave room for the other classes among the looks of a map. */
export const areSteps = (steps: readonly number[]): boolean =>
  steps[0] === 1 &&
  classesOf(steps) <= 16 &&
  steps.every((step, i) => i === 0 || step > (steps[i - 1] ?? 0));

/** Writes the class of each cell and adds it to `counts`; `words` are those of `../kernels/ts/exposure.ts`. */
export function classifyExposure(
  words: Uint32Array,
  table: Uint32Array,
  classes: Uint8Array,
  counts: Uint32Array,
): void {
  const others = table[CLASS_TABLE_WORDS - 1] ?? 0;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] ?? 0;
    if (word === 0) {
      classes[i] = NO_CLASS;
      continue;
    }
    const seen = word & 0xff;
    let at = table[seen] ?? 0;
    if (seen === 0) {
      at = others + UNKNOWN;
      if ((word & 0xff_0000) !== 0) at = others + HIDDEN;
      if ((word & 0xff00) !== 0) at = others + UNCERTAIN;
    }
    classes[i] = at;
    counts[at] = (counts[at] ?? 0) + 1;
  }
}
