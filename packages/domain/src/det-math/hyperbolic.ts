/**
 * `sinh`, `cosh`, `asinh` and `atanh`: `cosh` and the upper range of `sinh` are ports of fdlibm's
 * `e_cosh` and `e_sinh`; the rest keeps the formulas of `s_asinh` and `e_atanh` and carries the
 * rounding error that they lose (M1 plan 4.1).
 *
 * @remarks
 * Owns: the four functions for `|x| <= 700`, and `|x| < 1` for `atanh`.
 * Does not own: the exponential and the logarithm below them (`exp-log.ts`); larger arguments, which
 * throw `det.domain`.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: `+ - * /`, comparisons, `abs`, `sqrt`, word reads (`bits.ts`) and `exp-log.ts`, all
 * exact or correctly rounded. The outputs are within one unit in the last place of the correctly
 * rounded value. Test: `det-math.golden.test.ts`, against
 * `fixtures/det-math/{sinh,cosh,asinh,atanh}.vec`.
 *
 * Changes against fdlibm, whose `sinh`, `asinh` and `atanh` are two units off at some arguments: below 1
 * `sinh` is its Taylor polynomial, and `asinh` and `atanh` hand the rounding error of the argument of
 * `log1p` to `log1pSum`.
 */
// The notice of the ported sources (fdlibm, through FreeBSD's msun), which its licence asks to keep:
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
import { highWord, quotientError, requireDomain } from './bits.ts';
import { abs, sqrt } from './exact.ts';
import { exp, expm1, log1pSum } from './exp-log.ts';

/** The largest magnitude of an argument. */
const HYPERBOLIC_LIMIT = 700;

/** High word of 22: from there on exp(-x) is below half a unit in the last place of exp(x). */
const EXP_ONLY_HIGH = 0x40360000;

// sinh(x) = x + x^3/3! + ... + x^19/19! below 1, error below 2^-65 of x.
const H3 = 0.16666666666666666; // 0x3fc55555 55555555: 1/3!
const H5 = 0.008333333333333333; // 0x3f811111 11111111: 1/5!
const H7 = 0.0001984126984126984; // 0x3f2a01a0 1a01a01a: 1/7!
const H9 = 2.7557319223985893e-6; // 0x3ec71de3 a556c734: 1/9!
const H11 = 2.505210838544172e-8; // 0x3e5ae645 67f544e4: 1/11!
const H13 = 1.6059043836821613e-10; // 0x3de61246 13a86d09: 1/13!
const H15 = 7.647163731819816e-13; // 0x3d6ae7f3 e733b81f: 1/15!
const H17 = 2.8114572543455206e-15; // 0x3ce952c7 7030ad4a: 1/17!
const H19 = 8.22063524662433e-18; // 0x3c62f49b 46814157: 1/19!

/**
 * The hyperbolic sine of `x`, `|x| <= 700`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function sinh(x: number): number {
  requireDomain(abs(x) <= HYPERBOLIC_LIMIT, 'sinh');
  const high = highWord(x) & 0x7fffffff;
  if (high < 0x3ff00000) {
    const z = x * x;
    const upper = z * (H11 + z * (H13 + z * (H15 + z * (H17 + z * H19))));
    return x + x * z * (H3 + z * (H5 + z * (H7 + z * (H9 + upper))));
  }
  const half = x < 0 ? -0.5 : 0.5;
  if (high >= EXP_ONLY_HIGH) return half * exp(abs(x));
  const t = expm1(abs(x));
  return half * (t + t / (t + 1));
}

/**
 * The hyperbolic cosine of `x`, `|x| <= 700`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function cosh(x: number): number {
  requireDomain(abs(x) <= HYPERBOLIC_LIMIT, 'cosh');
  const high = highWord(x) & 0x7fffffff;
  if (high < 0x3fd62e43) {
    // |x| < ln(2)/2
    const t = expm1(abs(x));
    const w = 1 + t;
    return 1 + (t * t) / (w + w);
  }
  const t = exp(abs(x));
  return high < EXP_ONLY_HIGH ? 0.5 * t + 0.5 / t : 0.5 * t;
}

/**
 * The inverse hyperbolic sine of `x`, `|x| <= 700`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function asinh(x: number): number {
  requireDomain(abs(x) <= HYPERBOLIC_LIMIT, 'asinh');
  if ((highWord(x) & 0x7fffffff) < 0x3e300000) return x; // |x| < 2^-28; also keeps -0
  // asinh(a) = log1p(a + a^2 / (1 + sqrt(1 + a^2))); the second term is below a, so `lost` is exact.
  const a = abs(x);
  const square = a * a;
  const above = square / (1 + sqrt(1 + square));
  const sum = a + above;
  const lost = a - sum + above;
  const w = log1pSum(sum, lost / (1 + sum));
  return x < 0 ? -w : w;
}

/**
 * The inverse hyperbolic tangent of `x`, `|x| < 1`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function atanh(x: number): number {
  requireDomain(abs(x) < 1, 'atanh');
  if ((highWord(x) & 0x7fffffff) < 0x3e300000) return x; // |x| < 2^-28; also keeps -0
  // atanh(a) = log1p(2a / (1 - a)) / 2; `lost` is what rounding took from 1 - a, exactly.
  const a = abs(x);
  const b = 1 - a;
  const lost = 1 - b - a;
  const q = (2 * a) / b;
  const tail = quotientError(2 * a, b, q) - (q * lost) / b;
  const w = 0.5 * log1pSum(q, tail / (1 + q));
  return x < 0 ? -w : w;
}
