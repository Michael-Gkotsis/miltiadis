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
 * INVARIANT: names lie over every line and area, so that nothing that is drawn runs through a name: first the
 * pack, the grid and the drawings, then the words of the pack and of the grid, then the points, the markers
 * and the words of the drawings. Within each of these the layers of a group lie together, and the
 * groups lie in the order of `LAYER_GROUP_IDS`. In a pack with a photo the
 * buildings and then the photo lie between the shading and the contours, whether the photo is shown or not,
 * so slope and visibility colours lie over the buildings there. The cover of the ground outside the frame
 * belongs to no group and lies under the labels. Map sheets, the group `sheets`, lie over all of the pack
 * but its names, and under the grid and whatever is drawn or worked out.
 */
import { LAYER_GROUP_IDS, type OverviewManifest, type PackManifest } from '@miltiadis/domain';
import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { BLOCK_SOURCE, blockLayers } from './fragments/blocks.ts';
import { buildingLayers, roadLayers } from './fragments/culture.ts';
import {
  archivesOf,
  raisedOf,
  tilePackOf,
  type Archive,
  type GroundOnMap,
} from '../frame-ground.ts';
import { tileUrlOf } from '../pmtiles/protocol.ts';
import { coverSource, frameLayers, frameSource } from './fragments/frame.ts';
import { imageryLayers, landcoverLayers, waterLayers } from './fragments/ground.ts';
import { labelLayers, type LabelLocale } from './fragments/labels.ts';
import { contourLayers, hillshadeLayers } from './fragments/relief.ts';
import { asideFrom, sheetLayers, sheetSources, type MapSheetLayer } from './fragments/sheets.ts';
import { groupOf, type MapGroupId } from './group.ts';
import { MAP_FONT, type MapLook } from './look.ts';
import { isAsleep, isUpright, type StyleOverlay } from './overlay.ts';

export type { LabelLocale };
export type { MapLook };

/** A mounted overview pack: a coarse map of a region, for the ground that no pack has (M16). */
export interface BaseOverview {
  readonly mountId: string;
  readonly manifest: OverviewManifest;
}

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
  /** Packs that lie on the map beside the open one, in the order in which they count after it. */
  readonly beside?: readonly BasePack[];
  /** What lies under and between them; none without it. */
  readonly overview?: BaseOverview | null;
  /** 0 to 1; opaque without it. */
  readonly imageryOpacity?: number;
  /** The map sheets over the packs, the lowest first. */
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

const isWritten = ({ type }: LayerSpecification): boolean => type === 'symbol';

/** Stands between the pack and the drawings on raised ground, and draws nothing: `inOrder` says why. */
export const DIVIDER_LAYER = 'ground-divider';
const divider: LayerSpecification = { id: DIVIDER_LAYER, type: 'symbol', source: 'frame' };

/**
 * The layers of the pack with the grid, and those of what is drawn on it, from the lowest to the highest.
 *
 * For speed on raised ground: MapLibre paints each run of layers between two that stand upright into textures
 * of its own, one for each tile of the ground, and draws the ground once for each run. So there are two runs:
 * the pack with the grid, and what is drawn on it, whose every change then leaves the textures of the pack
 * alone. The names lie over both, so a layer without a feature keeps the two apart. While nothing is drawn,
 * the second run is not there: its layers sleep.
 */
function inOrder(
  pack: readonly LayerSpecification[],
  drawn: readonly LayerSpecification[],
  isRaised: boolean,
): LayerSpecification[] {
  const painted = pack.filter((layer) => !isWritten(layer));
  return [
    ...painted.filter((layer) => !isUpright(layer)),
    // Buildings, which stand on the ground under all that is drawn.
    ...painted.filter(isUpright),
    ...(isRaised ? [divider] : []),
    ...drawn.filter((layer) => !isUpright(layer)),
    ...pack.filter(isWritten),
    // With the points, which say exactly where something is: a name could hide one whole.
    ...drawn.filter(isUpright),
  ];
}

/** `layer` with its words along lines, heights and road names, turned up to the reader of a tilted map. */
function standing(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'symbol' || layer.layout?.['symbol-placement'] !== 'line') return layer;
  return { ...layer, layout: { ...layer.layout, 'text-pitch-alignment': 'viewport' } };
}

/** The box of the pack in degrees: west, south, east, north. */
export function boundsOf({
  extentE7,
}: Pick<PackManifest, 'extentE7'>): [number, number, number, number] {
  return [
    extentE7.minLonE7 / 1e7,
    extentE7.minLatE7 / 1e7,
    extentE7.maxLonE7 / 1e7,
    extentE7.maxLatE7 / 1e7,
  ];
}

/** Whether a photo of the ground is drawn: one of the packs has one and its group is not hidden. */
export const isPhotoShown = (
  packs: readonly GroundOnMap[],
  hidden: ReadonlySet<MapGroupId>,
): boolean => !hidden.has('imagery') && archivesOf(packs).has('imagery');

/** All ground: beside several packs, so that no source changes its bounds when one more is opened. */
const EVERYWHERE = [-180, -85, 180, 85] as const;
/** The cover is one for all zooms, so its edge is as exact as the deepest tiles are. */
const COVER_ZOOM = 18;

/** The source of a layer of `packs`. */
function sourceOf(layer: Archive, packs: readonly GroundOnMap[]): SourceSpecification {
  const [only] = packs;
  const tiles = {
    tiles: [tileUrlOf(layer.key)],
    minzoom: layer.minZoom,
    maxzoom: layer.maxZoom,
    bounds:
      packs.length === 1 && only !== undefined
        ? boundsOf(only.manifest)
        : ([...EVERYWHERE] as [number, number, number, number]),
  };
  switch (layer.key) {
    case 'elevation':
    case 'raised':
    case 'relief':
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
  const layers = inOrder(
    [],
    over.flatMap((overlay) => overlay.layersIn(look.palette)),
    false,
  );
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
  const { overview = null } = options;
  const packs = [pack, ...(options.beside ?? []), ...(overview === null ? [] : [overview])];
  const archives = archivesOf(packs);
  const sources: Record<string, SourceSpecification> = {
    frame:
      packs.length === 1
        ? frameSource(manifest)
        : coverSource(packs.flatMap((each) => tilePackOf(each).frame(COVER_ZOOM))),
  };
  for (const [key, layer] of archives) {
    // The flat map shows neither the raised heights nor blocks; the raised one has a source of its own below.
    if (key !== 'raised' && key !== 'relief' && key !== 'objects')
      sources[key] = sourceOf(layer, packs);
  }
  const elevation = archives.get('elevation');
  const { relief = null, ground = null, hasObjects = true, sheets = [] } = options;
  const heights = raisedOf(archives, hasObjects);
  const isRaised = relief !== null && heights !== undefined;
  // Its own source, as MapLibre asks for: the hillshade picks other tiles than the ground. The ground with trees has
  // another name than the bare ground: under the same one MapLibre would keep the ground that it has.
  const terrain = ground?.id ?? (heights?.key === 'relief' ? 'terrain-surface' : 'terrain');
  if (isRaised) {
    const raised = sourceOf(heights, packs);
    sources[terrain] =
      ground === null || raised.type !== 'raster-dem'
        ? raised
        : { ...raised, tiles: [ground.tileUrl], maxzoom: ground.maxZoom };
  }
  // Estimated buildings stand as plain blocks; woods are part of the ground, and only tinted here.
  const blocks = archives.get('objects');
  const hasBlocks = isRaised && hasObjects && blocks !== undefined;
  if (hasBlocks) sources[BLOCK_SOURCE] = sourceOf(blocks, packs);
  const font = [...MAP_FONT];
  const overlays = [...(options.overlays ?? [])].sort(
    (a, b) => LAYER_GROUP_IDS.indexOf(a.group) - LAYER_GROUP_IDS.indexOf(b.group),
  );
  for (const { id, data } of overlays) sources[id] = { type: 'geojson', data };

  Object.assign(sources, sheetSources(sheets));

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
    ...roadLayers(palette, isPhotoShown(packs, options.hidden)),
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
  // The groups of overlays lie over those of the pack, but for its names (`inOrder`).
  const layersOf = (of: readonly StyleOverlay[]) =>
    of.flatMap((overlay) =>
      hide(overlay.layersIn(look.palette), (layer) => isRaised && isAsleep(overlay, layer)),
    );
  const isGrid = ({ group }: StyleOverlay) => group === 'mgrs-grid';
  const grid = layersOf(overlays.filter(isGrid));
  const drawn = layersOf(overlays.filter((overlay) => !isGrid(overlay)));
  return {
    version: 8,
    sources,
    layers: hide(
      inOrder([...layers, ...grid], drawn, isRaised).map(standing),
      isIn(options.hidden),
    ),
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
