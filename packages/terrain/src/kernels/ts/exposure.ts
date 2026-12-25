/**
 * By how many observers each cell of an area is seen: the classes of several viewsheds, counted together. The
 * TypeScript twin of `crates/tk-core/src/exposure.rs` (M5 plan 4.8, brought forward to M2 as T63).
 *
 * @remarks
 * Owns: the word of a counted cell (`EXPOSURE_SHIFT`); `addRowTs`, which adds one row of one viewshed to it.
 * Does not own: the class of a texel (`classify.ts`); which viewsheds are counted and where they lie.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: sums of whole numbers, so neither the order of the observers nor that of the rows can change an
 * answer. Test: `exposure.parity.test.ts`.
 */
import { max } from '@miltiadis/domain';
import { CLEARANCE_CLASS, classOf } from './classify.ts';

/** Most observers of one count: every count then fits its byte. */
export const MAX_VIEWS = 64;

/** Where the counts lie in the word of a cell: by how many observers it is seen, and so on. */
export const EXPOSURE_SHIFT = { seen: 0, marginal: 8, hidden: 16, unknown: 24 } as const;

/** What a cell adds to its word, by its class; one that was not asked for adds nothing. */
const ONE_OF = new Uint32Array(16);
ONE_OF[CLEARANCE_CLASS.seen] = 1 << EXPOSURE_SHIFT.seen;
ONE_OF[CLEARANCE_CLASS.marginalSeen] = 1 << EXPOSURE_SHIFT.marginal;
ONE_OF[CLEARANCE_CLASS.marginalHidden] = 1 << EXPOSURE_SHIFT.marginal;
ONE_OF[CLEARANCE_CLASS.hidden] = 1 << EXPOSURE_SHIFT.hidden;
ONE_OF[CLEARANCE_CLASS.unknown] = 1 << EXPOSURE_SHIFT.unknown;

/** The part of a viewshed that lies in one row of the area. */
export interface ViewRow {
  /** The texels of the row, all of them. */
  readonly texels: Uint32Array;
  /** The column of the area in which the first texel lies; below 0 when it lies west of the area. */
  readonly col: number;
}

/**
 * Adds a viewshed's part of one row to the words of that row, for a target `targetMm` above the ground. Gives
 * how many cells both have. At most `MAX_VIEWS` viewsheds may be added to a row.
 */
export function addRowTs(
  { texels, col }: ViewRow,
  targetMm: number,
  margins: ArrayLike<number>,
  to: Uint32Array,
): number {
  const first = max(0, -col);
  let shared = 0;
  for (let i = first; i < texels.length && col + i < to.length; i += 1) {
    const at = col + i;
    to[at] = (to[at] ?? 0) + (ONE_OF[classOf(texels[i] ?? 0, targetMm, margins)] ?? 0);
    shared += 1;
  }
  return shared;
}
