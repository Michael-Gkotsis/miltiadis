/**
 * How places, sizes and texts of the interface become what an entry of a project takes, and back.
 *
 * @remarks
 * Owns: rounding to whole units, and holding a value at the end of what an entry takes.
 * Does not own: the limits, which stand with the entries (`../schemas/`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: whatever goes in, what comes out can be saved and read back: work is never refused for a
 * figure that is out of range or a text that is too long.
 */
import { max, min, round } from '../det-math/exact.ts';
import type { Geodetic } from '../geo/geodetic.ts';

/** UNITS: 10^-8 degree in one degree. */
export const E8 = 100_000_000;
const MILLI = 1000;
const TURN = 360 * MILLI;

/** The whole number nearest to `value`, from `least` to `most`; `least` for what is no number. */
export const heldWhole = (value: number, least: number, most: number): number =>
  // The zero that is added makes a plain zero of a negative one.
  value > least ? max(least, min(most, round(value))) + 0 : least;

/** Latitude and longitude, in 10^-8 degree. */
export const savedPlace = ({ latDeg, lonDeg }: Geodetic): [latE8: number, lonE8: number] => [
  heldWhole(latDeg * E8, -90 * E8, 90 * E8),
  heldWhole(lonDeg * E8, -180 * E8, 180 * E8),
];

/** The place that `savedPlace` made these numbers of. */
export const placeOfSaved = ([latE8 = 0, lonE8 = 0]: readonly number[]): Geodetic => ({
  latDeg: latE8 / E8,
  lonDeg: lonE8 / E8,
});

/** A direction in thousandths of a degree, from 0 to 359,999. */
export function savedTurn(deg: number): number {
  const turned = heldWhole((deg % 360) * MILLI, -TURN, TURN);
  return (turned + TURN) % TURN;
}

/** `typed`, cut where it is longer than an entry takes, and never in the middle of a character. */
export const savedText = (typed: string, most: number): string =>
  typed.length <= most ? typed.toWellFormed() : typed.slice(0, most).toWellFormed();
