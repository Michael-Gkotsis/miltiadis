/**
 * Domain core shared by every runtime.
 *
 * @remarks
 * Owns: brands, `Result`, errors, byte helpers, the `Hasher` port, the exact-`Math` module and the schemas of the persisted files (the schemas arrive with M00-T09).
 * Does not own: anything that touches a database, the DOM or Node; formatting for people; test helpers (sub-path `@miltiadis/domain/testing`).
 * Runs in: every runtime (Web Worker, Node, utility process, renderer, main).
 *
 * INVARIANT: this package imports no other workspace package; Zod is its only run-time dependency (from M00-T09).
 *
 * @see docs/plans/M00-foundations.md sections 2.2 and 7.1
 *
 * @packageDocumentation
 */

export type { Brand } from './core/brand.ts';
export type { Result } from './core/result.ts';
export { err, ok } from './core/result.ts';
export type { DataErrorWhere, ErrorData, ErrorDetails } from './core/errors.ts';
export { AbortError, DataError, InvariantError, UserError } from './core/errors.ts';
export { assertNever } from './core/assert-never.ts';
export { assertLittleEndian } from './bytes/endian.ts';
export { fromHex, toHex } from './bytes/hex.ts';
export type { CompressFn, Hasher, HasherFactory } from './hash/hasher.ts';
export { compressTs, createSha256, sha256 } from './hash/sha256.ts';
export {
  abs,
  ceil,
  clz32,
  floor,
  fround,
  imul,
  max,
  min,
  round,
  sign,
  sqrt,
  trunc,
} from './det-math/exact.ts';
