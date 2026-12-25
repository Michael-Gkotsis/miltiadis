/**
 * Which viewsheds answer one request: a preview, then a run for each distance band (M2 plan 4.9).
 *
 * @remarks
 * Owns: `viewBands`, `previewBands`: the level, the radii and the blocking surface of each run
 * (`TER-BANDS-V1`).
 * Does not own: the walk (`kernels/ts/viewshed-r2.ts`); the jobs that run the bands and their order on the
 * map.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import { max, min } from '@miltiadis/domain';
import { divCeil } from '@miltiadis/domain/det-math';

/** Cells on a radius that one run covers. */
export const BAND_CELLS = 2048;
/** How much coarser a preview is. */
export const PREVIEW_LEVELS = 3;
/**
 * Cells by which a band reaches under the finer one. The observer and the seam each lie up to 0.71 cell
 * from the centres of the coarser cells that hold them, so without it the seam would have gaps.
 */
const OVERLAP_CELLS = 2;

/** One run. Radii are in cells of its own level. */
export interface ViewBand {
  readonly level: number;
  readonly radiusCells: number;
  /** Cells nearer than this are left to the finer band. */
  readonly innerRadiusCells: number;
  /** The highest cells block, so a coarse cell hides rather than shows too much. */
  readonly isHighest: boolean;
}

/**
 * The runs of a viewshed of `radiusCells` cells of `level`, the finest first.
 *
 * @remarks
 * Where two bands overlap the finer one counts. `lastLevel`, the coarsest one of the grid, is a single tile,
 * so its run covers the whole grid.
 */
export function viewBands(level: number, radiusCells: number, lastLevel: number): ViewBand[] {
  const bands: ViewBand[] = [];
  let left = max(1, radiusCells);
  for (let at = level; at <= lastLevel; at += 1) {
    const isFirst = at === level;
    bands.push({
      level: at,
      radiusCells: min(left, BAND_CELLS),
      innerRadiusCells: isFirst ? 0 : BAND_CELLS / 2 - OVERLAP_CELLS,
      isHighest: !isFirst,
    });
    if (left <= BAND_CELLS) break;
    left = divCeil(left, 2);
  }
  return bands;
}

/** The runs of the quick first answer: the same viewshed on a grid with an eighth of the cells a side. */
export function previewBands(level: number, radiusCells: number, lastLevel: number): ViewBand[] {
  const coarse = min(level + PREVIEW_LEVELS, lastLevel);
  return viewBands(coarse, divCeil(radiusCells, 1 << (coarse - level)), lastLevel);
}
