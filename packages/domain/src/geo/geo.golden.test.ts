import { expect, test } from 'vitest';
import { geoDigest, IDENTITY_ANSWERS, referenceSystemsDigest } from '../testing/identity.ts';

test(
  'projection, references, geodesics, areas, a pack frame and the grid lines give the same bits on every runtime',
  { tags: ['determinism'] },
  () => {
    expect(geoDigest()).toBe(IDENTITY_ANSWERS.geo);
  },
);

test(
  'ED50 and Greek Grid coordinates, texts read back and grid lines give the same bits on every runtime',
  { tags: ['determinism'] },
  () => {
    expect(referenceSystemsDigest()).toBe(IDENTITY_ANSWERS.referenceSystems);
  },
);
