import { expect, test } from 'vitest';
import { compareFixtures, fixturesOf, type LockedFixture } from './fixtures-lock.ts';

const PATH = 'packages/a/src/fixtures/a.db';
const ABC: LockedFixture = {
  path: PATH,
  bytes: 3,
  // SHA-256 of "abc", from FIPS 180-4.
  sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  url: null,
  licence: 'made in this repository',
  tier: 'local',
};
const abc = new TextEncoder().encode('abc');

test(
  'a committed fixture that is unlisted, changed, missing or too large fails the lock check',
  { tags: ['exit:M00-X01'] },
  () => {
    const found = fixturesOf([PATH, 'packages/a/src/fixtures/write.ts', 'packages/a/src/a.db']);
    expect(found).toEqual([PATH]);
    expect(compareFixtures([ABC], found, () => abc)).toEqual([]);
    expect(compareFixtures([], found, () => abc)).toEqual([`${PATH}: not listed`]);
    expect(compareFixtures([ABC], [], () => null)).toEqual([`${PATH}: listed, but not there`]);
    const changed = compareFixtures([ABC], found, () => new TextEncoder().encode('abd'));
    expect(changed).toEqual([`${PATH}: not the listed bytes`]);
    expect(compareFixtures([ABC], found, () => new Uint8Array(1_000_001))).toHaveLength(1);
  },
);
