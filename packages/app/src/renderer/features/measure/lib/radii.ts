/**
 * Reading the typed radii of range rings.
 *
 * @remarks
 * Owns: the text form: whole metres separated by commas or spaces.
 * Does not own: the limits' home, which is the setting `map.rings.radiiM` in domain.
 * Runs in: Electron renderer.
 */
import { SettingSchemas } from '@miltiadis/domain';

/** The radii of `text`, or `null` when it is none that the setting takes. */
export function radiiOf(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter((part) => part !== '');
  if (parts.length === 0 || !parts.every((part) => /^\d+$/.test(part))) return null;
  const read = SettingSchemas['map.rings.radiiM'].safeParse(parts.map(Number));
  return read.success ? read.data : null;
}
