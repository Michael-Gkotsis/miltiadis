/**
 * The style of the map for a mounted terrain pack (M1 plan 3.4, 3.5, 7.2; STD-PAT-14).
 *
 * @remarks
 * Owns: the sources of a pack, the order of its layers, which groups are hidden, and the style of
 * the map with no pack.
 * Does not own: the layers of each kind (`fragments/`), the tiles (`../pmtiles/protocol.ts`) or
 * setting the style on the map (`../index.ts`).
 * Runs in: Electron renderer.
 *
 * SECURITY: the style holds no URL of a server: no `glyphs`, no `sprite`, and every tile URL is
 * `pmtiles://`, which only the pack protocol answers. MapLibre draws the glyphs from the bundled font.
 *
 * INVARIANT: the layers of a group lie together, and the groups lie in the order of
 * `LAYER_GROUP_IDS`; a layer that is added to a group goes in by that order. The cover of the ground
 * outside the frame belongs to no group and lies under the labels.
 */
import type { LayerGroupId, PackLayer, PackManifest } from '@miltiadis/domain';
import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { buildingLayers, roadLayers } from './fragments/culture.ts';
import { frameLayers, frameSource } from './fragments/frame.ts';
import { imageryLayers, landcoverLayers, waterLayers } from './fragments/ground.ts';
import { labelLayers, type LabelLocale } from './fragments/labels.ts';
import { contourLayers, hillshadeLayers } from './fragments/relief.ts';
import { groupOf } from './group.ts';
import type { MapLook } from './look.ts';

export type { LabelLocale };
export type { MapLook };

/**
 * The one font stack of the map, so that one glyph atlas serves every label (PERF-FLY-08). No font
 * is called "Inter Medium": MapLibre reads the weight from that name, and the canvas draws with the
 * bundled "Inter".
 */
const FONT = ['Inter Medium', 'Inter'];

/** A mounted pack, as the map draws it. */
export interface BasePack {
  /** The segment of `app://bundle/~pack/<mountId>/<file>`. */
  readonly mountId: string;
  readonly manifest: PackManifest;
  readonly labelLocale: LabelLocale;
}

export interface StyleOptions {
  readonly look: MapLook;
  /** The groups that are not shown. */
  readonly hidden: ReadonlySet<LayerGroupId>;
  readonly tileUrl: (mountId: string, file: string) => string;
}

/** The box of the pack in degrees: west, south, east, north. */
export function boundsOf({ extentE7 }: PackManifest): [number, number, number, number] {
  return [
    extentE7.minLonE7 / 1e7,
    extentE7.minLatE7 / 1e7,
    extentE7.maxLonE7 / 1e7,
    extentE7.maxLatE7 / 1e7,
  ];
}

function sourceOf(layer: PackLayer, pack: BasePack, options: StyleOptions): SourceSpecification {
  const tiles = {
    tiles: [options.tileUrl(pack.mountId, layer.path)],
    minzoom: layer.minZoom,
    maxzoom: layer.maxZoom,
    bounds: boundsOf(pack.manifest),
  };
  switch (layer.key) {
    case 'elevation':
      return {
        type: 'raster-dem',
        encoding: 'terrarium',
        tileSize: layer.tileSizePx ?? 512,
        ...tiles,
      };
    case 'imagery':
      return { type: 'raster', tileSize: layer.tileSizePx ?? 256, ...tiles };
    case 'basemap':
    case 'contours':
      return { type: 'vector', ...tiles };
  }
}

/** Marks the layers of the hidden groups as not shown. */
function hide(
  layers: LayerSpecification[],
  hidden: ReadonlySet<LayerGroupId>,
): LayerSpecification[] {
  return layers.map((layer) => {
    const group = groupOf(layer);
    if (group === undefined || !hidden.has(group)) return layer;
    return { ...layer, layout: { ...layer.layout, visibility: 'none' } };
  });
}

/** The style with `pack` on the map, or the empty ground for `null`. */
export function buildStyle(pack: BasePack | null, options: StyleOptions): StyleSpecification {
  const { look } = options;
  const { palette } = look;
  const background: LayerSpecification = {
    id: 'background',
    type: 'background',
    paint: { 'background-color': palette['map-ground'] },
  };
  if (pack === null) return { version: 8, sources: {}, layers: [background] };

  const { manifest, labelLocale } = pack;
  const archives = new Map(manifest.layers.map((layer) => [layer.key, layer]));
  const sources: Record<string, SourceSpecification> = { frame: frameSource(manifest) };
  for (const [key, layer] of archives) sources[key] = sourceOf(layer, pack, options);
  const elevation = archives.get('elevation');

  const layers = [
    background,
    ...(archives.has('imagery') ? imageryLayers() : []),
    ...landcoverLayers(palette),
    ...waterLayers(palette),
    ...(elevation === undefined ? [] : hillshadeLayers(palette)),
    // Flat ground has no contour archive.
    ...(archives.has('contours') ? contourLayers(look, FONT) : []),
    ...roadLayers(palette),
    ...buildingLayers(palette),
    ...(elevation === undefined ? [] : frameLayers(palette, elevation.maxZoom)),
    ...labelLayers(look, FONT, labelLocale),
  ];
  return { version: 8, sources, layers: hide(layers, options.hidden) };
}
