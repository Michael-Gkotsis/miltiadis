/**
 * Branded types: a unit or an id that the compiler keeps apart from a plain number or string.
 *
 * @remarks
 * Owns: the `Brand` type (STD-TS-05).
 * Does not own: any particular brand. The module that owns a unit declares its brand and is the one
 * place that casts to it; Zod schemas apply brands at the file boundary (M00-T09).
 * Runs in: every runtime; types only, no run-time code.
 *
 * Proved by `brand.type.test.ts` (Vitest type-check mode): two brands do not mix, and a plain value
 * is not a branded one.
 */

/**
 * `T` marked with the brand `B`. A `Brand<number, 'Mm'>` is still a number for arithmetic, but a plain
 * number or a `Brand<number, 'Cm'>` cannot be passed where it is expected.
 */
export type Brand<T, B extends string> = T & { readonly __brand: B };
