/**
 * `exp`, `expm1`, `log` and `log1p`: ports of fdlibm's `e_exp`, `s_expm1`, `e_log` and `s_log1p`
 * (M1 plan 4.1).
 *
 * @remarks
 * Owns: the exponential for `|x| <= 700`, where no result overflows or loses bits to underflow, the
 * natural logarithm of a positive number, and `log1pSum`, which the inverse hyperbolic functions use.
 * Does not own: overflow, underflow, infinities and the logarithm of zero, which fdlibm answers and
 * this module refuses (`det.domain`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: `+ - * /`, comparisons, `abs`, `trunc` and word reads and writes (`bits.ts`), all
 * exact or correctly rounded. The outputs are within one unit in the last place of the correctly
 * rounded value. Test: `det-math.golden.test.ts`, against `fixtures/det-math/{exp,expm1,log,log1p}.vec`.
 *
 * Left out of the port: the branches of fdlibm that save time and give the same bits, such as the
 * separate formulas for a power of two of 0.
 */
// The notice of the ported sources (fdlibm, through FreeBSD's msun), which its licence asks to keep:
//
// ====================================================
// Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
//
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
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
import { highWord, powerOfTwo, requireDomain, withHighWord } from './bits.ts';
import { abs, trunc } from './exact.ts';

/** The largest magnitude of an exponent. */
const EXPONENT_LIMIT = 700;

/** High word of ln(2)/2: above it an exponent is reduced by a multiple of ln(2). */
const HALF_LN2_HIGH = 0x3fd62e42;

// ln(2) in two parts, the first of 32 bits so that its product with a power of two is exact, and 1/ln(2).
const LN2_HIGH = 0.6931471803691238; // 0x3fe62e42 fee00000
const LN2_LOW = 1.9082149292705877e-10; // 0x3dea39ef 35793c76
const INV_LN2 = 1.4426950408889634; // 0x3ff71547 652b82fe

// r (exp(r) + 1) / (exp(r) - 1) = 2 + P1 r^2 + ... + P5 r^10 on [0, 0.3466], error below 2^-59.
const P1 = 0.16666666666666602; // 0x3fc55555 5555553e
const P2 = -0.0027777777777015593; // 0xbf66c16c 16bebd93
const P3 = 6.613756321437934e-5; // 0x3f11566a af25de2c
const P4 = -1.6533902205465252e-6; // 0xbebbbd41 c5d26bf1
const P5 = 4.1381367970572385e-8; // 0x3e663769 72bea4d0

// The same function for expm1, in powers of r^2/2, error below 2^-61.
const Q1 = -0.03333333333333313; // 0xbfa11111 111110f4
const Q2 = 0.0015873015872548146; // 0x3f5a01a0 19fe5585
const Q3 = -7.93650757867488e-5; // 0xbf14ce19 9eaadbb7
const Q4 = 4.008217827329362e-6; // 0x3ed0cfca 86e65239
const Q5 = -2.0109921818362437e-7; // 0xbe8afdb7 6e09c32d

// log(1 + f) = 2s + s (L1 s^2 + ... + L7 s^14) with s = f / (2 + f), error below 2^-58.
const L1 = 0.6666666666666735; // 0x3fe55555 55555593
const L2 = 0.3999999999940942; // 0x3fd99999 9997fa04
const L3 = 0.2857142874366239; // 0x3fd24924 94229359
const L4 = 0.22222198432149784; // 0x3fcc71c5 1d8e78af
const L5 = 0.1818357216161805; // 0x3fc74664 96cb03de
const L6 = 0.15313837699209373; // 0x3fc39a09 d078c69f
const L7 = 0.14798198605116586; // 0x3fc2f112 df3e5244

/** 2^54, which makes a subnormal number normal. */
const TWO54 = 18014398509481984;

/**
 * The integer `k` for which |x - k ln(2)| is at most about ln(2)/2.
 *
 * DETERMINISM: one rounded product and an exact `trunc`.
 * Test: see the module header.
 */
const powerOf = (x: number): number =>
  (highWord(x) & 0x7fffffff) > HALF_LN2_HIGH ? trunc(INV_LN2 * x + (x < 0 ? -0.5 : 0.5)) : 0;

/**
 * e to the power `x`, `|x| <= 700`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function exp(x: number): number {
  requireDomain(abs(x) <= EXPONENT_LIMIT, 'exp');
  if ((highWord(x) & 0x7fffffff) < 0x3e300000) return 1 + x; // |x| < 2^-28
  const k = powerOf(x);
  const high = x - k * LN2_HIGH; // exact
  const low = k * LN2_LOW;
  const r = high - low;
  const t = r * r;
  const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  return (1 - (low - (r * c) / (2 - c) - high)) * powerOfTwo(k);
}

/**
 * e to the power `x`, minus 1, `|x| <= 700`: accurate also near zero, where `exp(x) - 1` would cancel.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function expm1(x: number): number {
  requireDomain(abs(x) <= EXPONENT_LIMIT, 'expm1');
  const k = powerOf(x);
  const high = x - k * LN2_HIGH; // exact
  const low = k * LN2_LOW;
  const r = high - low;
  const c = high - r - low; // what rounding took from r
  const half = 0.5 * r;
  const hr = r * half;
  const r1 = 1 + hr * (Q1 + hr * (Q2 + hr * (Q3 + hr * (Q4 + hr * Q5))));
  const t = 3 - r1 * half;
  let e = hr * ((r1 - t) / (6 - r * t));
  if (k === 0) return r - (r * e - hr);
  e = r * (e - c) - c - hr;
  if (k === -1) return 0.5 * (r - e) - 0.5;
  if (k === 1) return r < -0.25 ? -2 * (e - (r + 0.5)) : 1 + 2 * (r - e);
  // The 1 is taken off where it costs no bits: after the scaling, before it, or together with e.
  if (k <= -2 || k > 56) return (1 - (e - r)) * powerOfTwo(k) - 1;
  if (k < 20) return (1 - powerOfTwo(-k) - (e - r)) * powerOfTwo(k);
  return (r - (e + powerOfTwo(-k)) + 1) * powerOfTwo(k);
}

/**
 * The natural logarithm of a positive, finite `x`; subnormal numbers included.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for zero, a negative number, an infinity or NaN.
 */
export function log(x: number): number {
  requireDomain(x > 0 && Number.isFinite(x), 'log');
  let k = -1023;
  let y = x;
  if (highWord(x) < 0x00100000) {
    k -= 54;
    y = x * TWO54;
  }
  const high = highWord(y);
  k += high >> 20;
  const fraction = high & 0x000fffff;
  // y becomes 1 + f between sqrt(2)/2 and sqrt(2): halved when its fraction is above that of sqrt(2).
  const halved = (fraction + 0x95f64) & 0x100000;
  k += halved >> 20;
  const f = withHighWord(y, fraction | (halved ^ 0x3ff00000)) - 1;
  if (((2 + fraction) & 0x000fffff) < 3) {
    // |f| < 2^-20
    const near = f * f * (0.5 - 0.3333333333333333 * f);
    return k * LN2_HIGH - (near - k * LN2_LOW - f);
  }
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const r = w * (L2 + w * (L4 + w * L6)) + z * (L1 + w * (L3 + w * (L5 + w * L7)));
  if (((fraction - 0x6147a) | (0x6b851 - fraction)) > 0) {
    // f is large enough for its square to be split off.
    const half = 0.5 * f * f;
    return k * LN2_HIGH - (half - (s * (half + r) + k * LN2_LOW) - f);
  }
  return k * LN2_HIGH - (s * (f - r) - k * LN2_LOW - f);
}

/**
 * log(1 + x) + tail for a finite `x > -1`, where `tail` is at most about one unit in the last place of the
 * result. Below 2^-29 `tail` is not used.
 *
 * DETERMINISM: `+ - * /` in one fixed order; the range is chosen by the high word.
 * Test: see the module header.
 */
export function log1pSum(x: number, tail: number): number {
  const high = highWord(x);
  if ((high & 0x7fffffff) < 0x3e200000) return x - x * x * 0.5; // also keeps -0
  let k = 0;
  let f = x;
  let c = tail;
  // Outside sqrt(2)/2 <= 1 + x < sqrt(2), to the high word.
  if (high >= 0x3fda827a || (high < 0 && high > (0xbfd2bec4 | 0))) {
    let u = x;
    if (high < 0x43400000) {
      // |x| < 2^53: 1 + x is rounded, and c gets what rounding took.
      u = 1 + x;
      c += (x >= 1 ? 1 - (u - x) : x - (u - 1)) / u;
    }
    const uHigh = highWord(u);
    const fraction = uHigh & 0x000fffff;
    k = (uHigh >> 20) - 1023;
    if (fraction < 0x6a09e) {
      f = withHighWord(u, fraction | 0x3ff00000) - 1;
    } else {
      k += 1;
      f = withHighWord(u, fraction | 0x3fe00000) - 1;
    }
  }
  const half = 0.5 * f * f;
  const s = f / (2 + f);
  const z = s * s;
  const r = z * (L1 + z * (L2 + z * (L3 + z * (L4 + z * (L5 + z * (L6 + z * L7))))));
  return k * LN2_HIGH - (half - (s * (half + r) + (k * LN2_LOW + c)) - f);
}

/**
 * The natural logarithm of 1 + `x` for a finite `x > -1`: accurate also near zero, where
 * `log(1 + x)` would lose the low bits of `x`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for `x <= -1`, an infinity or NaN.
 */
export function log1p(x: number): number {
  requireDomain(x > -1 && Number.isFinite(x), 'log1p');
  return log1pSum(x, 0);
}
