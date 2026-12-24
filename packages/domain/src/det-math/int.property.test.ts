import { expect, test } from 'vitest';
import { seededInts, type SeededInts } from '../testing/seeded-ints.ts';
import { atan2Bam32 } from './atan2-bam.ts';
import { atan2 } from './atan.ts';
import { bam16, bamDiff16, cosQ15, sinQ15 } from './bam.ts';
import { bulgeMm, dropMm, dropUm } from './curvature.ts';
import { abs, floor, min } from './exact.ts';
import { divCeil, divFloor, divRound, mulDivFloor, mulhi, mulQ16 } from './int.ts';
import { isqrt32, isqrt53 } from './isqrt.ts';
import { sin } from './trig.ts';

/** An integer of random size below 2^`bits`, so that small and large magnitudes are equally common. */
function magnitude(random: SeededInts, bits: number): number {
  const wide = (random.nextU32() & 0x1fffff) * 0x1_0000_0000 + random.nextU32();
  return floor(wide / Number(1n << BigInt(53 - bits + random.below(bits))));
}
const signed = (random: SeededInts, bits: number): number =>
  (random.nextU32() & 1) === 0 ? magnitude(random, bits) : 0 - magnitude(random, bits);

/** Floor division of integers, the definition the functions are held to. */
function floorBig(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a < 0n && q * b !== a ? q - 1n : q;
}

test(
  'integer division, wide products and roots are exact at their bounds and over 60,000 random cases',
  { tags: ['hot:detmath'] },
  () => {
    const random = seededInts(2);
    const largest = Number.MAX_SAFE_INTEGER;
    const pairs: [number, number][] = [
      [0, 7],
      [largest, 1],
      [largest, largest],
      [0 - largest, largest],
      [0 - largest, 2],
      [largest - 1, 0x400_0000],
      [0 - 0x10_0000_0000_0000, 0x400_0001],
    ];
    // Quotients just below and above a whole number are the ones that a rounded division gets wrong.
    for (let i = 0; i < 20_000; i += 1) {
      const b = magnitude(random, 27) + 1;
      const n = magnitude(random, 25) * b;
      pairs.push([n - 1, b], [1 - n, b], [signed(random, 53), magnitude(random, 53) + 1]);
    }
    const wrong: string[] = [];
    const same = (name: string, got: number, want: bigint, ...input: number[]): void => {
      if (!Object.is(got, Number(want)))
        wrong.push(`${name}(${input.join(', ')}) is ${String(got)}`);
    };
    for (const [a, b] of pairs) {
      const [x, y] = [BigInt(a), BigInt(b)];
      same('divFloor', divFloor(a, b), floorBig(x, y), a, b);
      same('divCeil', divCeil(a, b), -floorBig(-x, y), a, b);
      if (abs(a) + b <= largest)
        same('divRound', divRound(a, b), floorBig(2n * x + y, 2n * y), a, b);
      const n = abs(a);
      const root = BigInt(isqrt53(n));
      if (root * root > BigInt(n) || (root + 1n) * (root + 1n) <= BigInt(n))
        wrong.push(`isqrt53(${String(n)})`);
    }
    for (let i = 0; i < 20_000; i += 1) {
      const [a, b] = [random.nextU32(), random.nextU32()];
      same('mulhi', mulhi(a, b), (BigInt(a) * BigInt(b)) >> 32n, a, b);
      const [p, q] = [a | 0, b | 0];
      same('mulQ16', mulQ16(p, q), BigInt.asIntN(32, (BigInt(p) * BigInt(q)) >> 16n), p, q);
      const [f, g, h] = [signed(random, 26), magnitude(random, 26), magnitude(random, 40) + 1];
      same(
        'mulDivFloor',
        mulDivFloor(f, g, h),
        floorBig(BigInt(f) * BigInt(g), BigInt(h)),
        f,
        g,
        h,
      );
    }
    for (const p of [0x7fff_ffff, -0x8000_0000, 0x10000, -0x10000, 0x7fff, -1, 0]) {
      for (const q of [0x7fff_ffff, -0x8000_0000, 0x8000, -1]) {
        same('mulQ16', mulQ16(p, q), BigInt.asIntN(32, (BigInt(p) * BigInt(q)) >> 16n), p, q);
      }
    }
    for (let i = 0; i < 4000; i += 1) {
      const low = 0xffff - i;
      const high = 94_906_265 - i; // the largest root below 2^53
      same('isqrt32', isqrt32(low * low), BigInt(low), low * low);
      same('isqrt32', isqrt32(low * low - 1), BigInt(low - 1), low * low - 1);
      same('isqrt53', isqrt53(high * high), BigInt(high), high * high);
      same('isqrt53', isqrt53(high * high - 1), BigInt(high - 1), high * high - 1);
    }
    expect(wrong).toEqual([]);
    expect(isqrt32(0xffff_ffff)).toBe(0xffff);
  },
);

test(
  'binary angles: sine, cosine and the angle of a vector are symmetric and as close as they claim',
  { tags: ['hot:detmath'] },
  () => {
    const wrong: string[] = [];
    let last = -1;
    for (let units = 0; units < 0x10000; units += 1) {
      const a = bam16(units);
      const value = sinQ15(a);
      // 1.5: half a unit of the table, half of the interpolation, and its bend, under 0.01.
      const off = abs(value - 32_768 * sin((units * 3.141592653589793) / 32_768));
      const isFalling = units <= 0x4000 && value < last;
      if (off > 1.5 || isFalling || value !== 0 - sinQ15(bam16(units + 0x8000)) + 0) {
        wrong.push(`sinQ15(${String(units)}) is ${String(value)}`);
      }
      if (cosQ15(a) !== sinQ15(bam16(0x4000 - units))) wrong.push(`cosQ15(${String(units)})`);
      last = value;
    }
    const quarters = [0, 0x4000, 0x8000, 0xc000].map(bam16);
    expect(quarters.map(sinQ15)).toEqual([0, 32_768, 0, -32_768]);
    expect(quarters.map(cosQ15)).toEqual([32_768, 0, -32_768, 0]);
    expect([bamDiff16(bam16(5), bam16(0xfffe)), bamDiff16(bam16(0), bam16(0x8000))]).toEqual([
      7, -32_768,
    ]);

    const random = seededInts(3);
    const TURN = 0x1_0000_0000;
    const between = (p: number, q: number): number => min(abs(p - q), TURN - abs(p - q));
    for (let i = 0; i < 20_000; i += 1) {
      const x = signed(random, 29);
      const y = signed(random, 29);
      if (x === 0 && y === 0) continue;
      const got = atan2Bam32(y, x);
      const want = (atan2(y, x) / 6.283185307179586) * TURN;
      if (between(got, want < 0 ? want + TURN : want) > 0x8000) {
        wrong.push(`atan2Bam32(${String(y)}, ${String(x)}) is ${String(got)}`);
      }
      if (between(atan2Bam32(0 - y, 0 - x), (got + TURN / 2) % TURN) !== 0 && x !== 0) {
        wrong.push(`atan2Bam32 turned by half at (${String(y)}, ${String(x)})`);
      }
    }
    expect(wrong).toEqual([]);
    // East, north, west, south, and nothing.
    const axes = [atan2Bam32(0, 9), atan2Bam32(9, 0), atan2Bam32(0, -9), atan2Bam32(-9, 0)];
    axes.forEach((angle, i) => {
      expect(between(angle, i * 0x4000_0000)).toBeLessThan(0x8000);
    });
    expect(atan2Bam32(0, 0)).toBe(0);
  },
);

test(
  'curvature: the drop has its known values and the bulge is exact and the same from either end',
  { tags: ['hot:los'] },
  () => {
    // M2 plan 4.3: 6/7 of d^2 / 2R at 1, 2, 5 and 20 km.
    expect([1, 2, 5, 20].map((km) => dropMm(km * 1_000_000))).toEqual([67, 269, 1680, 26_878]);
    const random = seededInts(4);
    const wrong: string[] = [];
    for (let i = 0; i < 10_000; i += 1) {
      const n = 2 + random.below(20_479);
      const k = random.below(n + 1);
      const length = magnitude(random, 24) + 13_000_000;
      const metres = min(length, 30_000_000);
      const square = metres * metres;
      const drop = dropUm(square);
      const [d, s, t] = [BigInt(drop), BigInt(k), BigInt(n)];
      if (d !== (6000n * BigInt(square)) / 89_293_918_000n) wrong.push(`dropUm(${String(square)})`);
      const want = (d * s * (t - s) + 500n * t * t) / (1000n * t * t);
      const got = bulgeMm(drop, k, n);
      if (BigInt(got) !== want || got !== bulgeMm(drop, n - k, n)) {
        wrong.push(`bulgeMm(${String(drop)}, ${String(k)}, ${String(n)}) is ${String(got)}`);
      }
    }
    expect(wrong).toEqual([]);
  },
);
