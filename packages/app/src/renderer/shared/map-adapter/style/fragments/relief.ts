/**
 * Style fragments of the relief: hillshade from the display elevation and the contour lines
 * (M1 plan 3.4, 3.5).
 *
 * @remarks
 * Owns: the layers of the groups `hillshade` and `contours`.
 * Does not own: the sources (`../build-style.ts`) or the contour intervals (the pack builder).
 * Runs in: Electron renderer.
 *
 * Hillshade uses MapLibre's standard method, which leaves flat ground its own colour: only a slope
 * is darkened or lightened, so land cover and water keep the colours of the tokens.
 *
 * The builder puts each contour in one of three layers, so all three are drawn: `contour_100` every
 * fourth index contour, `contour_25` the other index contours, `contour_5` the rest.
 *
 * INVARIANT: the display elevation is a picture. Nothing reads a height from it (M1 plan 3.5).
 */
import type { LayerSpecification } from 'maplibre-gl';
import { inGroup } from '../group.ts';
import type { MapLook, MapPalette } from '../look.ts';

/** The sun of the mockup: from the north-west, fixed to the ground. */
export const HILLSHADE_SUN_AZIMUTH_DEG = 315;

export function hillshadeLayers(palette: MapPalette): LayerSpecification[] {
  return inGroup('hillshade', [
    {
      id: 'hillshade',
      type: 'hillshade',
      source: 'elevation',
      paint: {
        'hillshade-illumination-anchor': 'map',
        'hillshade-illumination-direction': HILLSHADE_SUN_AZIMUTH_DEG,
        'hillshade-exaggeration': 0.5,
        'hillshade-shadow-color': palette['map-relief-shade'],
        'hillshade-highlight-color': palette['map-relief-light'],
        'hillshade-accent-color': palette['map-relief-accent'],
      },
    },
  ]);
}

/** The three contour layers of an archive: width at zoom 16 and opacity. */
const CONTOURS = [
  { layer: 'contour_5', color: 'map-contour', width: 0.7, opacity: 0.6, isIndex: false },
  { layer: 'contour_25', color: 'map-contour-index', width: 1.2, opacity: 0.8, isIndex: true },
  { layer: 'contour_100', color: 'map-contour-index', width: 1.8, opacity: 0.9, isIndex: true },
] as const;

/** The layers of the tiles that hold contours; each contour has its height as `elev_m`. */
export const CONTOUR_TILE_LAYERS: readonly string[] = CONTOURS.map(({ layer }) => layer);

export function contourLayers({ palette, textPx }: MapLook, font: string[]): LayerSpecification[] {
  const lines = CONTOURS.map(({ layer, color, width, opacity }): LayerSpecification => ({
    id: layer,
    type: 'line',
    source: 'contours',
    'source-layer': layer,
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': palette[color],
      'line-opacity': opacity,
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, width * 0.6, 16, width],
    },
  }));
  // Heights along the index contours, once a line is wide enough apart to read them.
  const heights = CONTOURS.filter((contour) => contour.isIndex).map(
    ({ layer }): LayerSpecification => ({
      id: `${layer}-height`,
      type: 'symbol',
      source: 'contours',
      'source-layer': layer,
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 320,
        'text-field': ['to-string', ['get', 'elev_m']],
        'text-font': font,
        'text-size': textPx.line,
        'text-max-angle': 30,
      },
      paint: {
        'text-color': palette['map-contour-ink'],
        'text-halo-color': palette['map-halo'],
        'text-halo-width': 1.2,
      },
    }),
  );
  return inGroup('contours', [...lines, ...heights]);
}
