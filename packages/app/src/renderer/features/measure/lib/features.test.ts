import { expect, test } from 'vitest';
import type { Measurement } from '../model/measurement.ts';
import { measureFeatures } from './features.ts';

const ALPHA = { latDeg: 38.00165228, lonDeg: 23.99349318 };
const BRAVO = { latDeg: 38.00165173, lonDeg: 24.00487875 };

test(
  'the measurement whose readout is open says nothing on the map, the others keep their labels',
  { tags: ['exit:M01-X04'] },
  () => {
    const distance = (id: number): Measurement => ({
      id,
      kind: 'distance',
      points: [ALPHA, BRAVO],
      radiiM: [],
    });
    const drawn = measureFeatures(
      [distance(1), distance(2)],
      ({ id }) => `text ${String(id)}`,
      2,
    ).features;
    const featuresOf = (role: string) =>
      drawn.filter(({ properties }) => properties['role'] === role);
    expect(featuresOf('label').map(({ properties }) => properties['text'])).toEqual(['text 1']);
    // Its line and its ends are still drawn.
    expect(featuresOf('shape')).toHaveLength(2);
    expect(featuresOf('vertex')).toHaveLength(4);
  },
);
