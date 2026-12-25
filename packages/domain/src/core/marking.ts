/**
 * The marking that an output of the map part carries (`docs/plans/map-finish.md` section 7).
 *
 * @remarks
 * Owns: `outputMarking`, the one answer for printed pages, pictures, videos and exchanged files.
 * Does not own: the field of the project that holds the marking; the setting and the line for placeholder
 * values that M3 adds here; where an output shows it.
 * Runs in: every runtime. No DOM, no Node imports.
 */

/** The marking to show on one line, or null when the project has none: the output then says nothing. */
export function outputMarking(ofProject: string): string | null {
  const line = ofProject.replace(/\s+/gu, ' ').trim();
  return line === '' ? null : line;
}
