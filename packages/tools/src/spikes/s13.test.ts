import { expect, test } from 'vitest';
import { s13Record, type S13Round } from './s13.ts';

const round = (firstMs: number, thirdMs: number, cachedCodeBytes = 1_300_000): S13Round => ({
  firstMs,
  secondMs: thirdMs,
  thirdMs,
  withoutCacheMs: thirdMs,
  cacheFiles: 10,
  cacheBytes: cachedCodeBytes,
  cachedCodeBytes,
});

test(
  'S-13 fails CI on a failed start or an empty code cache; a slower third start only takes the fallback',
  { tags: ['exit:M00-7'] },
  () => {
    // One noisy round of three does not decide: the medians do.
    const noisy = [round(1000, 600), round(600, 700), round(900, 650)];
    expect(s13Record(noisy, null).outcome).toBe('pass');
    expect(s13Record([round(600, 700)], null).outcome).toBe('fallback-taken');
    // Index and block files alone, as an unused cache has them.
    expect(s13Record([round(1000, 600, 32_768)], null).outcome).toBe('fail');
    expect(s13Record(noisy, 'no READY line within 60 s').outcome).toBe('fail');
  },
);
