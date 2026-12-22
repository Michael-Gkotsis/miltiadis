/**
 * The two value schemas that several file formats share: a SHA-256 digest and a wall-clock time.
 *
 * @remarks
 * Owns: `Sha256Hex` and `EpochMs` (M0 plan 3.1 to 3.5).
 * Does not own: the formats that use them, or the hashing itself (`../hash/sha256.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Part of the schemas sub-project, which compiles with `isolatedDeclarations` off (STD-TS-12): the
 * declared types are inferred from the Zod expressions.
 *
 * @see docs/plans/M00-foundations.md section 3
 */
import * as z from 'zod/mini';

/** A SHA-256 digest as 64 lower-case hexadecimal characters. */
export const Sha256Hex = z
  .string()
  .check(
    z.regex(/^[0-9a-f]{64}$/),
    z.describe('A SHA-256 digest: 64 lower-case hexadecimal characters.'),
  );

/** A wall-clock time in whole milliseconds since 1970-01-01T00:00:00Z. Never part of a digest. */
export const EpochMs = z
  .number()
  .check(
    z.int(),
    z.gte(0),
    z.describe('Wall-clock time in whole milliseconds since the Unix epoch.'),
  );
