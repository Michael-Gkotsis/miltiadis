// @path packages/sim/src/math.ts
// Fixture of the Math allow-list, the `**` ban and the alias rule outside det-math/exact.ts.
// @fails local/exact-math-only-in-det-math outside
export const a = Math.floor(1.5);
// @fails no-restricted-syntax Only the 12 exact Math members
export const b = Math.sin(1);
// @fails no-restricted-syntax Only the 12 exact Math members
export const random = Math.random();
// @fails no-restricted-syntax No computed access to Math
export const c = Math['abs'](1);
// @fails local/exact-math-only-in-det-math alias
export const d = Math;
// @fails local/exact-math-only-in-det-math alias
export const { abs } = Math;
// @fails no-restricted-syntax Reach Math only as the bare global
export const e = globalThis.Math;
// @fails no-restricted-syntax Exponentiation
export const f = 2 ** 3;
// @fails no-restricted-syntax Exponentiation
export let g = 2; g **= 2;

// @path packages/domain/src/det-math/exact.ts
// The one file that may name Math, and only the 12 exact members.
export const absolute = Math.abs;
export const root = Math.sqrt;
export const mul = Math.imul;
// @fails no-restricted-syntax Only the 12 exact Math members
export const sine = Math.sin;
// @fails local/exact-math-only-in-det-math alias
export const copy = Math;

// @path packages/tools/src/not-an-engine.ts
// Outside the engines Math is not restricted.
export const sine = Math.sin(1);
