import { expect, test } from 'vitest';
import { seededInts } from './seeded-ints.ts';

test(
  'seededInts gives the same integers for the same seed on every runtime',
  { tags: ['determinism'] },
  () => {
    // Expected values from an independent Python script (arbitrary-precision integers masked to
    // 32 bits) of the same definition: murmur3 fmix32 over a Weyl sequence with step 0x9E3779B9.
    const take = (seed: number, n: number): number[] => {
      const ints = seededInts(seed);
      return Array.from({ length: n }, () => ints.nextU32());
    };
    expect.soft(take(0, 4)).toEqual([2462723854, 1020716019, 454327756, 1275600319]);
    expect.soft(take(1, 4)).toEqual([2527132011, 314344336, 2535364964, 2041432039]);
    expect.soft(take(0xdeadbeef, 4)).toEqual([3553530007, 1645313261, 4073195585, 2760393073]);
    const small = seededInts(42);
    expect.soft(Array.from({ length: 8 }, () => small.below(10))).toEqual([4, 6, 1, 7, 9, 5, 7, 2]);
    const large = seededInts(42);
    expect
      .soft(Array.from({ length: 3 }, () => large.below(0xffffffff)))
      .toEqual([939911724, 3948730756, 321366731]);
  },
);
