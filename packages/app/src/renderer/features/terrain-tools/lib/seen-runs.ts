/**
 * Which parts of a line are seen from a place (M2 plan, T62).
 *
 * @remarks
 * Owns: the runs of one class along the stations of a line, and the length of each class.
 * Does not own: the class of a station (the terrain service) or drawing them (`paint-section.ts`,
 * `seen-overlay.ts`).
 * Runs in: Electron renderer.
 */
import type { SightClass } from '@miltiadis/terrain';

export type SeenClass = 'seen' | 'uncertain' | 'probablyHidden' | 'hidden' | 'unknown';
export const SEEN_CLASSES: readonly SeenClass[] = [
  ...(['seen', 'uncertain', 'probablyHidden', 'hidden', 'unknown'] as const),
];

/** Both ends are parts of the length, 0 to 1. */
export interface SeenRun {
  readonly from: number;
  readonly to: number;
  readonly class: SeenClass;
}

export const seenClassOf = (sight: SightClass): SeenClass =>
  sight === 'visible'
    ? 'seen'
    : sight === 'marginal-visible' || sight === 'marginal-hidden'
      ? 'uncertain'
      : sight === 'probably-hidden'
        ? 'probablyHidden'
        : sight;

/** One class ends half way to the next station, since nothing is known between two. */
export function seenRunsOf(classes: readonly SeenClass[]): readonly SeenRun[] {
  const last = classes.length - 1;
  const runs: SeenRun[] = [];
  let from = 0;
  for (const [i, each] of classes.entries()) {
    if (classes[i + 1] === each) continue;
    const to = i >= last ? 1 : (i + 0.5) / last;
    runs.push({ from, to, class: each });
    from = to;
  }
  return runs;
}

/** By class, in the unit of `length`. */
export function seenLengthsOf(
  runs: readonly SeenRun[],
  length: number,
): Readonly<Record<SeenClass, number>> {
  const sums = { seen: 0, uncertain: 0, probablyHidden: 0, hidden: 0, unknown: 0 };
  for (const { from, to, class: each } of runs) sums[each] += (to - from) * length;
  return sums;
}
