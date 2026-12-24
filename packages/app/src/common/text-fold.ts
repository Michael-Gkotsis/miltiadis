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
