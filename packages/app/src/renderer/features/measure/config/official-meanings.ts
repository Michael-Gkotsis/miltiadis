/**
 * What a published standard says that a sign means (ADR-0074).
 *
 * @remarks
 * Owns: which signs can have an official meaning, and that none is shown without its source.
 * Does not own: the meanings that planners give to their own types (`../model/own-types.ts`).
 * Runs in: Electron renderer.
 *
 * The meanings are in `official-meanings.json` and nowhere else: `null` until one is given, then its
 * words, its source and the edition, as in
 * `{ "meaning": "...", "source": "MIL-STD-2525", "edition": "E, 2.1.4" }`. A sign that is missing there, or
 * a meaning without its source, is a type error, and one whose source or edition is empty is not shown.
 */
import type { Fill, LineLook } from '../model/look.ts';
import type { MarkerIcon, Measurement, Paint } from '../model/measurement.ts';
import given from './official-meanings.json';

export interface OfficialMeaning {
  readonly meaning: string;
  readonly source: string;
  /** With the place in it, so that anyone can look it up. */
  readonly edition: string;
}

export type Sign =
  `line.${LineLook}` | `fill.${Exclude<Fill, 'none'>}` | `paint.${Paint}` | `marker.${MarkerIcon}`;

const MEANINGS: Readonly<Record<Sign, OfficialMeaning | null>> = given;

/** `given` if it says what it means and where that is written; without a source it is not official. */
export const sourced = (given: OfficialMeaning | null): OfficialMeaning | null =>
  given !== null && [given.meaning, given.source, given.edition].every((each) => each.trim() !== '')
    ? given
    : null;

export const officialMeaningOf = (sign: Sign): OfficialMeaning | null => sourced(MEANINGS[sign]);

/** The signs that a drawing is made of; `null` for what it does not have. */
export const signsOf = ({
  look,
  paint,
  marker,
}: Pick<Measurement, 'look' | 'paint' | 'marker'>) => ({
  line: `line.${look.line}` as const,
  fill: look.fill === 'none' ? null : (`fill.${look.fill}` as const),
  paint: paint === null ? null : (`paint.${paint}` as const),
  marker: marker === null ? null : (`marker.${marker.icon}` as const),
});
