/**
 * The section along a line: what the chart, its readout and its table show (M2 plan 4.13, 8).
 *
 * @remarks
 * Owns: `Section` and its figures.
 * Does not own: the heights (the terrain service) or painting (`paint-section.ts`).
 * Runs in: Electron renderer.
 */

/**
 * UNITS: millimetres above the target. The height at which it would be seen is not told beyond this: a bump right
 * before the eye asks for kilometres, which helps nobody.
 */
export const HIGHEST_TOLD_MM = 1_000_000;

/** What stands on the ground at a station, with an estimated height; `either` where the cells are too coarse to tell. */
export interface StandingObject {
  readonly kind: 'building' | 'trees' | 'either';
  /** Above the ground. */
  readonly heightMm: number;
}

/** UNITS: millimetres. The stations are at equal distances, both ends included. */
export interface Section {
  readonly lengthMm: number;
  /** Side of the cells that the heights come from. */
  readonly cellMm: number;
  /** Null where no height is known. */
  readonly groundMm: readonly (number | null)[];
  /** What stands at each station, in a pack that estimates it; else it is part of the ground, or not known. */
  readonly objects?: readonly (StandingObject | null)[];
  /** The line of sight, with the eye at its left end. */
  readonly lineMm: readonly number[] | null;
  /** How much lower the far end looks because the earth is round; 0 when it is left out. */
  readonly dropMm?: number;
}

export interface SectionFigures {
  readonly lowestMm: number;
  readonly highestMm: number;
  /** Sum of all that goes up, from the left, and of all that goes down. */
  readonly climbMm: number;
  readonly descentMm: number;
}

/** The top of what is at a station: of the object there, else the ground; null where no height is known. */
export function topMmAt({ groundMm, objects }: Section, station: number): number | null {
  const ground = groundMm[station] ?? null;
  return ground === null ? null : ground + (objects?.[station]?.heightMm ?? 0);
}

/** Null when no height is known. */
export function figuresOf({ groundMm }: Section): SectionFigures | null {
  let lowestMm = Infinity;
  let highestMm = -Infinity;
  let climbMm = 0;
  let descentMm = 0;
  let last: number | null = null;
  for (const height of groundMm) {
    if (height !== null) {
      lowestMm = Math.min(lowestMm, height);
      highestMm = Math.max(highestMm, height);
      if (last !== null && height > last) climbMm += height - last;
      if (last !== null && height < last) descentMm += last - height;
    }
    last = height;
  }
  return lowestMm === Infinity ? null : { lowestMm, highestMm, climbMm, descentMm };
}

/** The station nearest to a part of the length, 0 to 1. */
export const stationAt = ({ groundMm }: Section, part: number): number =>
  Math.round(Math.min(1, Math.max(0, part)) * (groundMm.length - 1));

export const distanceMmAt = ({ groundMm, lengthMm }: Section, station: number): number =>
  groundMm.length < 2 ? 0 : (lengthMm * station) / (groundMm.length - 1);

/** At most `count` stations at even steps, both ends among them, for a table. */
export function stationsOf({ groundMm }: Section, count: number): number[] {
  const last = groundMm.length - 1;
  const steps = Math.min(count - 1, last);
  if (steps < 1) return groundMm.map((_, i) => i);
  return Array.from({ length: steps + 1 }, (_, i) => Math.round((i * last) / steps));
}

/**
 * The angle from the eye to the target, in degrees above the horizontal, as an instrument reads it; null
 * without a line of sight.
 */
export function sightAngleOf({ lineMm, lengthMm, dropMm = 0 }: Section): number | null {
  const [from, to] = [lineMm?.[0], lineMm?.at(-1)];
  if (from === undefined || to === undefined || lengthMm <= 0) return null;
  return (Math.atan2(to - from - dropMm, lengthMm) * 180) / Math.PI;
}
