/**
 * Style fragments of the map sheets that a planner laid over the pack (M15-T08).
 *
 * @remarks
 * Owns: the sources and layers of sheets, the ground under one that hides the map, and which names of the
 * map stand aside for it.
 * Does not own: where the sheets stand among the layers of the pack (`../build-style.ts`) or which ones are
 * shown (`features/map-sheets`).
 * Runs in: Electron renderer.
 */
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl';
import { sheetTileUrlOf } from '../../pmtiles/protocol.ts';
import { inGroup } from '../group.ts';

/** A map sheet as the map draws it. */
export interface MapSheetLayer {
  /**
   * Its name among the sources: lower-case letters, digits and dashes. Other tiles need another name, since
   * those of a name that is known are not read again.
   */
  readonly key: string;
  /** The mount of the pack that it lies beside. */
  readonly mountId: string;
  /** Its archive in that mount. */
  readonly path: string;
  readonly minZoom: number;
  readonly maxZoom: number;
  /** West, south, east and north, in degrees. */
  readonly bounds: readonly [number, number, number, number];
  /** Its corners in turn, longitude and latitude. */
  readonly outline: readonly (readonly [number, number])[];
  /** From 0 to 1. */
  readonly strength: number;
  /** Whether nothing of the map is seen where it lies. */
  readonly hidesMap: boolean;
}

/** Whether `part` is what `asideFrom` adds to a filter; no filter of the pack asks what lies within an area. */
const isAside = (part: unknown): boolean =>
  Array.isArray(part) && part[0] === '!' && Array.isArray(part[1]) && part[1][0] === 'within';

/**
 * The filter that a layer had before `asideFrom`, null for none; undefined when it stands aside for no sheet.
 * It is read from the filter: MapLibre keeps the old metadata of a layer whose filter changes.
 */
export function filterBefore(filter: unknown): FilterSpecification | null | undefined {
  if (isAside(filter)) return null;
  if (!Array.isArray(filter) || filter[0] !== 'all' || !isAside(filter[2])) return undefined;
  // SAFETY: `asideFrom` put the layer's own filter there.
  return filter[1] as FilterSpecification;
}

/** The name of the layer that draws the sheet `key`. */
export const sheetLayerId = (key: string): string => `sheet-${key}`;
export const isSheetLayer = (id: string): boolean => id.startsWith('sheet-');

/** The sources of `sheets`. */
export const sheetSources = (
  sheets: readonly MapSheetLayer[],
): Record<string, SourceSpecification> =>
  Object.fromEntries(
    sheets.map(({ key, minZoom, maxZoom, bounds }) => [
      sheetLayerId(key),
      {
        type: 'raster',
        tileSize: 256,
        tiles: [sheetTileUrlOf(key)],
        minzoom: minZoom,
        maxzoom: maxZoom,
        bounds: [...bounds],
      },
    ]),
  );

/** The layers of `sheets`, the lowest first; `light` from 0 to 1 is how bright white is. */
export const sheetLayers = (
  sheets: readonly MapSheetLayer[],
  light: number,
): LayerSpecification[] =>
  inGroup(
    'sheets',
    sheets.flatMap(({ key, strength, hidesMap }) => {
      const id = sheetLayerId(key);
      const sheet: LayerSpecification = {
        id,
        type: 'raster',
        source: id,
        paint: { 'raster-opacity': strength, 'raster-brightness-max': light },
      };
      if (!hidesMap) return [sheet];
      // The sheet once more, all of it white: so the map is hidden just where the sheet is, whatever its shape.
      const ground: LayerSpecification = {
        id: `${id}-ground`,
        type: 'raster',
        source: id,
        paint: { 'raster-brightness-min': light, 'raster-brightness-max': light },
      };
      return [ground, sheet];
    }),
  );

/**
 * `layers` without the names and heights that stand on a sheet that hides the map. They stand upright on
 * raised ground, so no picture on the ground can cover them.
 */
export function asideFrom(
  sheets: readonly MapSheetLayer[],
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const hiding = sheets.filter(({ hidesMap }) => hidesMap);
  if (hiding.length === 0) return [...layers];
  const isOutside: ExpressionSpecification = [
    '!',
    [
      'within',
      {
        type: 'MultiPolygon',
        coordinates: hiding.map(({ outline }) => [
          [...outline, ...outline.slice(0, 1)].map(([lon, lat]) => [lon, lat]),
        ]),
      },
    ],
  ];
  return layers.map((layer) => {
    if (layer.type !== 'symbol') return layer;
    // SAFETY: the filters of the pack's names are expressions, which can stand in another one.
    const own = layer.filter as ExpressionSpecification | undefined;
    const filter: FilterSpecification =
      own === undefined ? isOutside : (['all', own, isOutside] as FilterSpecification);
    return { ...layer, filter };
  });
}
