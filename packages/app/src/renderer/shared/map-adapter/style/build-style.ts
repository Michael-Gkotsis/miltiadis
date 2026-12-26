/**
 * The style of the map for a mounted terrain pack (M1 plan 3.4, 3.5, 7.2; STD-PAT-14).
 *
 * @remarks
 * Owns: the sources of a pack, the order of its layers and of the overlays over them, which groups
 * are hidden, and the style of the map with no pack.
 * Does not own: the layers of each kind (`fragments/`), those of an overlay (`overlay.ts`), the tiles
 * (`../pmtiles/protocol.ts`) or
 * setting the style on the map (`../index.ts`).
 * Runs in: Electron renderer.
 *
 * SECURITY: the style holds no URL of a server: no `glyphs`, no `sprite`, and every tile URL is
 * `pmtiles://`, which only the pack protocol answers. MapLibre draws the glyphs from the bundled font.
 *
 * INVARIANT: the layers of a group lie together, and the groups lie in the order of
 * `LAYER_GROUP_IDS`; a layer that is added to a group goes in by that order. In a pack with a photo the
 * buildings and then the photo lie between the shading and the contours, whether the photo is shown or not,
 * so slope and visibility colours lie over the buildings there. The cover of the ground outside the frame
 * belongs to no group and lies under the labels. Map sheets, the group `sheets`, lie over all of the pack
 * but its names, and under the grid and whatever is drawn or worked out.
 */
import { LAYER_GROUP_IDS, type PackLayer, type PackManifest } from '@miltiadis/domain';
import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { BLOCK_SOURCE, blockLayers } from './fragments/blocks.ts';
import { buildingLayers, roadLayers } from './fragments/culture.ts';
import { frameLayers, frameSource } from './fragments/frame.ts';
import { imageryLayers, landcoverLayers, waterLayers } from './fragments/ground.ts';
import { labelLayers, type LabelLocale } from './fragments/labels.ts';
import { contourLayers, hillshadeLayers } from './fragments/relief.ts';
import { asideFrom, sheetLayers, sheetSources, type MapSheetLayer } from './fragments/sheets.ts';
import { groupOf, type MapGroupId } from './group.ts';
import { MAP_FONT, type MapLook } from './look.ts';
import { isAsleep, isUpright, type StyleOverlay } from './overlay.ts';

export type { LabelLocale };
export type { MapLook };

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
  readonly hidden: ReadonlySet<MapGroupId>;
  readonly tileUrl: (mountId: string, file: string) => string;
  /** 0 to 1; opaque without it. */
  readonly imageryOpacity?: number;
  /** The map sheets over the pack, the lowest first. */
  readonly sheets?: readonly MapSheetLayer[];
  /** What is drawn over a pack. */
  readonly overlays?: Iterable<StyleOverlay>;
  /** How many times its height the ground is raised; null for a flat map. */
  readonly relief?: number | null;
  /** Whether raised ground carries its buildings and trees; it does when left out. */
  readonly hasObjects?: boolean;
  /** Where the raised ground comes from when better heights lie over those of the pack. */
  readonly ground?: StyleGround | null;
}

/** The source of a ground that is not the pack's own; a new name brings new tiles. */
export interface StyleGround {
  readonly id: string;
  readonly tileUrl: string;
  readonly maxZoom: number;
}

/** `layers` with those that are painted onto raised ground first, then what stands upright on it. */
function drapedFirst(layers: readonly LayerSpecification[]): LayerSpecification[] {
  return [...layers.filter((layer) => !isUpright(layer)), ...layers.filter(isUpright)];
}

/** `layer` with its words along lines, heights and road names, turned up to the reader of a tilted map. */
function standing(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'symbol' || layer.layout?.['symbol-placement'] !== 'line') return layer;
  return { ...layer, layout: { ...layer.layout, 'text-pitch-alignment': 'viewport' } };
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

/** Whether a photo of the ground is drawn: the pack has one and its group is not hidden. */
export const isPhotoShown = ({ layers }: PackManifest, hidden: ReadonlySet<MapGroupId>): boolean =>
  !hidden.has('imagery') && layers.some(({ key }) => key === 'imagery');

/**
 * The heights to which the map in 3D raises the ground: with trees and buildings when a survey measured them
 * and they are wanted, for a photo over the bare ground lets roofs run down the slope.
 */
export const raisedFrom = (
  layers: readonly PackLayer[],
  hasObjects = true,
): PackLayer | undefined =>
  (hasObjects ? layers.find(({ key }) => key === 'surface') : undefined) ??
  layers.find(({ key }) => key === 'elevation');

function sourceOf(layer: PackLayer, pack: BasePack, options: StyleOptions): SourceSpecification {
  const tiles = {
    tiles: [options.tileUrl(pack.mountId, layer.path)],
    minzoom: layer.minZoom,
    maxzoom: layer.maxZoom,
    bounds: boundsOf(pack.manifest),
  };
  switch (layer.key) {
    case 'elevation':
    case 'surface':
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
    case 'objects':
      return { type: 'vector', ...tiles };
  }
}

/** Marks the layers for which `isHidden` holds as not shown. */
function hide(
  layers: readonly LayerSpecification[],
  isHidden: (layer: LayerSpecification) => boolean,
): LayerSpecification[] {
  return layers.map((layer) =>
    isHidden(layer) ? { ...layer, layout: { ...layer.layout, visibility: 'none' } } : layer,
  );
}

/** Whether the group of a layer is one of `hidden`. */
const isIn = (hidden: ReadonlySet<MapGroupId>) => (layer: LayerSpecification) => {
  const group = groupOf(layer);
  return group !== undefined && hidden.has(group);
};

/** The empty ground with the overlays on it: what was measured is a place, with a pack or without. */
function groundStyle(
  background: LayerSpecification,
  { overlays = [], hidden, look }: StyleOptions,
): StyleSpecification {
  const over = [...overlays].sort(
    (a, b) => LAYER_GROUP_IDS.indexOf(a.group) - LAYER_GROUP_IDS.indexOf(b.group),
  );
  const sources = over.map(({ id, data }) => [id, { type: 'geojson' as const, data }] as const);
  const layers = over.flatMap((overlay) => overlay.layersIn(look.palette));
  return {
    version: 8,
    sources: Object.fromEntries(sources),
    layers: [background, ...hide(layers, isIn(hidden))],
  };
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
  if (pack === null) return groundStyle(background, options);

  const { manifest, labelLocale } = pack;
  const archives = new Map(manifest.layers.map((layer) => [layer.key, layer]));
  const sources: Record<string, SourceSpecification> = { frame: frameSource(manifest) };
  for (const [key, layer] of archives) {
    // The flat map shows neither the surface nor blocks; the raised one has a source of its own below.
    if (key !== 'surface' && key !== 'objects') sources[key] = sourceOf(layer, pack, options);
  }
  const elevation = archives.get('elevation');
  const { relief = null, ground = null, hasObjects = true, sheets = [] } = options;
  const heights = raisedFrom(manifest.layers, hasObjects);
  const isRaised = relief !== null && heights !== undefined;
  // Its own source, as MapLibre asks for: the hillshade picks other tiles than the ground. A measured surface has
  // another name than the bare ground: under the same one MapLibre would keep the ground that it has.
  const terrain = ground?.id ?? (heights?.key === 'surface' ? 'terrain-surface' : 'terrain');
  if (isRaised) {
    const raised = sourceOf(heights, pack, options);
    sources[terrain] =
      ground === null || raised.type !== 'raster-dem'
        ? raised
        : { ...raised, tiles: [ground.tileUrl], maxzoom: ground.maxZoom };
  }
  // Estimated heights stand as plain blocks; a measured surface already raises the ground itself.
  const blocks = archives.get('objects');
  const hasBlocks = isRaised && hasObjects && blocks !== undefined && !archives.has('surface');
  if (hasBlocks) sources[BLOCK_SOURCE] = sourceOf(blocks, pack, options);
  const font = [...MAP_FONT];
  const overlays = [...(options.overlays ?? [])].sort(
    (a, b) => LAYER_GROUP_IDS.indexOf(a.group) - LAYER_GROUP_IDS.indexOf(b.group),
  );
  for (const { id, data } of overlays) sources[id] = { type: 'geojson', data };

  Object.assign(
    sources,
    sheetSources(sheets, (key) => options.tileUrl(pack.mountId, key)),
  );

  const hasPhoto = archives.has('imagery');
  const own = [
    background,
    ...landcoverLayers(palette),
    ...waterLayers(palette),
    ...(elevation === undefined ? [] : hillshadeLayers(palette)),
    // A photo lies over what it shows itself, so that the map goes on where the photo ends or is transparent.
    ...(hasPhoto
      ? [
          ...buildingLayers(palette),
          ...imageryLayers(options.imageryOpacity ?? 1, look.imageryLight),
        ]
      : []),
    // Flat ground has no contour archive.
    ...(archives.has('contours') ? contourLayers(look, font) : []),
    ...roadLayers(palette, isPhotoShown(manifest, options.hidden)),
    ...(hasPhoto ? [] : buildingLayers(palette)),
    ...(elevation === undefined ? [] : frameLayers(palette, elevation.maxZoom)),
    ...(hasBlocks ? blockLayers(palette, blocks.vectorLayers, relief) : []),
    ...labelLayers(look, font, labelLocale),
  ];
  // With a sheet the heights of the contours go up to the other names, or it would cover them alone.
  const layers =
    sheets.length === 0
      ? own
      : [
          ...own.filter((layer) => !isUpright(layer)),
          ...sheetLayers(sheets, look.imageryLight ?? 1),
          ...asideFrom(sheets, own.filter(isUpright)),
        ];
  // The groups of overlays lie over those of the pack.
  const layersOf = (of: readonly StyleOverlay[]) =>
    of.flatMap((overlay) =>
      hide(overlay.layersIn(look.palette), (layer) => isRaised && isAsleep(overlay, layer)),
    );
  const isGrid = ({ group }: StyleOverlay) => group === 'mgrs-grid';
  const grid = layersOf(overlays.filter(isGrid));
  const drawn = layersOf(overlays.filter((overlay) => !isGrid(overlay)));
  // For speed: MapLibre paints each run of layers between two upright ones into textures of its own, one for each
  // tile of the ground, and draws the ground once for each run. So there are two runs in place of some eight:
  // the pack with the grid, and what is drawn on it, whose every change then leaves the textures of the pack
  // alone. While nothing is drawn, the second run is not there: its layers sleep.
  const order = (of: LayerSpecification[]) => (isRaised ? drapedFirst(of) : of).map(standing);
  return {
    version: 8,
    sources,
    layers: hide([...order([...layers, ...grid]), ...order(drawn)], isIn(options.hidden)),
    ...(isRaised
      ? {
          terrain: { source: terrain, exaggeration: relief },
          sky: {
            // The same as the ground outside the pack, so that nothing looks like land where there is none.
            'sky-color': palette['map-outside'],
            'horizon-color': palette['map-outside'],
            'fog-color': palette['map-outside'],
            'fog-ground-blend': 1,
          },
        }
      : {}),
  };
}
