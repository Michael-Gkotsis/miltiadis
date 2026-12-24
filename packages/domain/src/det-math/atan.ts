/**
 * `atan` and `atan2`, in radians: ports of fdlibm's `s_atan` and `e_atan2`, with the rounding error of
 * the quotient carried into `atan2` (M1 plan 4.1).
 *
 * @remarks
 * Owns: the arctangent of a finite number and the angle of a finite point.
 * Does not own: infinities, which fdlibm answers and this module refuses (`det.domain`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: `+ - * /`, comparisons, `abs` and word reads (`bits.ts`), all exact or correctly
 * rounded. The outputs are within one unit in the last place of the correctly rounded value.
 * Test: `det-math.golden.test.ts`, against `fixtures/det-math/{atan,atan2}.vec`.
 *
 * Change against fdlibm: `atan2` there takes the arctangent of the rounded quotient y / x and is two
 * units off at a few points just above a quotient of 1/4. Here the error of the quotient goes into
 * `atanSum`.
 */
// The notice of the ported sources (fdlibm, through FreeBSD's msun), which its licence asks to keep:
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
import { highWord, quotientError, requireDomain } from './bits.ts';
import { abs } from './exact.ts';

// atan of 1/2, 1, 3/2 and infinity, each as a double and what is left after it.
const ATAN_HALF = 0.4636476090008061; // 0x3fddac67 0561bb4f
const ATAN_HALF_LOW = 2.2698777452961687e-17; // 0x3c7a2b7f 222f65e2
const ATAN_ONE = 0.7853981633974483; // 0x3fe921fb 54442d18
const ATAN_ONE_LOW = 3.061616997868383e-17; // 0x3c81a626 33145c07
const ATAN_THREE_HALVES = 0.982793723247329; // 0x3fef730b d281f69b
const ATAN_THREE_HALVES_LOW = 1.3903311031230998e-17; // 0x3c700788 7af0cbbd
const ATAN_INFINITY = 1.5707963267948966; // 0x3ff921fb 54442d18
const ATAN_INFINITY_LOW = 6.123233995736766e-17; // 0x3c91a626 33145c07

// atan(x) = x - x^3 (A0 + A1 x^2 + ... + A10 x^20) on [0, 7/16].
const A0 = 0.3333333333333293; // 0x3fd55555 5555550d
const A1 = -0.19999999999876483; // 0xbfc99999 9998ebc4
const A2 = 0.14285714272503466; // 0x3fc24924 920083ff
const A3 = -0.11111110405462356; // 0xbfbc71c6 fe231671
const A4 = 0.09090887133436507; // 0x3fb745cd c54c206e
const A5 = -0.0769187620504483; // 0xbfb3b0f2 af749a6d
const A6 = 0.06661073137387531; // 0x3fb10d66 a0d03d51
const A7 = -0.058335701337905735; // 0xbfadde2d 52defd9a
const A8 = 0.049768779946159324; // 0x3fa97b4b 24760deb
const A9 = -0.036531572744216916; // 0xbfa2b444 2c6a6c2f
const A10 = 0.016285820115365782; // 0x3f90ad3a e322da11

// pi and what is left after it.
const PI = 3.141592653589793; // 0x400921fb 54442d18
const PI_LOW = 1.2246467991473532e-16; // 0x3ca1a626 33145c07

/** 2^-800, below which `atan2` scales a point, and 2^200, the factor. */
const TINY = 1.499696813895631e-241;
const SCALE_UP = 1.6069380442589903e60;

/**
 * atan(x) + tail, where `tail` is at most about one unit in the last place of the result. Below 2^-27
 * the answer is `x`, which also keeps -0, and `tail` is not used.
 *
 * DETERMINISM: `+ - * /` in one fixed order; the range is chosen by the high word.
 * Test: see the module header.
 */
function atanSum(x: number, tail: number): number {
  const high = highWord(x) & 0x7fffffff;
  if (high < 0x3e400000) return x;
  const a = abs(x);
  let base = 0;
  let baseLow = 0;
  let t = a;
  if (high >= 0x40038000) {
    // |x| >= 39/16
    base = ATAN_INFINITY;
    baseLow = ATAN_INFINITY_LOW;
    t = -1 / a;
  } else if (high >= 0x3ff30000) {
    // |x| >= 19/16
    base = ATAN_THREE_HALVES;
    baseLow = ATAN_THREE_HALVES_LOW;
    t = (a - 1.5) / (1 + 1.5 * a);
  } else if (high >= 0x3fe60000) {
    // |x| >= 11/16
    base = ATAN_ONE;
    baseLow = ATAN_ONE_LOW;
    t = (a - 1) / (a + 1);
  } else if (high >= 0x3fdc0000) {
    // |x| >= 7/16
    base = ATAN_HALF;
    baseLow = ATAN_HALF_LOW;
    t = (2 * a - 1) / (2 + a);
  }
  const z = t * t;
  const w = z * z;
  const odd = z * (A0 + w * (A2 + w * (A4 + w * (A6 + w * (A8 + w * A10)))));
  const even = w * (A1 + w * (A3 + w * (A5 + w * (A7 + w * A9))));
  const angle = base - (t * (odd + even) - (baseLow + tail) - t);
  return x < 0 ? -angle : angle;
}

/**
 * The arctangent of a finite `x`, from -pi/2 to pi/2 radians.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for an infinity or NaN.
 */
export function atan(x: number): number {
  requireDomain(Number.isFinite(x), 'atan');
  return atanSum(x, 0);
}

/**
 * The angle of the point (`x`, `y`) from the positive x axis, from -pi to pi radians. Both arguments are
 * finite. The origin and the sign of a zero are answered as `Math.atan2` does: `atan2(0, 0)` is 0 and
 * `atan2(-0, -1)` is -pi.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` when an argument is an infinity or NaN.
 */
export function atan2(y: number, x: number): number {
  requireDomain(Number.isFinite(x) && Number.isFinite(y), 'atan2');
  const xHigh = highWord(x);
  const yHigh = highWord(y);
  if (y === 0) return xHigh >= 0 ? y : yHigh < 0 ? -PI : PI;
  // x is 0, or |y / x| is above 2^60 and the angle rounds to a right angle.
  const exponents = ((yHigh & 0x7fffffff) - (xHigh & 0x7fffffff)) >> 20;
  if (x === 0 || exponents > 60) return yHigh < 0 ? -ATAN_INFINITY : ATAN_INFINITY;
  let a = abs(y);
  let b = abs(x);
  // The products of `quotientError` must not underflow. |y| is at most about 2^113 |x| here, so both are
  // small when x is; when only y is small, q is below 2^-27 and `atanSum` does not use the error.
  if (b < TINY) {
    a *= SCALE_UP;
    b *= SCALE_UP;
  }
  const q = a / b;
  const z = atanSum(q, quotientError(a, b, q) / (1 + q * q));
  const angle = xHigh >= 0 ? z : PI - (z - PI_LOW);
  return yHigh < 0 ? -angle : angle;
}
