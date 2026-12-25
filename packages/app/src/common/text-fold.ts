/**
 * The one fold of text for search and for sorting by name (DB-30).
 *
 * @remarks
 * Owns: `foldText`: decompose, drop combining marks, lower case, final sigma to sigma, recompose.
 * Text is folded before it is indexed and before it is matched, and `item.sort_name` holds it, so a
 * planner who types capitals, which in Greek carry no accent, finds the accented name.
 * Does not own: the search index or the queries (`../main/storage/`).
 * Runs in: Electron main, its database thread and the renderer. No DOM, no Node imports.
 *
 * INVARIANT: folding folded text changes nothing, which the contract of a stored sort name relies on.
 */

/** `text` as it is indexed, matched and sorted by. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replaceAll('ς', 'σ')
    .normalize('NFC');
}

/**
 * How well a name fits what was typed: 0 for the whole name, 1 for its start, 2 for the start of a word in
 * it, 3 for a part of one, null where it does not. Both are folded (`foldText`).
 */
export function textFit(name: string, wanted: string): number | null {
  if (name === wanted) return 0;
  const at = name.indexOf(wanted);
  if (at < 0) return null;
  if (at === 0) return 1;
  return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted)) ? 2 : 3;
}
