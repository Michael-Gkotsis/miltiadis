/**
 * The value schemas that several file formats share: a digest, a time, a bounded whole number, text that a
 * planner typed, and places on the globe.
 *
 * @remarks
 * Owns: `Sha256Hex` and `EpochMs` (M0 plan 3.1 to 3.5), and `whole`, `text` and `Places` of the project file.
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

/** A whole number from `low` to `high`. */
export const whole = (low: number, high: number): z.ZodMiniNumber =>
  z.number().check(z.int(), z.gte(low), z.lte(high));

/** Text that a planner typed. The limit is above that of every field in the interface. */
export const text = (most: number): z.ZodMiniString =>
  z.string().check(
    z.maxLength(most),
    z.refine((value) => value.isWellFormed()),
  );

/** The most places of one line of a project. */
export const MAX_PLACES = 500_000;

/** From `least` to `most` places in 10^-8 degree, as one list: latitude, longitude, latitude and so on. */
export const Places = (least: number, most: number): z.ZodMiniArray<z.ZodMiniNumber> =>
  z.array(whole(-18_000_000_000, 18_000_000_000)).check(
    z.minLength(2 * least),
    z.maxLength(2 * most),
    z.refine(
      (list) =>
        list.length % 2 === 0 &&
        list.every((e8, i) => i % 2 === 1 || (e8 >= -9_000_000_000 && e8 <= 9_000_000_000)),
    ),
  );
