// @path packages/tools/src/fixture-suppression.ts
// Fixture of local/suppression-reason (STD-CMT-13).
// eslint-disable-next-line no-console -- SAFETY: the command line prints its result.
console.log('ok');
// eslint-disable-next-line no-console -- SAFETY: a reason that wraps onto two words
console.log('ok');
console.log('ok'); // eslint-disable-line no-console -- SAFETY: same, on the line itself
// @fails local/suppression-reason noReason
// eslint-disable-next-line no-console
console.log('no reason');
// @fails local/suppression-reason noReason
// eslint-disable-next-line no-console -- because I said so
console.log('a reason that is not a SAFETY reason');
// @fails local/suppression-reason noReason
// eslint-disable-next-line no-console -- SAFETY:
console.log('an empty reason');
// @fails local/suppression-reason noReason
console.log('no reason on the line'); // eslint-disable-line no-console
// @fails local/suppression-reason fileWide
/* eslint-disable no-console -- SAFETY: a file-wide disable is never allowed here */
console.log('file-wide');
/* eslint-enable no-console */

// @path packages/terrain/src/generated.ts
// GENERATED: gen-abi.ts from abi.json
/* eslint-disable -- SAFETY: generated file */
export const generated = 1;
