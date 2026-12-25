/** The drawings at a moment of a video (M02-T105). */
import {
  geodesicInverse,
  WHOLE_SHARE,
  type Geodetic,
  type SavedMapView,
  type SavedStep,
} from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { momentOf } from '@/entities/moment/index.ts';
import type { OverlayFeature } from '@/shared/map-adapter/index.ts';
import type { MeasureKind } from '../model/kinds.ts';
import { MEASURE_LOOK } from '../model/look.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { drawingAt, ringsAt } from './at-moment.ts';
import { drawingFeatures } from './features.ts';
import { PALETTE } from './paints.ts';
import { ringFeatures } from './ring-features.ts';

const VIEW: SavedMapView = {
  latE8: 0,
  lonE8: 0,
  zoomMilli: 0,
  bearingMilliDeg: 0,
  pitchMilliDeg: 0,
  is3d: false,
  heightScaleMilli: 1000,
  centreHeightMm: null,
};
const [A, B, C]: readonly [Geodetic, Geodetic, Geodetic] = [
  { latDeg: 41, lonDeg: 26 },
  { latDeg: 41, lonDeg: 26.01 },
  { latDeg: 41.01, lonDeg: 26.01 },
];
const SCENE = {
  metresPerPx: 2,
  palette: PALETTE,
  textOf: ({ label }: Measurement) => label,
  lengthOf: (places: readonly Geodetic[]) => `${String(places.length)} places`,
};

const drawn = (id: number, kind: MeasureKind, points: readonly Geodetic[]): Measurement => ({
  id,
  kind,
  label: 'Way',
  labelStyle: FIGURE_STYLE,
  paint: 'blue',
  look: { ...MEASURE_LOOK, line: 'solid', end: 'arrow', hasPoints: true },
  hasFigures: false,
  extent: null,
  marker: null,
  points,
  branches: [],
  shape: 'straight',
  bends: [],
  ways: [],
  rings: [],
  groupId: null,
  typeId: null,
  isLocked: false,
});

type Thing = Extract<SavedStep['thing'], { of: 'drawing' }>;
const step = (thing: Omit<Thing, 'of'>, more: Partial<SavedStep> = {}): SavedStep => ({
  id: 1,
  thing: { of: 'drawing', ...thing },
  kind: 'appears',
  startMs: 1000,
  lengthMs: 1000,
  pace: 'even',
  way: 'fade',
  fromShare: 0,
  toShare: WHOLE_SHARE,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  view: null,
  follows: null,
  ...more,
});

const only = (features: readonly OverlayFeature[], role: string): readonly OverlayFeature[] =>
  features.filter(({ properties }) => properties['role'] === role);

test(
  'a drawing whose steps are done is on the map as without a video, and before them it is not there',
  { tags: ['hot:view'] },
  () => {
    const line = drawn(3, 'arrow', [A, B, C]);
    const rings: Measurement = {
      ...drawn(4, 'rings', [A]),
      rings: [
        { radiusM: 500, paint: null, label: 'near' },
        { radiusM: 1000, paint: 'red', label: 'far' },
      ],
    };
    const steps = [
      step({ id: 3, part: 'line', ring: null }, { way: 'along', hasRest: true, hasLength: true }),
      step({ id: 3, part: 'label', ring: null }, { way: 'letters' }),
      step({ id: 4, part: 'ring', ring: 0 }, { way: 'grow' }),
      step({ id: 4, part: 'ring', ring: 1 }, { way: 'grow' }),
    ];
    const at = (ms: number) => momentOf({ view: VIEW, steps }, ms);
    const lineAt = (ms: number) => drawingAt(line, at(ms), SCENE, 0);
    const ringsOn = (ms: number) => ringsAt(rings, at(ms), ({ label }) => label, PALETTE);

    expect([...lineAt(0), ...only(ringsOn(0), 'shape')]).toEqual([]);
    expect(lineAt(2000)).toEqual(
      drawingFeatures(line, { metresPerPx: 2, palette: PALETTE, text: 'Way' }),
    );
    expect(ringsOn(2000)).toEqual(ringFeatures([rings], ({ label }) => label, PALETTE).features);

    // Halfway: the corner that the line has not come to is not marked, and a ring has half its radius.
    expect(only(lineAt(1400), 'vertex')).toHaveLength(1);
    expect(only(lineAt(1400), 'label').map(({ properties }) => properties['text'])).toEqual([
      'W',
      '2 places',
    ]);
    // What is still to come of the line lies dotted under it.
    expect(only(lineAt(1400), 'shape').map(({ properties }) => properties['line'])).toEqual([
      'dotted',
      'solid',
    ]);
    const [near] = only(ringsOn(1500), 'shape');
    const [north] = near?.geometry.type === 'LineString' ? near.geometry.coordinates : [];
    const radius = geodesicInverse(A, { lonDeg: north?.[0] ?? 0, latDeg: north?.[1] ?? 0 });
    expect(radius.ok ? radius.value.distanceM : 0).toBeCloseTo(250, 3);
  },
);

test(
  'a change of the look runs from one colour and width to the other, and two together do not jump',
  { tags: ['hot:view'] },
  () => {
    const line = drawn(3, 'arrow', [A, B, C]);
    const none = {
      paint: null,
      line: null,
      widthPx: null,
      fill: null,
      strengthPct: null,
      text: null,
      sizePx: null,
      radiusMm: null,
      place: null,
    };
    const all = { id: 3, part: 'all', ring: null } as const;
    const steps = [
      step(all, { kind: 'changes', change: { ...none, paint: 'red' } }),
      step(all, { kind: 'changes', startMs: 1500, change: { ...none, widthPx: 13 } }),
    ];
    const shapeAt = (ms: number) =>
      only(drawingAt(line, momentOf({ view: VIEW, steps }, ms), SCENE, 0), 'shape')[0]
        ?.properties ?? {};
    const channels = (color: unknown): readonly number[] =>
      [1, 3, 5].map((i) => Number.parseInt(String(color).slice(i, i + 2), 16));
    const [from, to] = [channels(PALETTE.paints.blue), channels(PALETTE.paints.red)];

    expect(shapeAt(0)['color']).toBe(PALETTE.paints.blue);
    expect(shapeAt(3000)).toMatchObject({ color: PALETTE.paints.red, px: 13 });
    channels(shapeAt(1500)['color']).forEach((value, i) => {
      expect(Math.abs(value - ((from[i] ?? 0) + (to[i] ?? 0)) / 2)).toBeLessThanOrEqual(1);
    });
    // The moment that the first ends, the second is halfway: neither the colour nor the width jumps.
    const [before, after] = [shapeAt(1999), shapeAt(2000)];
    expect(Math.abs(Number(before['px']) - Number(after['px']))).toBeLessThan(0.02);
    channels(before['color']).forEach((value, i) => {
      expect(Math.abs(value - (channels(after['color'])[i] ?? 0))).toBeLessThanOrEqual(1);
    });
  },
);
