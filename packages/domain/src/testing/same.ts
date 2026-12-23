/**
 * Equality of plain values for the port suites, which return findings instead of asserting.
 *
 * @remarks
 * Owns: `same`.
 * Does not own: the suites (`settings-contract.ts`, `pack-catalogue-contract.ts`).
 * Runs in: every runtime (tests and tools). No DOM, no Node imports.
 */

/** Whether two plain values are equal, whatever the order of their keys. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) =>
      same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}
