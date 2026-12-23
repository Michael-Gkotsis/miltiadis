/**
 * `Range` header parsing for mounted roots (M0 plan 4.6).
 *
 * @remarks
 * Owns: `parseRange`, which turns one `Range` header and a file size into the answer the handler gives.
 * Does not own: opening the stream or building the response (`handler.ts`).
 * Runs in: Electron main.
 *
 * Accepted: one range, in the forms `bytes=a-b`, `bytes=a-` and `bytes=-n` (RFC 9110 section 14.1.2). A
 * multi-range or malformed header is ignored, which the RFC permits, and the whole file is served.
 */

/** What to answer for a `Range` header. */
export type RangeAnswer =
  | { readonly kind: 'full' }
  | { readonly kind: 'partial'; readonly start: number; readonly end: number }
  | { readonly kind: 'unsatisfiable' };

const SINGLE_RANGE = /^bytes=(\d{1,15})-(\d{0,15})$|^bytes=-(\d{1,15})$/i;

/**
 * The answer for `header` on a file of `size` bytes. `end` is inclusive and never reaches `size`.
 * A missing header is `full`.
 */
export function parseRange(header: string | null, size: number): RangeAnswer {
  if (header === null) return { kind: 'full' };
  const match = SINGLE_RANGE.exec(header);
  if (match === null) return { kind: 'full' };
  const [, first, last, suffix] = match;
  if (suffix !== undefined) {
    const length = Number(suffix);
    if (length === 0 || size === 0) return { kind: 'unsatisfiable' };
    return { kind: 'partial', start: Math.max(0, size - length), end: size - 1 };
  }
  const start = Number(first);
  if (last === undefined || last === '') {
    return start >= size ? { kind: 'unsatisfiable' } : { kind: 'partial', start, end: size - 1 };
  }
  const end = Number(last);
  if (end < start) return { kind: 'full' }; // invalid syntax: ignored
  if (start >= size) return { kind: 'unsatisfiable' };
  return { kind: 'partial', start, end: Math.min(end, size - 1) };
}
