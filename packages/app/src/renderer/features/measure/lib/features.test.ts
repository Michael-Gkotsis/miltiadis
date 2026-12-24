import { expect, test } from 'vitest';
import type { Measurement } from '../model/measurement.ts';
import { measureFeatures } from './features.ts';

const ALPHA = { latDeg: 38.00165228, lonDeg: 23.99349318 };
const BRAVO = { latDeg: 38.00165173, lonDeg: 24.00487875 };

test(
  'every finished measurement is drawn with its ends and its label',
  { tags: ['exit:M01-X04'] },
  () => {
    const distance = (id: number): Measurement => ({
      id,
      kind: 'distance',
      label: '',
      paint: null,
      points: [ALPHA, BRAVO],
      branches: [],
      rings: [],
    });
    const drawn = measureFeatures(
      [distance(1), distance(2)],
      ({ id }) => `text ${String(id)}`,
    ).features;
    const featuresOf = (role: string) =>
      drawn.filter(({ properties }) => properties['role'] === role);
    expect(featuresOf('label').map(({ properties }) => properties['text'])).toEqual([
      'text 1',
      'text 2',
    ]);
    expect(featuresOf('shape')).toHaveLength(2);
    expect(featuresOf('vertex')).toHaveLength(4);
  },
);
