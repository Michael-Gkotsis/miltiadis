import {
  readGeoJson,
  readGpx,
  readKml,
  writeGeoJson,
  writeGpx,
  writeKml,
} from '@miltiadis/domain/exchange';
import type { MapFeature } from '@miltiadis/domain/exchange';
import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { firstLookOf } from '../model/look.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { drawingFrom, featuresOf, MOST_POINTS_IN } from './exchange.ts';
import { PALETTE } from './paints.ts';

const at = (lonDeg: number, latDeg = 38): Geodetic => ({ latDeg, lonDeg });
const [A, B, C] = [at(24.1), at(24.2), at(24.15, 38.1)];
const drawing = (id: number, more: Partial<Measurement>): Measurement => ({
  ...{ id, kind: 'line', label: `n ${String(id)}`, labelStyle: FIGURE_STYLE, paint: 'red' },
  ...{ look: firstLookOf('line'), hasFigures: false, extent: null, marker: null, points: [A, B] },
  ...{ branches: [], shape: 'straight', bends: [], ways: [], rings: [], groupId: null, typeId: null },
  isLocked: false,
  ...more,
});
const DRAWN = [
  drawing(1, { branches: [[B, C]] }),
  drawing(2, { kind: 'closed', points: [A, B, C], shape: 'curved' }),
  drawing(3, {
    ...{ kind: 'rings', points: [C] },
    rings: [500, 900].map((radiusM) => ({ radiusM, paint: null, label: '' })),
  }),
  drawing(4, {
    ...{ kind: 'sector', points: [A] },
    extent: { kind: 'sector', fromDeg: 350, toDeg: 20, nearM: 0, farM: 800 },
  }),
  drawing(5, { kind: 'marker', points: [B], marker: { icon: 'flag', sizePx: 28, number: 1 } }),
  drawing(6, { kind: 'text', points: [C], label: 'Γέφυρα' }),
];
const LOOK = { palette: PALETTE, nameOf: ({ label }: Measurement) => label, noteOf: () => 'note' };
const from = (features: readonly MapFeature[]) =>
  features.flatMap((feature, i) => drawingFrom(feature, i + 1, PALETTE) ?? []);

test(
  'a drawing of every form goes out as a plain shape and comes back as it was, by each format',
  { tags: ['format'] },
  () => {
    const features = featuresOf([...DRAWN, drawing(7, { isHidden: true })], [], LOOK);
    expect(features.map(({ shape }) => shape).join(' ')).toBe(
      'line line area area area area point point',
    );
    const content = { title: 'Crossing', marking: '', features };
    const files = [
      readGeoJson(writeGeoJson(content)),
      readKml(writeKml(content)),
      readGpx(writeGpx(content)),
    ];
    for (const read of files) {
      if (!read.ok) throw new Error(read.error);
      const back = from(read.value.features).sort((a, b) => a.label.localeCompare(b.label));
      expect(back).toEqual(DRAWN.map((each, i) => ({ ...each, id: back[i]?.id })));
    }
  },
);

test(
  'a shape of another program becomes a drawing in the nearest colour, and one moved there is moved here',
  { tags: ['format'] },
  () => {
    const foreign = { name: ' Spring ', note: '', stroke: '#fe0000', fill: null, own: null };
    const place = (i: number) => ({
      latE8: 3_800_000_000 + (i % 7) * 1_000,
      lonE8: 2_400_000_000 + i * 9_000,
    });
    const long = Array.from({ length: 3 * MOST_POINTS_IN }, (_, i) => place(i));
    const [spring, way] = from([
      { ...foreign, shape: 'point', points: [place(0)] },
      { ...foreign, shape: 'line', points: long },
    ]);
    expect(spring).toMatchObject({ kind: 'marker', label: 'Spring', paint: 'red' });
    expect(way?.points.length).toBeLessThanOrEqual(MOST_POINTS_IN);

    const [out] = featuresOf([drawing(1, {})], [], LOOK);
    if (out === undefined) throw new Error('nothing went out');
    const [moved] = from([{ ...out, points: [place(1), place(2)] }]);
    expect(moved?.points[0]).toEqual({ latDeg: 38.000_01, lonDeg: 24.000_09 });
  },
);
