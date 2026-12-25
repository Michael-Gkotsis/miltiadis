/**
 * The layers that finished measurements and range rings are drawn with (M1 plan 8).
 *
 * @remarks
 * Owns: their look: the colours and the lines of the mock-up (`s_main.py`).
 * Does not own: the features they draw (`features.ts`) or where the overlays lie
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import type { OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';

/** The colours of the map are the same in every theme. */
const color = COLORS.dark;

type SymbolSpec = Extract<OverlayLayerSpec, { type: 'symbol' }>;

/** The faces that a label can have, by the name of the font in which the map asks for each. */
const FACES = ['bold', 'italic', 'bolditalic'] as const;
const FONTS: Readonly<Record<(typeof FACES)[number], string>> = {
  bold: 'Inter Bold',
  italic: 'Inter Medium Italic',
  bolditalic: 'Inter Bold Italic',
};

/** A label of `id`, written as its feature says (`features.ts`). */
function label(id: string, role: string, anchor: 'left' | 'center' | 'bottom'): SymbolSpec {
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
      'text-offset': anchor === 'left' ? [1, -0.6] : [0, anchor === 'bottom' ? -0.2 : 0],
      // Of labels in the same place one stays, and the names of the map give way to it; a text is
      // what the planner wrote, so it always stands.
      'text-allow-overlap': role === 'text',
      'text-ignore-placement': false,
      'symbol-sort-key': ['get', 'rank'],
    },
    paint: {
      'text-color': ['get', 'ink'],
      'text-halo-color': ['get', 'halo'],
      'text-halo-width': ['get', 'haloPx'],
    },
  };
}

export const MEASURE_LAYERS: readonly OverlayLayerSpec[] = [
  {
    id: 'measure-fill',
    type: 'fill',
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.18 },
  },
  {
    id: 'measure-casing',
    type: 'line',
    filter: ['==', ['get', 'role'], 'shape'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color['paper-ink'], 'line-width': 4 },
  },
  {
    id: 'measure-line',
    type: 'line',
    filter: ['==', ['get', 'role'], 'shape'],
    paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [3, 2] },
  },
  {
    id: 'measure-vertex',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'vertex'],
    paint: {
      'circle-radius': 4,
      'circle-color': ['get', 'color'],
      'circle-stroke-color': color['paper-ink'],
      'circle-stroke-width': 1.5,
    },
  },
  label('measure-label', 'label', 'left'),
  label('measure-area-label', 'area-label', 'center'),
  label('measure-text', 'text', 'center'),
];

export const RING_LAYERS: readonly OverlayLayerSpec[] = [
  {
    id: 'range-rings-fill',
    type: 'fill',
    filter: ['==', ['get', 'role'], 'fill'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.25 },
  },
  {
    id: 'range-rings-line',
    type: 'line',
    filter: ['==', ['get', 'role'], 'shape'],
    paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [4, 3] },
  },
  {
    id: 'range-rings-centre',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'vertex'],
    paint: {
      'circle-radius': 3.5,
      'circle-color': color['map-key-terrain'],
      'circle-stroke-color': color['map-halo'],
      'circle-stroke-width': 1.5,
    },
  },
  label('range-rings-label', 'label', 'bottom'),
];
