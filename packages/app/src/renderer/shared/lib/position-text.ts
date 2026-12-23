import {
  REFERENCE_SYSTEMS,
  referenceText,
  type Geodetic,
  type MgrsRef,
  type ReferenceSystemId,
} from '@miltiadis/domain';

/** A position as the screen shows it, or `null` where the system has no reference for it. */
export function positionText(
  system: ReferenceSystemId,
  at: Geodetic,
  digits: MgrsRef['digits'],
): string | null {
  const text = referenceText(system, at, digits);
  return text.ok ? text.value : null;
}

/**
 * A position as "Copy" puts it on the clipboard. Away from the screen nothing stands beside it, so a
 * reference that is not on WGS 84 carries the name of its system, in a form that go-to reads back.
 */
export function positionCopyText(
  system: ReferenceSystemId,
  at: Geodetic,
  digits: MgrsRef['digits'],
): string | null {
  const text = positionText(system, at, digits);
  const { datum, name } = REFERENCE_SYSTEMS[system];
  return text === null || datum === 'wgs84' ? text : `${text} (${name})`;
}
