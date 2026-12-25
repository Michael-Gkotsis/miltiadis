/**
 * Words that come letter by letter (M2 plan 1.11).
 *
 * @remarks
 * Owns: `lettersOf`.
 * Does not own: how far they are (`moment.ts`) or painting them.
 * Runs in: every runtime. No DOM.
 */
const segments = new Intl.Segmenter();

/** The first `share` of the letters of `text`, 0 to 1; a letter with its accents counts as one. */
export function lettersOf(text: string, share: number): string {
  if (share >= 1) return text;
  const letters = [...segments.segment(text)].map(({ segment }) => segment);
  return letters.slice(0, Math.floor(letters.length * share)).join('');
}
