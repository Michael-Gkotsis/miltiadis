/**
 * `sin`, `cos`, `tan` and `sinCos` for angles in radians up to 10^6 in magnitude: ports of fdlibm's
 * `k_sin`, `k_cos`, `k_tan` and of the medium case of `e_rem_pio2` (M1 plan 4.1).
 *
 * @remarks
 * Owns: the reduction to [-pi/4, pi/4] in three Cody-Waite steps and the three kernels.
 * Does not own: the reduction of larger arguments (fdlibm's `k_rem_pio2`), which is not ported: they
 * throw `det.domain`.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: `+ - * /`, comparisons, `abs`, `round` and word reads (`bits.ts`), all exact or
 * correctly rounded. The outputs are within one unit in the last place of the correctly rounded value.
 * Test: `det-math.golden.test.ts`, against `fixtures/det-math/{sin,cos,tan}.vec`.
 *
 * Left out of the port: fdlibm's short cuts for arguments below 9 pi/4, which save time and give no
 * better value.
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
// Copyright 2004 Sun Microsystems, Inc.  All Rights Reserved.
//
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
import { clearLowWord, highWord, requireDomain } from './bits.ts';
import { abs, round } from './exact.ts';

/** The largest magnitude of an angle, in radians. */
const ANGLE_LIMIT = 1_000_000;

/** High word of pi/4: at or below it an angle needs no reduction. */
const PIO4_HIGH = 0x3fe921fb;

// 2/pi, then pi/2 in three parts of 33 bits, each followed by what is left after it.
const INV_PIO2 = 0.6366197723675814; // 0x3fe45f30 6dc9c883
const PIO2_1 = 1.5707963267341256; // 0x3ff921fb 54400000
const PIO2_1T = 6.077100506506192e-11; // 0x3dd0b461 1a626331
const PIO2_2 = 6.077100506303966e-11; // 0x3dd0b461 1a600000
const PIO2_2T = 2.0222662487959506e-21; // 0x3ba3198a 2e037073
const PIO2_3 = 2.0222662487111665e-21; // 0x3ba3198a 2e000000
const PIO2_3T = 8.4784276603689e-32; // 0x397b839a 252049c1

// sin(x) = x + S1 x^3 + ... + S6 x^13 on [0, pi/4], error below 2^-58 of x.
const S1 = -0.16666666666666632; // 0xbfc55555 55555549
const S2 = 0.00833333333332249; // 0x3f811111 1110f8a6
const S3 = -0.0001984126982985795; // 0xbf2a01a0 19c161d5
const S4 = 2.7557313707070068e-6; // 0x3ec71de3 57b1fe7d
const S5 = -2.5050760253406863e-8; // 0xbe5ae5e6 8a2b9ceb
const S6 = 1.58969099521155e-10; // 0x3de5d93a 5acfd57c

// cos(x) = 1 - x^2/2 + C1 x^4 + ... + C6 x^14 on [0, pi/4], error below 2^-58.
const C1 = 0.0416666666666666; // 0x3fa55555 5555554c
const C2 = -0.001388888888887411; // 0xbf56c16c 16c15177
const C3 = 2.480158728947673e-5; // 0x3efa01a0 19cb1590
const C4 = -2.7557314351390663e-7; // 0xbe927e4f 809c52ad
const C5 = 2.087572321298175e-9; // 0x3e21ee9e bdb4b1c4
const C6 = -1.1359647557788195e-11; // 0xbda8fae9 be8838d4

// tan(x) = x + T0 x^3 + ... + T12 x^27 on [0, 0.6744], error below 2^-59 of x.
const T0 = 0.3333333333333341; // 0x3fd55555 55555563
const T1 = 0.13333333333320124; // 0x3fc11111 1110fe7a
const T2 = 0.05396825397622605; // 0x3faba1ba 1bb341fe
const T3 = 0.021869488294859542; // 0x3f9664f4 8406d637
const T4 = 0.0088632398235993; // 0x3f8226e3 e96e8493
const T5 = 0.0035920791075913124; // 0x3f6d6d22 c9560328
const T6 = 0.0014562094543252903; // 0x3f57dbc8 fee08315
const T7 = 0.0005880412408202641; // 0x3f4344d8 f2f26501
const T8 = 0.0002464631348184699; // 0x3f3026f7 1a8d1068
const T9 = 7.817944429395571e-5; // 0x3f147e88 a03792a6
const T10 = 7.140724913826082e-5; // 0x3f12b80f 32f0a7e9
const T11 = -1.8558637485527546e-5; // 0xbef375cb db605373
const T12 = 2.590730518636337e-5; // 0x3efb2a70 74bf7ad4
const PIO4 = 0.7853981633974483; // 0x3fe921fb 54442d18
const PIO4_LOW = 3.061616997868383e-17; // 0x3c81a626 33145c07

/** The biased exponent of `x`. */
const exponentOf = (x: number): number => (highWord(x) >> 20) & 0x7ff;

/** UNITS: the reduced angle of the last `reduce`, radians: [0] the value, [1] its rounding error. */
const rest = new Float64Array(2);

/**
 * Writes `x` minus `n` quarter turns into `rest` and returns `n`, for `pi/4 < |x| <= 10^6`.
 *
 * DETERMINISM: `n` stays below 2^20, so `n * PIO2_1` and its two followers are exact products. One step
 * holds 85 bits of pi/2. The second (118 bits) and third (151 bits) run when the subtraction cancels
 * more than 16 and 49 bits, near a multiple of pi/2; the vector files hold the nearest doubles.
 * Test: see the module header.
 */
function reduce(x: number): number {
  const exponent = exponentOf(x);
  const n = round(x * INV_PIO2);
  let r = x - n * PIO2_1;
  let w = n * PIO2_1T;
  let head = r - w;
  if (exponent - exponentOf(head) > 16) {
    let before = r;
    w = n * PIO2_2;
    r = before - w;
    w = n * PIO2_2T - (before - r - w);
    head = r - w;
    if (exponent - exponentOf(head) > 49) {
      before = r;
      w = n * PIO2_3;
      r = before - w;
      w = n * PIO2_3T - (before - r - w);
      head = r - w;
    }
  }
  rest[0] = head;
  rest[1] = r - head - w;
  return n;
}

/**
 * sin(x) for `|x| <= pi/4`.
 *
 * DETERMINISM: `+ - *` in one fixed order.
 * Test: see the module header.
 */
function kernelSin(x: number): number {
  const z = x * x;
  const r = S2 + z * (S3 + z * S4) + z * (z * z) * (S5 + z * S6);
  return x + z * x * (S1 + z * r);
}

/**
 * sin(x + y) for `|x| <= pi/4`, where `y` is the rounding error of `x`.
 *
 * DETERMINISM: `+ - *` in one fixed order.
 * Test: see the module header.
 */
function kernelSinTail(x: number, y: number): number {
  const z = x * x;
  const r = S2 + z * (S3 + z * S4) + z * (z * z) * (S5 + z * S6);
  const v = z * x;
  return x - (z * (0.5 * y - v * r) - y - v * S1);
}

/**
 * cos(x + y) for `|x| <= pi/4`, where `y` is the rounding error of `x`.
 *
 * DETERMINISM: `+ - *` in one fixed order; `1 - w - half` recovers what rounding took from `w`.
 * Test: see the module header.
 */
function kernelCos(x: number, y: number): number {
  const z = x * x;
  const zz = z * z;
  const r = z * (C1 + z * (C2 + z * C3)) + zz * zz * (C4 + z * (C5 + z * C6));
  const half = 0.5 * z;
  const w = 1 - half;
  return w + (1 - w - half + (z * r - x * y));
}

/**
 * tan(x + y) for `|x| <= pi/4`, or -1 / tan(x + y) when `isInverse` is true.
 *
 * DETERMINISM: `+ - * /` in one fixed order, and the low words of two values cleared, so that the
 * product of them is exact.
 * Test: see the module header.
 */
function kernelTan(x: number, y: number, isInverse: boolean): number {
  const high = highWord(x);
  const isLarge = (high & 0x7fffffff) >= 0x3fe59428; // |x| >= 0.6744: use tan(pi/4 - x)
  let head = x;
  let tail = y;
  if (isLarge) {
    head = high < 0 ? PIO4 + x + (PIO4_LOW + y) : PIO4 - x + (PIO4_LOW - y);
    tail = 0;
  }
  const z = head * head;
  const w = z * z;
  const odd = T1 + w * (T3 + w * (T5 + w * (T7 + w * (T9 + w * T11))));
  const even = z * (T2 + w * (T4 + w * (T6 + w * (T8 + w * (T10 + w * T12)))));
  const s = z * head;
  const r = tail + z * (s * (odd + even) + tail) + T0 * s;
  const t = head + r;
  if (isLarge) {
    const v = isInverse ? -1 : 1;
    const large = v - 2 * (head - ((t * t) / (t + v) - r));
    return high < 0 ? -large : large;
  }
  if (!isInverse) return t;
  // -1 / (head + r) with one Newton step: a plain division would be up to 2 units off.
  const tHigh = clearLowWord(t);
  const lost = r - (tHigh - head);
  const a = -1 / t;
  const aHigh = clearLowWord(a);
  return aHigh + a * (1 + aHigh * tHigh + aHigh * lost);
}

/**
 * sin of the angle in `rest` plus `quarters` quarter turns; one more quarter gives the cosine.
 *
 * DETERMINISM: the choice reads the low two bits of an integer.
 * Test: see the module header.
 */
function sinOfRest(quarters: number): number {
  // SAFETY: `rest` has two elements, so `?? 0` never applies.
  const x = rest[0] ?? 0;
  const y = rest[1] ?? 0;
  const v = (quarters & 1) === 0 ? kernelSinTail(x, y) : kernelCos(x, y);
  return (quarters & 2) === 0 ? v : -v;
}

/**
 * sin(x) for `|x| <= pi/4`.
 *
 * DETERMINISM: below 2^-26 the answer is `x` itself, which also keeps -0.
 * Test: see the module header.
 */
const sinNearZero = (x: number): number =>
  (highWord(x) & 0x7fffffff) < 0x3e500000 ? x : kernelSin(x);

/** Whether |x| is at most pi/4, to the high word. */
const isReduced = (x: number): boolean => (highWord(x) & 0x7fffffff) <= PIO4_HIGH;

/**
 * The sine of `x` radians, `|x| <= 10^6`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function sin(x: number): number {
  requireDomain(abs(x) <= ANGLE_LIMIT, 'sin');
  return isReduced(x) ? sinNearZero(x) : sinOfRest(reduce(x));
}

/**
 * The cosine of `x` radians, `|x| <= 10^6`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function cos(x: number): number {
  requireDomain(abs(x) <= ANGLE_LIMIT, 'cos');
  return isReduced(x) ? kernelCos(x, 0) : sinOfRest(reduce(x) + 1);
}

/**
 * The tangent of `x` radians, `|x| <= 10^6`.
 *
 * DETERMINISM: see the module header.
 *
 * @throws InvariantError `det.domain` for any other argument.
 */
export function tan(x: number): number {
  requireDomain(abs(x) <= ANGLE_LIMIT, 'tan');
  if (isReduced(x)) {
    return (highWord(x) & 0x7fffffff) < 0x3e400000 ? x : kernelTan(x, 0, false);
  }
  const n = reduce(x);
  // SAFETY: `rest` has two elements, so `?? 0` never applies.
  return kernelTan(rest[0] ?? 0, rest[1] ?? 0, (n & 1) === 1);
}

/**
 * Writes the sine of `x` radians into `out[0]` and its cosine into `out[1]`, with one reduction: the
 * same bits as `sin(x)` and `cos(x)`. `|x| <= 10^6`.
 *
 * DETERMINISM: see the module header.
 *
 * @param x - The angle in radians.
 * @param out - UNITS: [0] sine, [1] cosine; the caller owns it, and it has at least two elements.
 * @throws InvariantError `det.domain` for any other argument; `out` is then unchanged.
 */
export function sinCos(x: number, out: Float64Array): void {
  requireDomain(abs(x) <= ANGLE_LIMIT, 'sinCos');
  if (isReduced(x)) {
    out[0] = sinNearZero(x);
    out[1] = kernelCos(x, 0);
    return;
  }
  const n = reduce(x);
  out[0] = sinOfRest(n);
  out[1] = sinOfRest(n + 1);
}
