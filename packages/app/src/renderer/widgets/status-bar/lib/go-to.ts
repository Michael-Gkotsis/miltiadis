/**
 * Reading what was typed into go-to, with the message for a text that is no position (M1 plan 4.13,
 * 8).
 *
 * @remarks
 * Owns: which problem each refusal of the domain's parser is, for the form to put in words.
 * Does not own: the forms that are accepted and the datum each is read on (`parseReferenceText` of
 * domain) or moving the map.
 * Runs in: Electron renderer.
 */
import {
  parseReferenceText,
  type CoordError,
  type Geodetic,
  type ReferenceSystemId,
} from '@miltiadis/domain';

const PROBLEMS = {
  'coord.syntax': 'syntax',
  'coord.range': 'range',
  'coord.zone': 'zone',
  'coord.grid-mismatch': 'otherSystem',
  'coord.degrees-datum': 'degreesDatum',
  'mgrs.syntax': 'mgrsSyntax',
  'mgrs.zone': 'mgrsZone',
  'mgrs.band': 'mgrsBand',
  'mgrs.letters': 'mgrsSquare',
  'mgrs.digits': 'mgrsDigits',
  'mgrs.polar': 'mgrsPolar',
} as const satisfies Record<CoordError['code'], string>;

/** Why a text is no position, as the last part of its message key under `goTo.error`. */
export type GoToProblem = (typeof PROBLEMS)[CoordError['code']];

export type GoToRead =
  | { readonly ok: true; readonly position: Geodetic }
  | { readonly ok: false; readonly problem: GoToProblem };

/** The position that `text` names under the setting `system`, or why it names none. */
export function readGoTo(text: string, system: ReferenceSystemId): GoToRead {
  const read = parseReferenceText(text, system);
  return read.ok
    ? { ok: true, position: read.value.position }
    : { ok: false, problem: PROBLEMS[read.error.code] };
}
