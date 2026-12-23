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

/**
 * A position as "Copy" puts it on the clipboard. Away from the screen nothing stands beside it, so a
 * reference that is not on WGS 84 carries the name of its system, in a form that go-to reads back.
 * `null` where the system has no reference for the place.
 */
export function positionCopyText(
  system: ReferenceSystemId,
  at: Geodetic,
  digits: MgrsRef['digits'],
): string | null {
  const { text } = positionText(system, at, digits);
  const { datum, name } = REFERENCE_SYSTEMS[system];
  return text === null || datum === 'wgs84' ? text : `${text} (${name})`;
}
