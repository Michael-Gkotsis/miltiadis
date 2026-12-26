import {
  REFERENCE_SYSTEMS,
  referenceText,
  type Geodetic,
  type MgrsRef,
  type ReferenceSystemId,
} from '@miltiadis/domain';

/**
 * A position as the screen shows it in a system, or why it has no reference: it lies outside the area
 * where the system is used, or (MGRS) beyond 80 degrees south or 84 north.
 */
export type PositionText =
  { readonly text: string } | { readonly text: null; readonly isOutsideArea: boolean };

export function positionText(
  system: ReferenceSystemId,
  at: Geodetic,
  digits: MgrsRef['digits'],
): PositionText {
  const text = referenceText(system, at, digits);
  return text.ok
    ? { text: text.value }
    : { text: null, isOutsideArea: text.error.code === 'geo.out-of-area' };
}

/** The name of a reference system as a text of the language says it; the clipboard keeps the short Latin one. */
export function systemName(system: ReferenceSystemId, locale: string): string {
  return locale === 'el' && system === 'ggrs87-tm87' ? 'ΕΓΣΑ87' : REFERENCE_SYSTEMS[system].name;
}

/**
 * A position as "Copy" puts it on the clipboard. Away from the screen nothing stands beside it, so the
 * reference carries the name of its system, in a form that go-to reads back, or refuses while another system is chosen.
 * `null` where the system has no reference for the place.
 */
export function positionCopyText(
  system: ReferenceSystemId,
  at: Geodetic,
  digits: MgrsRef['digits'],
): string | null {
  const { text } = positionText(system, at, digits);
  const { name } = REFERENCE_SYSTEMS[system];
  return text === null ? null : `${text} (${name})`;
}

/** Latitude and longitude on WGS 84, to a metre, as phones, GPS units and map pages take them: `38.54012, 23.96047`. */
export const degreesText = ({ latDeg, lonDeg }: Geodetic): string =>
  `${latDeg.toFixed(5)}, ${lonDeg.toFixed(5)}`;
