// @path packages/sim/src/digest/jsdoc-exports.ts
/**
 * Fixture of the jsdoc rules of STD-CMT-19 in an engine file.
 *
 * @remarks
 * Owns: the fixture.
 * Does not own: anything.
 * Runs in: Node.
 */

/** Hashes the blocks of `input` into a digest of 32 bytes. */
export function documented(input: Uint8Array): Uint8Array {
  return input;
}

// @fails jsdoc/require-jsdoc
export function undocumented(input: Uint8Array): Uint8Array {
  return input;
}

// @fails jsdoc/require-jsdoc
export interface Undocumented {
  readonly a: number;
}

// @fails jsdoc/require-jsdoc
export type UndocumentedAlias = number;

function internalNeedsNoDoc(): number {
  return 1;
}

// @fails jsdoc/require-throws
/** Hashes the blocks of `input` into a digest of 32 bytes. */
export function throwsWithoutSaying(input: Uint8Array): Uint8Array {
  throw new RangeError('empty');
}

/**
 * Hashes the blocks of `input` into a digest of 32 bytes.
 *
 * @throws RangeError when `input` is empty.
 */
export function throwsAndSaysSo(input: Uint8Array): Uint8Array {
  if (input.length === 0) throw new RangeError('empty');
  return input;
}

// @fails jsdoc/informative-docs
/** Get the digest. */
export function getDigest(): number {
  return internalNeedsNoDoc();
}

/**
 * Hashes the blocks of `input` into a digest of 32 bytes.
 *
 * @param input - Padded to a multiple of 64 bytes by the caller.
 */
export function paramWithoutType(input: Uint8Array): Uint8Array {
  return input;
}

/**
 * Hashes the blocks of `input` into a digest of 32 bytes.
 *
 * // @fails jsdoc/no-types
 * // @fails local/tsdoc-syntax syntax
 * @param {Uint8Array} input - the bytes
 */
export function paramWithType(input: Uint8Array): Uint8Array {
  return input;
}

/**
 * Hashes the blocks of `input` into a digest of 32 bytes.
 *
 * // @fails jsdoc/check-tag-names
 * // @fails local/tsdoc-syntax syntax
 * @unknowntag nothing
 */
export function unknownTag(input: Uint8Array): Uint8Array {
  return input;
}
