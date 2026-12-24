import { expect, test } from 'vitest';
import { extentOnGround, sizeInUnits } from './pack-figures.ts';

test(
  'a card gives the box east to west by south to north, and the size in a unit it fills',
  { tags: ['exit:M01-X04'] },
  () => {
    // At 39 degrees north, 0.1 degree of longitude is 8.66 km and 0.05 degree of latitude 5.55 km.
    const ground = extentOnGround({
      minLonE7: 240_000_000,
      minLatE7: 390_000_000,
      maxLonE7: 241_000_000,
      maxLatE7: 390_500_000,
    });
    expect([ground?.widthM, ground?.heightM].map((m) => Math.round((m ?? 0) / 10))).toEqual([
      866, 555,
    ]);
    expect([999_999, 1_000_000, 2_500_000_000].map(sizeInUnits)).toEqual([
      { value: 999.999, unit: 'kb' },
      { value: 1, unit: 'mb' },
      { value: 2.5, unit: 'gb' },
    ]);
  },
);
