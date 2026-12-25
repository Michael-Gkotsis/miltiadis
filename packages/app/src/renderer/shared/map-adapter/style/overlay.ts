/**
 * GeoJSON overlays: what the application draws over the pack, in layers of one group (M1 plan 7.2).
 *
 * @remarks
 * Owns: the layers that an overlay takes, and its data, which is held so that every new style of the
 * map has it: `setStyle` drops what was only added to the map.
 * Does not own: the style (`build-style.ts`, which places the overlays by their groups) or what an
 * overlay shows (its creator).
 * Runs in: Electron renderer.
 */
import type { LayerGroupId } from '@miltiadis/domain';
import type {
  CircleLayerSpecification,
  FillLayerSpecification,
  GeoJSONSource,
  LayerSpecification,
  LineLayerSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import { inGroup } from './group.ts';
import { MAP_FONT } from './look.ts';

/** `Layer` without what the overlay itself gives it. */
type Unsourced<Layer> = Layer extends unknown ? Omit<Layer, 'source' | 'metadata'> : never;

/** A layer of an overlay; its id is unique on the map. A text is drawn in the font of the map. */
export type OverlayLayerSpec = Unsourced<
  | CircleLayerSpecification
  | FillLayerSpecification
  | LineLayerSpecification
  | SymbolLayerSpecification
>;

/** A place in degrees: longitude, latitude. */
type Position = readonly [number, number];

/**
 * A feature of an overlay: the GeoJSON (RFC 7946) that the application draws. Declared here, since
 * the types of GeoJSON are not a dependency of this package.
 */
export interface OverlayFeature {
  readonly type: 'Feature';
  readonly properties: Readonly<Record<string, string | number | boolean>>;
  readonly geometry:
    | { readonly type: 'Point'; readonly coordinates: Position }
    | { readonly type: 'LineString'; readonly coordinates: readonly Position[] }
    | { readonly type: 'Polygon'; readonly coordinates: readonly (readonly Position[])[] };
}

export interface OverlayData {
  readonly type: 'FeatureCollection';
  readonly features: readonly OverlayFeature[];
}

/** An overlay on the map. */
export interface GeoJsonOverlay {
  setData(data: OverlayData): void;
  remove(): void;
}

/** An overlay as the style takes it. */
export interface StyleOverlay {
  readonly id: string;
  readonly group: LayerGroupId;
  /** Members of `group` that draw the source `id`. */
  readonly layers: readonly LayerSpecification[];
  data: OverlayData;
}

/** The layer as a member of the style: of the source `id`, and a text in the one font of the map. */
function sourced(layer: OverlayLayerSpec, id: string): LayerSpecification {
  if (layer.type !== 'symbol') return { ...layer, source: id };
  return { ...layer, source: id, layout: { 'text-font': [...MAP_FONT], ...layer.layout } };
}

/** Gives the source of an overlay new data; nothing when the map has no such source yet. */
export function setOverlayData(source: unknown, data: OverlayData): void {
  // SAFETY: the source of an overlay's id is the GeoJSON source that the style made for it, and
  // `OverlayData` is GeoJSON. A source that is loading takes the newest data; nothing awaits it.
  void (source as GeoJSONSource | undefined)?.setData(
    data as Parameters<GeoJSONSource['setData']>[0],
  );
}

/**
 * The overlays of one map. `source` reads a source of the map as it is now, and `restyle` sets the
 * style anew when an overlay comes or goes.
 */
export function createOverlays(source: (id: string) => unknown, restyle: () => void) {
  const all = new Set<StyleOverlay>();
  const draw = (overlay: StyleOverlay): void => {
    setOverlayData(source(overlay.id), overlay.data);
  };
  return {
    all: all as ReadonlySet<StyleOverlay>,
    /** Gives a new style the data that was set while it loaded. */
    restore(): void {
      all.forEach(draw);
    },
    createGeoJsonOverlay: (
      id: string,
      group: LayerGroupId,
      layers: readonly OverlayLayerSpec[],
    ): GeoJsonOverlay => {
      const overlay: StyleOverlay = {
        id,
        group,
        layers: inGroup(
          group,
          layers.map((layer) => sourced(layer, id)),
        ),
        data: { type: 'FeatureCollection', features: [] },
      };
      all.add(overlay);
      restyle();
      return {
        setData(data) {
          overlay.data = data;
          draw(overlay);
        },
        remove() {
          if (all.delete(overlay)) restyle();
        },
      };
    },
  };
}
