/**
 * What kept lines and views, and their places, are called (M2 plan, T31).
 *
 * @remarks
 * Owns: the usual names where none was typed.
 * Does not own: the words of a language, which the caller passes.
 * Runs in: Electron renderer.
 */
import type { Kept } from '../model/kept.ts';
import type { TerrainTool } from '../model/tool-points.ts';

export interface NameWords {
  /** The place of a view. */
  readonly observer: string;
  /** Such as "Line of sight 2". */
  readonly numbered: (kind: TerrainTool, number: number) => string;
}

export interface PlaceNames {
  readonly a: string;
  readonly b: string;
}

const typed = (name: string, usual: string): string => (name.trim() === '' ? usual : name.trim());

/** The names of the places; of a line or a view that is not kept, the usual ones. */
export function placeNames(
  kept: Pick<Kept, 'kind' | 'names'> | undefined,
  { observer }: Pick<NameWords, 'observer'>,
): PlaceNames {
  const usual = kept?.kind === 'view' ? observer : 'A';
  return { a: typed(kept?.names.a ?? '', usual), b: typed(kept?.names.b ?? '', 'B') };
}

export const titleOf = (
  { kind, number, label }: Pick<Kept, 'kind' | 'number' | 'label'>,
  { numbered }: Pick<NameWords, 'numbered'>,
): string => typed(label, numbered(kind, number));
