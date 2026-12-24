/**
 * The exact members of `Math`: the only module in `domain`, `terrain` and `sim` that touches `Math`.
 *
 * @remarks
 * Owns: the 12 `Math` members whose results ECMA-262 defines exactly, so every conforming runtime
 * gives the same bits (M0 plan 4.3, SIM-DET-02): `abs`, `sign`, `min`, `max`, `floor`, `ceil`,
 * `round`, `trunc`, `fround`, `imul`, `clz32`, `sqrt`.
 * Does not own: the float functions built on them (`trig.ts`, `atan.ts`, `exp-log.ts`,
 * `hyperbolic.ts`); the integer half (`int.ts`, `isqrt.ts`, `bam.ts` and others); the lint block that
 * keeps every other file away from `Math` (`eslint-plugin-local`); the run-time guard that makes the
 * other members throw in tests (`installThrowingMath`, `@miltiadis/domain/testing`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the other members (`sin`, `pow`, `exp`, `hypot`, `random` and the rest) are
 * "implementation-approximated" or random in ECMA-262, so their bits may differ between V8 versions
 * and systems. Test: `exact.test.ts` checks each member here and that a banned one throws under the
 * guard.
 */

/** |x|. Exact. */
export const abs: (x: number) => number = Math.abs;

/** -1, -0, +0, 1 or NaN, by the sign of x. Exact. */
export const sign: (x: number) => number = Math.sign;

/** The smallest argument; -0 is below +0; NaN if any argument is NaN; +Infinity for none. Exact. */
export const min: (...values: number[]) => number = Math.min;

/** The largest argument; +0 is above -0; NaN if any argument is NaN; -Infinity for none. Exact. */
export const max: (...values: number[]) => number = Math.max;

/** The greatest integer not above x. Exact. */
export const floor: (x: number) => number = Math.floor;

/** The least integer not below x. Exact. */
export const ceil: (x: number) => number = Math.ceil;

/** The nearest integer; a half rounds towards +Infinity (`round(-1.5)` is -1). Exact. */
export const round: (x: number) => number = Math.round;

/** x without its fraction, towards zero. Exact. */
export const trunc: (x: number) => number = Math.trunc;

/** x rounded to the nearest float32 (ties to even), as a number. Exact. */
export const fround: (x: number) => number = Math.fround;

/** The low 32 bits of the product of `ToInt32(a)` and `ToInt32(b)`, as int32. Exact. */
export const imul: (a: number, b: number) => number = Math.imul;

/** Leading zero bits of `ToUint32(x)`, 0 to 32. Exact. */
export const clz32: (x: number) => number = Math.clz32;

/** The square root, correctly rounded (IEEE 754); NaN below -0. Exact. */
export const sqrt: (x: number) => number = Math.sqrt;
