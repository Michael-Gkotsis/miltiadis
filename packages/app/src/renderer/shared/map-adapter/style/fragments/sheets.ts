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
import { inGroup } from '../group.ts';

/** A map sheet as the map draws it. */
export interface MapSheetLayer {
  /**
   * Its name among the sources: lower-case letters, digits and dashes. Other tiles need another name, since
   * those of a name that is known are not read again.
   */
  readonly key: string;
  /** Its archive in the mount of the pack. */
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

const ASIDE = 'miltiadis:aside';

/** What is drawn of a layer of names beside a sheet that hides the map, and where no sheet is. */
export interface AsideFilters {
  readonly beside: FilterSpecification;
  readonly own: FilterSpecification | null;
}

/** The two filters of a layer that stands aside for a sheet; undefined for any other. */
export function asideOf(layer: { readonly metadata?: unknown }): AsideFilters | undefined {
  // SAFETY: `asideFrom` is the only writer of the key.
  return (layer.metadata as Record<string, AsideFilters> | undefined)?.[ASIDE];
}

/** The name of the layer that draws the sheet `key`. */
export const sheetLayerId = (key: string): string => `sheet-${key}`;
export const isSheetLayer = (id: string): boolean => id.startsWith('sheet-');

/** The sources of `sheets`, whose tiles `tileUrl` names. */
export const sheetSources = (
  sheets: readonly MapSheetLayer[],
  tileUrl: (key: string) => string,
): Record<string, SourceSpecification> =>
  Object.fromEntries(
    sheets.map(({ key, minZoom, maxZoom, bounds }) => [
      sheetLayerId(key),
      {
        type: 'raster',
        tileSize: 256,
        tiles: [tileUrl(key)],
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
    const metadata = { ...(layer.metadata ?? {}), [ASIDE]: { beside: filter, own: own ?? null } };
    return { ...layer, filter, metadata };
  });
}
