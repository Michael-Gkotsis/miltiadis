/**
 * Which cells of a viewshed are seen when the target has a certain height. The TypeScript twin of
 * `crates/tk-core/src/classify.rs` (M2 plan 4.6).
 *
 * @remarks
 * Owns: `CLEARANCE_CLASS`; `classOf` and `classifyTs`, which read the classes off the texels of a viewshed;
 * `classOfSight`.
 * Does not own: the texels (`viewshed-r2.ts`, `viewshed-r3.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-MARGIN-V2): a gap within the margin of the worst source on the ray is marginal. A texel does
 * not hold the gap, so it is estimated from the critical sample: exact as the gap nears 0.
 *
 * DETERMINISM: integers only. Test: `viewshed-r3.parity.test.ts`.
 */
import { abs } from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import { LOS_FLAG, RANK_NOT_STATED } from './los.ts';
import { REQUIRED_CM } from './viewshed-r2.ts';

/** What a cell is for a target of one height. */
export const CLEARANCE_CLASS = {
  /** No answer was asked for. */
  notComputed: 0,
  /** Seen for certain. */
  seen: 1,
  /** Seen, by no more than the margin. */
  marginalSeen: 2,
  /** Hidden, by no more than the margin. */
  marginalHidden: 3,
  /** Hidden for certain. */
  hidden: 4,
  /** A height on the way is not known. */
  unknown: 15,
} as const;

const classFor = (isSeen: boolean, isMarginal: boolean): number => {
  if (isMarginal) return isSeen ? CLEARANCE_CLASS.marginalSeen : CLEARANCE_CLASS.marginalHidden;
  return isSeen ? CLEARANCE_CLASS.seen : CLEARANCE_CLASS.hidden;
};

/** The class that the flags of a sight line say. */
export const classOfSight = (flags: number): number =>
  (flags & LOS_FLAG.unknown) !== 0
    ? CLEARANCE_CLASS.unknown
    : classFor((flags & LOS_FLAG.visible) !== 0, (flags & LOS_FLAG.marginal) !== 0);

/** The class of a texel for a target `targetMm` above the ground. */
export function classOf(texel: number, targetMm: number, margins: ArrayLike<number>): number {
  const required = (texel << 16) >> 16;
  if (required === REQUIRED_CM.notComputed) return CLEARANCE_CLASS.notComputed;
  if (required === REQUIRED_CM.unknown) return CLEARANCE_CLASS.unknown;
  const crit = (texel >>> 16) & 0xff;
  const rank = (texel >>> 24) & 0xf;
  // Nothing stands between neighbours, so no error can hide one from the other.
  if (required === REQUIRED_CM.lowest && crit === 0) return CLEARANCE_CLASS.seen;
  const spare = targetMm - 10 * required;
  const gap = divFloor(spare * crit, 255);
  return classFor(spare >= 0, rank !== RANK_NOT_STATED && abs(gap) <= (margins[rank] ?? 0));
}

/**
 * Writes the class of each texel for a target `targetMm` above the ground; gives the cells of each class by
 * its number.
 */
export function classifyTs(
  texels: Uint32Array,
  targetMm: number,
  margins: ArrayLike<number>,
  out: Uint8Array,
): Uint32Array {
  const cells = new Uint32Array(16);
  for (let i = 0; i < texels.length; i += 1) {
    const found = classOf(texels[i] ?? 0, targetMm, margins);
    out[i] = found;
    cells[found] = (cells[found] ?? 0) + 1;
  }
  return cells;
}
