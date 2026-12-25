import { expect, test } from 'vitest';
import { MEASURE_LOOK } from '../model/look.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { measureFeatures } from './features.ts';
import { PALETTE } from './paints.ts';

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
      labelStyle: { ...FIGURE_STYLE, isBold: id === 2, outline: id === 2 ? 'dark' : 'light' },
      paint: null,
      look: MEASURE_LOOK,
      hasFigures: true,
      extent: null,
      marker: null,
      points: [ALPHA, BRAVO],
      branches: [],
      shape: 'straight',
      bends: [],
      ways: [],
      rings: [],
      groupId: null,
      typeId: null,
      isLocked: false,
    });
    const drawn = measureFeatures([distance(1), distance(2)], ({ id }) => `text ${String(id)}`, {
      metresPerPx: 1,
      palette: PALETTE,
    }).features;
    const featuresOf = (role: string) =>
      drawn.filter(({ properties }) => properties['role'] === role);
    expect(featuresOf('label').map(({ properties }) => properties['text'])).toEqual([
      'text 1',
      'text 2',
    ]);
    // Light ink where the outline is dark, or the label could not be read.
    const [plain, bold] = featuresOf('label').map(({ properties }) => properties);
    expect(plain).toMatchObject({ face: '', ink: bold?.['halo'], halo: bold?.['ink'] });
    expect(bold).toMatchObject({ face: 'bold' });
    expect(featuresOf('shape')).toHaveLength(2);
    expect(featuresOf('vertex')).toHaveLength(4);
  },
);
