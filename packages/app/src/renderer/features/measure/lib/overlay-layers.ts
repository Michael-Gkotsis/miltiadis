/**
 * The layers that finished measurements and range rings are drawn with (M1 plan 8).
 *
 * @remarks
 * Owns: their look: the colours and the lines of the mock-up (`s_main.py`).
 * Does not own: the features they draw (`features.ts`) or where the overlays lie
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import type { MapPalette, OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import { DASHES } from './drawn-look.ts';
import { paletteOf } from './paints.ts';

type SymbolSpec = Extract<OverlayLayerSpec, { type: 'symbol' }>;

/** The faces that a label can have, by the name of the font in which the map asks for each. */
const FACES = ['bold', 'italic', 'bolditalic'] as const;
const FONTS: Readonly<Record<(typeof FACES)[number], string>> = {
  bold: 'Inter Bold',
  italic: 'Inter Medium Italic',
  bolditalic: 'Inter Bold Italic',
};

/** A label of `id`, written as its feature says (`features.ts`). */
function label(
  id: string,
  role: string,
  anchor: 'left' | 'center' | 'bottom' | 'top',
  more: SymbolSpec['layout'] = {},
): SymbolSpec {
  const faces = FACES.flatMap((face) => [face, ['literal', [FONTS[face], 'Inter']]] as const);
  return {
    id,
    type: 'symbol',
    filter: ['==', ['get', 'role'], role],
    layout: {
      'text-field': ['get', 'text'],
      // SAFETY: a `match` of names and fonts, which the types of MapLibre cannot spell for a list.
      'text-font': [
        'match',
        ['get', 'face'],
        ...faces,
        ['literal', ['Inter Medium', 'Inter']],
      ] as unknown as string[],
      'text-size': ['get', 'size'],
      'text-rotate': ['get', 'turn'],
      // In ems: a readout stays on one line.
      'text-max-width': 30,
      'text-anchor': anchor,
      // Each line begins beside the point.
      'text-justify': 'auto',
      'text-offset':
        anchor === 'left' ? [1, -0.6] : [0, { bottom: -0.2, top: 1.2, center: 0 }[anchor]],
      // Of labels in the same place one stays, and the names of the map give way to it; a text is
      // what the planner wrote, so it always stands.
      'text-allow-overlap': role === 'text' || role === 'note',
      'text-ignore-placement': false,
      'symbol-sort-key': ['get', 'rank'],
      ...more,
    },
    paint: {
      'text-opacity': ['get', 'opacity'],
      'text-color': ['get', 'ink'],
      'text-halo-color': ['get', 'halo'],
      'text-halo-width': ['get', 'haloPx'],
    },
  };
}

/** How much of a feature is there: less than all of it while it appears. */
const SEEN: ['get', string] = ['get', 'opacity'];
const FILLED: ['*', ['get', string], ['get', string]] = [
  '*',
  ['get', 'opacity'],
  ['get', 'strength'],
];

/** The paper that a note is written on. */
export const NOTE_PICTURE = 'drawing-note';

/** How far a tick stands out from its line. */
const TICK_PX = 8;

export const measureLayers = (colors: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'measure-fill',
    type: 'fill',
    filter: ['==', ['get', 'role'], 'fill'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': FILLED },
  },
  {
    id: 'measure-pattern',
    type: 'fill',
    filter: ['==', ['get', 'role'], 'pattern'],
    paint: { 'fill-pattern': ['get', 'picture'], 'fill-opacity': FILLED },
  },
  {
    id: 'measure-casing',
    type: 'line',
    filter: ['in', ['get', 'role'], ['literal', ['shape', 'mark', 'head']]],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'edge'],
      'line-width': ['get', 'edgePx'],
      'line-opacity': SEEN,
    },
  },
  {
    id: 'measure-ticks',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'shape'], ['==', ['get', 'line'], 'ticks']],
    // Each tick is one short dash of a wide line that runs beside the drawn one.
    paint: {
      'line-opacity': SEEN,
      'line-color': ['get', 'color'],
      'line-width': TICK_PX,
      'line-offset': ['+', ['/', ['get', 'px'], 2], TICK_PX / 2],
      'line-dasharray': [1.6 / TICK_PX, 1.4],
    },
  },
  {
    id: 'measure-solid',
    type: 'line',
    filter: [
      'all',
      ['in', ['get', 'role'], ['literal', ['shape', 'mark']]],
      ['!', ['in', ['get', 'line'], ['literal', Object.keys(DASHES)]]],
    ],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['get', 'px'],
      'line-gap-width': ['get', 'gapPx'],
      'line-opacity': SEEN,
    },
  },
  ...Object.entries(DASHES).map(([line, dash]): OverlayLayerSpec => ({
    id: `measure-${line}`,
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'shape'], ['==', ['get', 'line'], line]],
    layout: { 'line-cap': line === 'dotted' ? 'round' : 'butt' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['get', 'px'],
      'line-dasharray': [...dash],
      'line-opacity': SEEN,
    },
  })),
  {
    id: 'measure-head',
    type: 'fill',
    filter: ['==', ['get', 'role'], 'head'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': SEEN },
  },
  {
    id: 'measure-vertex',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'vertex'],
    paint: {
      'circle-radius': 4,
      'circle-color': ['get', 'color'],
      'circle-opacity': SEEN,
      'circle-stroke-opacity': SEEN,
      'circle-stroke-color': paletteOf(colors).lightsEdge,
      'circle-stroke-width': 1.5,
    },
  },
  label('measure-label', 'label', 'left'),
  label('measure-area-label', 'area-label', 'center'),
  // Written again and again along a long line, and turned with it.
  label('measure-along-label', 'along-label', 'center', {
    'symbol-placement': 'line',
    // On a tilted map it stands towards the reader; flat on the ground it is squashed.
    'text-pitch-alignment': 'viewport',
    'symbol-spacing': 320,
    'text-offset': [0, -1],
  }),
  {
    id: 'measure-marker',
    type: 'symbol',
    filter: ['==', ['get', 'role'], 'marker'],
    layout: {
      'icon-image': ['get', 'picture'],
      'icon-size': ['get', 'scale'],
      'icon-allow-overlap': true,
      'text-field': ['get', 'number'],
      'text-font': ['Inter Bold', 'Inter'],
      'text-size': ['get', 'size'],
      'text-allow-overlap': true,
    },
    paint: { 'text-color': ['get', 'ink'], 'icon-opacity': SEEN, 'text-opacity': SEEN },
  },
  label('measure-marker-label', 'marker-label', 'top'),
  label('measure-note', 'note', 'center', {
    'icon-image': NOTE_PICTURE,
    'icon-text-fit': 'both',
    'icon-text-fit-padding': [6, 8, 6, 8],
    'icon-allow-overlap': true,
    'text-justify': 'left',
    'text-max-width': 14,
  }),
  label('measure-text', 'text', 'center'),
];

export const ringLayers = (colors: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'range-rings-fill',
    type: 'fill',
    filter: ['==', ['get', 'role'], 'fill'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['*', SEEN, 0.25] },
  },
  {
    id: 'range-rings-line',
    type: 'line',
    filter: ['==', ['get', 'role'], 'shape'],
    paint: {
      'line-color': ['get', 'color'],
      'line-width': 2,
      'line-dasharray': [4, 3],
      'line-opacity': SEEN,
    },
  },
  {
    id: 'range-rings-centre',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'vertex'],
    paint: {
      'circle-radius': 3.5,
      'circle-color': paletteOf(colors).ring,
      'circle-stroke-color': paletteOf(colors).darksEdge,
      'circle-stroke-width': 1.5,
      'circle-opacity': SEEN,
      'circle-stroke-opacity': SEEN,
    },
  },
  label('range-rings-label', 'label', 'bottom'),
];
