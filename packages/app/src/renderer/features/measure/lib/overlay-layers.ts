/**
 * The layers that finished measurements and range rings are drawn with (M1 plan 8).
 *
 * @remarks
 * Owns: their look: the colours and the type size of the mock-up (`s_main.py`).
 * Does not own: the features they draw (`features.ts`) or where the overlays lie
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import type { OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import { COLORS, TYPE } from '@/shared/ui/index.ts';

/** The colours of the map are the same in every theme. */
const color = COLORS.dark;

type SymbolSpec = Extract<OverlayLayerSpec, { type: 'symbol' }>;

/** A label of `id`, drawn over a halo so that it reads on any ground. */
function label(id: string, ink: string, anchor: 'left' | 'center' | 'bottom'): SymbolSpec {
  return {
    id,
    type: 'symbol',
    filter: ['==', ['get', 'role'], 'label'],
    layout: {
      'text-field': ['get', 'text'],
      'text-size': TYPE.caption.sizePx,
      // In ems: a readout stays on one line.
      'text-max-width': 30,
      'text-anchor': anchor,
      'text-offset': anchor === 'left' ? [0.8, -0.6] : [0, anchor === 'bottom' ? -0.2 : 0],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': ink, 'text-halo-color': color['map-halo'], 'text-halo-width': 1.5 },
  };
}

/** A text that a planner put on the map: larger than a figure, in its own colour. */
function textLayer(): OverlayLayerSpec {
  const base = label('measure-text', color['paper-ink'], 'center');
  return {
    ...base,
    type: 'symbol',
    filter: ['==', ['get', 'role'], 'text'],
    layout: { ...base.layout, 'text-size': TYPE.title.sizePx },
    paint: { ...base.paint, 'text-color': ['get', 'color'], 'text-halo-width': 2 },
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
  label('measure-label', color['paper-ink'], 'left'),
  {
    ...label('measure-area-label', color['paper-ink'], 'center'),
    filter: ['==', ['get', 'role'], 'area-label'],
  },
  textLayer(),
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
  label('range-rings-label', color['map-key-terrain-ink'], 'bottom'),
];
