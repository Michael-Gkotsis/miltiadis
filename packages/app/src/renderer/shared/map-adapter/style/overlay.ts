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
import { inColors, MAP_FONT, type InColors, type MapPalette } from './look.ts';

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

/** A picture that the layers of an overlay name, as the pattern of a fill or as an icon. */
export interface OverlayPicture {
  readonly width: number;
  readonly height: number;
  /** Red, green, blue and alpha of each pixel, row by row. */
  readonly data: Uint8Array;
  /** Its pixels to one CSS pixel. */
  readonly pixelRatio: number;
  /** The part from one pixel to another that grows where a text is fitted into the picture. */
  readonly stretch?: {
    readonly x: readonly [number, number];
    readonly y: readonly [number, number];
  };
}

/** An overlay on the map. */
export interface GeoJsonOverlay {
  setData(data: OverlayData): void;
  remove(): void;
}

/** Makes the picture of a name in the colours of the map; `null` for a name that it does not know. */
export type OverlayPictures = (name: string, palette: MapPalette) => OverlayPicture | null;

/** An overlay as the style takes it. */
export interface StyleOverlay {
  readonly id: string;
  readonly group: LayerGroupId;
  /** Members of `group` that draw the source `id`. */
  readonly layers: readonly LayerSpecification[];
  /** Makes the picture of a name that its layers use; `null` for a name of another overlay. */
  readonly pictures?: OverlayPictures | undefined;
  data: OverlayData;
}

/** The layer as a member of the style: of the source `id`, and a text in the one font of the map. */
function sourced(layer: OverlayLayerSpec, id: string): LayerSpecification {
  if (layer.type !== 'symbol') return { ...layer, source: id };
  return { ...layer, source: id, layout: { 'text-font': [...MAP_FONT], ...layer.layout } };
}

/**
 * The overlays of one map. `source` reads a source of the map as it is now, `palette` its colours, and
 * `restyle` sets the style anew when an overlay comes or goes. The layers are read with the style, so
 * a style that is made after a change of the colours has them.
 */
export function createOverlays(
  source: (id: string) => unknown,
  palette: () => MapPalette,
  restyle: () => void,
) {
  const all = new Set<StyleOverlay>();
  const draw = (overlay: StyleOverlay): void => {
    // SAFETY: the source of an overlay's id is the GeoJSON source that the style made for it, and
    // `OverlayData` is GeoJSON. A source that is loading takes the newest data; nothing awaits it.
    void (source(overlay.id) as GeoJSONSource | undefined)?.setData(
      overlay.data as Parameters<GeoJSONSource['setData']>[0],
    );
  };
  return {
    all: all as ReadonlySet<StyleOverlay>,
    /** Gives a new style the data that was set while it loaded. */
    restore(): void {
      all.forEach(draw);
    },
    /** The picture that an overlay has for `name`. */
    picture(name: string): OverlayPicture | null {
      for (const { pictures } of all) {
        const found = pictures?.(name, palette());
        if (found != null) return found;
      }
      return null;
    },
    createGeoJsonOverlay: (
      id: string,
      group: LayerGroupId,
      layers: InColors<readonly OverlayLayerSpec[]>,
      pictures?: StyleOverlay['pictures'],
    ): GeoJsonOverlay => {
      const overlay: StyleOverlay = {
        id,
        group,
        get layers() {
          const made = inColors(layers, palette());
          return inGroup(
            group,
            made.map((layer) => sourced(layer, id)),
          );
        },
        pictures,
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
