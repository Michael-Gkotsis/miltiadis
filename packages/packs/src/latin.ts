/**
 * Greek text in Latin letters, for identifiers and names of files.
 *
 * @remarks
 * Owns: `latin`.
 * Does not own: what an identifier or a name of a file may hold (`from-files/make-pack.ts`,
 * `steps/originals.ts`).
 * Runs in: every runtime.
 */

const LETTERS: Readonly<Record<string, string>> = Object.fromEntries(
  [
    ...'α:a β:v γ:g δ:d ε:e ζ:z η:i θ:th ι:i κ:k λ:l μ:m ν:n ξ:x ο:o π:p ρ:r σ:s ς:s τ:t υ:y φ:f χ:ch ψ:ps ω:o'.split(
      ' ',
    ),
  ].map((pair) => pair.split(':') as [string, string]),
);

/** `text` without accents, its Greek letters in Latin ones; other letters stay as they are. */
export const latin = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\p{Script=Greek}/gu, (letter) => {
      const small = LETTERS[letter.toLowerCase()] ?? '';
      return letter === letter.toLowerCase()
        ? small
        : small.slice(0, 1).toUpperCase() + small.slice(1);
    });
