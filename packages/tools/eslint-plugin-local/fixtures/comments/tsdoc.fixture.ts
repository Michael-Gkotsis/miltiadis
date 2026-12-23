// @path packages/tools/src/fixture-tsdoc.ts
// Fixture of local/tsdoc-syntax (STD-CMT-19).
/** A plain summary with `code { braces }` inside a code span. */
export const ok = 1;
/**
 * A summary.
 *
 * @remarks
 * Detail goes under remarks.
 *
 * @see docs/plans/M00-foundations.md section 9.2
 */
export const alsoOk = 2;
// @fails local/tsdoc-syntax syntax
/** A stray right brace } in a summary. */
export const braceRight = 3;
// @fails local/tsdoc-syntax syntax
/** A greater-than sign > in a summary. */
export const greaterThan = 4;
