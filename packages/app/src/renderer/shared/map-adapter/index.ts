/**
 * The only door to MapLibre and to `pmtiles`: the map adapter (M0 plan 7.8; M1 plan 3.5, 7.2;
 * STD-FSD-07, STD-PAT-06).
 *
 * @remarks
 * Owns: every import of `maplibre-gl`, its stylesheet and its worker file, and of `pmtiles`; the one
 * canvas and its input handlers (drag pans, wheel and pinch zoom, arrow keys pan, `+` and `-` zoom;
 * right drag, two-finger twist and `Shift` with a left or right arrow rotate; `Ctrl` drag while no tool
 * draws, two
 * fingers dragged up or down and `Shift` with an up or down arrow tilt, to 60 degrees, to 80 in 3D); the style of
 * the mounted terrain pack, the overlays on it, the point paths over it (`points/`), which layer
 * groups are shown and telling when the files of the pack stop answering.
 * Does not own: how many maps exist or when one is made (`app/map-host`), which pack is mounted
 * (main, `entities/terrain-pack`) or the stored choice of groups (`features/toggle-layers`). Callers
 * load this module with a dynamic import, so MapLibre is a chunk of its own (M0 plan 5.1).
 * Runs in: Electron renderer. MapLibre draws with one worker of its own, loaded from this origin.
 *
 * SECURITY: the style holds no URL of a server (`style/build-style.ts`): every tile is a range of an
 * archive of the mounted pack, read from this application's own origin. The worker is a file of the
 * application, which `worker-src 'self'` allows.
 */
import {
  addProtocol,
  MercatorCoordinate,
  Map as MapLibreMap,
  removeProtocol,
  setWorkerCount,
  setWorkerUrl,
  type GetResourceResponse,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import bundledWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import {
  LAYER_GROUP_IDS,
  packFrameOf,
  type LayerGroupId,
  type PackManifest,
} from '@miltiadis/domain';
import { createTileJoiner } from '../worker-client/index.ts';
import { fitSources } from './fit-sources.ts';
import { holdGround } from './hold-ground.ts';
import styles from './map-adapter.module.css';
import { createCamera, type MapCamera } from './camera.ts';
import { createAnalysisLayer } from './analysis/analysis-layer.ts';
import type { AnalysisLayer } from './analysis/analysis-raster.ts';
import { createFrameProbe } from './frame-probe.ts';
import { createLiveOverlay, type LiveOverlay } from './live.ts';
import { createInstanceWriter, type InstanceWriter } from './points/instance-buffer.ts';
import { createMercatorGrid, type GridRect } from './points/mercator-grid.ts';
import type { PointPath, PointPathOptions } from './points/point-path.ts';
import { createPointPaths, type PointPathKind } from './points/point-paths.ts';
import { createPictureMap, type PictureMap, type PictureOptions } from './picture-map.ts';
import { createPointer, type MapPointer } from './pointer.ts';
import { archivesOf, tilePackOf, type GroundOnMap } from './frame-ground.ts';
import {
  createPackProtocol,
  packTileUrlOf,
  tileAt,
  tileUrlOf,
  type SheetFile,
} from './pmtiles/protocol.ts';
import type { WorldBox } from './pmtiles/read-ahead.ts';
import { createTileMemory, MOST_KEPT_TILES, type TileMemory } from './tile-memory.ts';
import {
  boundsOf,
  buildStyle,
  DIVIDER_LAYER,
  isPhotoShown,
  type BaseOverview,
  type BasePack,
  type MapLook,
} from './style/build-style.ts';
import { blockAt, raiseBlocks, type Block } from './style/fragments/blocks.ts';
import { roadLayers } from './style/fragments/culture.ts';
import { IMAGERY_LAYER } from './style/fragments/ground.ts';
import { isSheetLayer, sheetLayerId, type MapSheetLayer } from './style/fragments/sheets.ts';
import { forPaper } from './style/for-paper.ts';
import { createGroupShares, type GroupShares } from './style/group-shares.ts';
import { groupOf, type MapGroupId } from './style/group.ts';
import { grown } from './style/grown.ts';
import type { InColors, MapPalette } from './style/look.ts';
import {
  createOverlays,
  givePictures,
  isAsleep,
  isUpright,
  type GeoJsonOverlay,
  type OverlayLayerSpec,
  type OverlayPictures,
  type StyleOverlay,
} from './style/overlay.ts';
import { createAirLayer, type AirLayer } from './relief/air-layer.ts';
import { createRelief, type Relief } from './relief/relief.ts';
import { createRoofLayer, type RoofLayer } from './relief/roof-layer.ts';
import { createSharpGround } from './relief/sharp-ground.ts';
import { keepSpareGround } from './relief/spare-ground.ts';
import { viewOf, type ViewState } from './view.ts';

export type { CameraPose, MapCamera } from './camera.ts';
export type {
  AnalysisLayer,
  AnalysisRaster,
  AnalysisStyle,
  ClassLook,
  ClassPattern,
  RasterKind,
  RasterShown,
  ShareOf,
} from './analysis/analysis-raster.ts';
export type { LiveOverlay } from './live.ts';
export { GraphicsLimitError, ratioFor } from './picture-map.ts';
export type { PictureMap, PictureOptions, PictureShapes, PictureSize } from './picture-map.ts';
export type { MapGesture, MapPointer, PointerMode } from './pointer.ts';
export type { InstanceWriter, PointInstance } from './points/instance-buffer.ts';
export type { GridRect, WorldPoint } from './points/mercator-grid.ts';
export type {
  PointPath,
  PointPathCounters,
  PointPathOptions,
  PointTick,
} from './points/point-path.ts';
export type { PointPathKind } from './points/point-paths.ts';
export type { BaseOverview, BasePack, MapLook } from './style/build-style.ts';
export type { MapSheetLayer } from './style/fragments/sheets.ts';
export type { InColors, MapColor, MapPalette, MapTextPx } from './style/look.ts';
export type {
  GeoJsonOverlay,
  OverlayData,
  OverlayFeature,
  OverlayLayerSpec,
  OverlayPicture,
  OverlayPictures,
} from './style/overlay.ts';
export { flatCamera } from './flat-camera.ts';
export { haveBlocks, TooManyPacksError } from './frame-ground.ts';
export { groundSeen, metresPerPixelAt, viewFrom } from './view.ts';
export type { AirColor, AirLayer, AirLine, AirPoint } from './relief/air-layer.ts';
export type { GroundHeights } from './relief/ground-tiles.ts';
export type { Relief } from './relief/relief.ts';
export type { GroupShares } from './style/group-shares.ts';
export type { SeenGround, ViewState } from './view.ts';

/** The vector tiles of the pack on the map, at their largest zoom, where nothing is simplified. */
export interface BasemapTiles {
  readonly zoom: number;
  readonly hasRoads: boolean;
  /**
   * The bytes of one tile of that zoom, or of a smaller one; none for a tile without anything in it. A
   * read that fails rejects.
   */
  readonly read: (x: number, y: number, zoom?: number) => Promise<ArrayBuffer>;
}

/** What the application does with the map. */
export interface MapAdapter {
  /** Moves the one canvas into `container`; never creates a second map. */
  mount(container: HTMLElement): () => void;
  /** Calls `listener` once, at the first complete frame, at once if it is past; returns the stop. */
  onFirstFrame(listener: () => void): () => void;
  /**
   * Calls `listener` with the time between two frames of one movement, a gap over 100 ms left out
   * as a pause unless the motion is held (`holdMotion`); feeds the frame ring.
   */
  onFrame(listener: (intervalMs: number) => void): () => void;
  /** The frames the map has drawn since it was made: at rest the count stands. */
  frameCount(): number;
  /** Calls `listener` each time a movement of the view ends, by input or by call; returns the stop. */
  onMoveEnd(listener: (view: ViewState) => void): () => void;
  /**
   * Calls `listener` with the first read of a pack on the map that fails, once for each opening, when
   * its files stop answering; an aborted read and a pack that was replaced say nothing. Returns the
   * stop.
   */
  onPackReadFailure(listener: (error: unknown, mountId: string) => void): () => void;
  /** The estimated building or trees drawn in 3D at a place in the window, in CSS pixels; null for none. */
  blockAt(clientX: number, clientY: number): Block | null;
  /** The view, moved by call. */
  readonly camera: MapCamera;
  /** Gestures on the map and the place of the pointer. */
  readonly pointer: MapPointer;
  /** A canvas over the map for what changes while a drag is live. */
  readonly live: LiveOverlay;
  /** A second one, for the window that places a map sheet: the tools clear `live` as they need. */
  readonly preview: LiveOverlay;
  /** What the terrain service worked out, on the ground. */
  readonly analysis: AnalysisLayer;
  /** Lines that stand in the air; drawn in 3D only. */
  readonly air: AirLayer;
  /** Whether the ground is raised to its heights, and from which. */
  readonly relief: Relief;
  /** The boxes of the packs on the map in degrees: west, south, east, north. */
  frameBoxes(): readonly (readonly [number, number, number, number])[];
  /** Gives the canvas the keyboard. */
  focus(): void;
  /** Where the map stands in the window, in CSS pixels. */
  getBox(): DOMRect;
  /** The accessible name of the canvas and what it says of its keys, in the language of the interface. */
  setLabel(label: string, description?: string): void;
  /** Moves the view by pixels, eased over the library's time, or over `durationMs`: 0 jumps. */
  panBy(dxPx: number, dyPx: number, durationMs?: number): void;
  /** The centre in degrees times ten million, longitude within -180 to 180. */
  getCenterE7(): { lonE7: number; latE7: number };
  /** The zoom level times one thousand. */
  getZoomMilli(): number;
  /**
   * Shows the terrain of `pack`, or only the ground for `null`, and resolves once that is drawn.
   *
   * @remarks
   * Every new manifest object is an opening: its archives are read with empty caches, and a mount
   * other than the one on the map is brought into view. Call it before the earlier mount is closed.
   *
   * `beside` are packs drawn beside it, in the order in which they count where they share ground; `pack` counts
   * before all. When they change, or when one of them becomes `pack`, the view stays, and so does what is on
   * the screen until the new tiles are there. `overview` lies under them all.
   */
  setBasePack(
    pack: BasePack | null,
    beside?: readonly BasePack[],
    overview?: BaseOverview | null,
  ): Promise<void>;
  /**
   * Lays `sheets` over the packs, the lowest first, in place of those of before. Each is shown while the mount
   * that it lies in is on the map.
   */
  setSheets(sheets: readonly MapSheetLayer[]): void;
  /** Calls `listener` once other packs, or none, are on the map; returns the stop. */
  onBasePack(listener: () => void): () => void;
  /**
   * The vector tiles of the packs on the map, or `null` if the shown one has none; new at each opening of
   * that one.
   */
  basemapTiles(): BasemapTiles | null;
  /** Shows or hides one layer group, of the pack on the map and of every later one. */
  setGroupVisible(group: LayerGroupId, visible: boolean): void;
  /** How much of some groups is there, whatever is chosen for them; an empty map gives them all back. */
  setGroupShares(shares: GroupShares): void;
  /** The colours that the map is drawn in now. */
  palette(): MapPalette;
  /**
   * Draws the map and its overlays in another look; the view, the data and the choices stay. A point path
   * keeps the colours it was added with.
   */
  setLook(look: MapLook): void;
  /** Calls `listener` after each change of the look; returns the stop. */
  onLook(listener: () => void): () => void;
  /** How much of the imagery covers the ground below it, from 0 to 1. */
  setImageryStrength(share: number): void;
  isGroupVisible(group: LayerGroupId): boolean;
  /**
   * Draws the data of a new overlay over the pack, by `layers` in the group `group`; `id` is unique
   * on the map. The data and the group's visibility last through every later style. `pictures` makes
   * the pictures that the layers name, each when it is first drawn and again in other colours.
   */
  createGeoJsonOverlay(
    id: string,
    group: LayerGroupId,
    layers: InColors<readonly OverlayLayerSpec[]>,
    pictures?: OverlayPictures,
  ): GeoJsonOverlay;
  /**
   * Makes a second map, hidden and of a fixed size, with what is on this one now: the pack, the groups
   * shown, the overlays with their data and the rasters. Destroy it as soon as the last picture is taken.
   */
  createPictureMap(options: PictureOptions): PictureMap;
  /** Draws moving points over everything, by one of the two paths; both take the same ticks. */
  addPointPath(kind: PointPathKind, options: PointPathOptions): PointPath;
  /** Writes ticks for a point path from places within `rect` of the grid of a pack's frame. */
  instanceWriter(frame: PackManifest['frame'], rect: GridRect): InstanceWriter;
  /**
   * A scripted movement starts: until the returned function is called, `onFrame` hears of every
   * interval between two frames, since no gap of it is a pause.
   */
  holdMotion(): () => void;
  /** Asks for a frame though nothing of the map changed. */
  repaint(): void;
  destroy(): void;
}

/** The groups that are drawn over an analysis. */
const OVER_ANALYSIS: ReadonlySet<MapGroupId | undefined> = new Set(
  LAYER_GROUP_IDS.slice(LAYER_GROUP_IDS.indexOf('contours')),
);

/** The most that the map tilts, in degrees. Low over raised ground, ridges stand against the sky. */
const FLAT_MAX_PITCH = 60;
const RAISED_MAX_PITCH = 80;

/** The start view. An empty map has no place of its own; at this zoom it pans freely both ways. */
const START_ZOOM = 10;

/** The URL of MapLibre's worker as the build wrote it. */
export function mapWorkerUrl(): URL {
  return new URL(bundledWorkerUrl, location.href);
}

/** What a style is made for; left out, it is what the window shows. */
interface StyleChoice {
  readonly inLook?: MapLook;
  /** How many times the ground is raised; null for flat. */
  readonly times?: number | null;
  readonly over?: ReadonlySet<StyleOverlay>;
}

/** Creates the map in an element of its own, which `mount` then places. */
export function createMapAdapter({
  workerUrl,
  look: firstLook,
  pictureLook = firstLook,
}: {
  workerUrl: URL;
  look: MapLook;
  /** Of prints and pictures, whatever the look of the window (ADR-0084); that of `look` when left out. */
  pictureLook?: MapLook;
}): MapAdapter {
  setWorkerUrl(workerUrl.href);
  setWorkerCount(1); // M0 plan 2.4
  const readFailureListeners = new Set<(error: unknown, mountId: string) => void>();
  const joiner = createTileJoiner();
  const protocol = createPackProtocol((error, mountId) => {
    for (const listener of readFailureListeners) listener(error, mountId);
  }, joiner);
  // SAFETY: MapLibre's type has no `null`, which it takes for a picture that does not exist.
  addProtocol(
    'pmtiles',
    (request, abort) => protocol.load(request, abort) as Promise<GetResourceResponse<ArrayBuffer>>,
  );
  let look = firstLook;
  const palette = (): MapPalette => look.palette;
  const lookListeners = new Set<() => void>();
  const hidden = new Set<MapGroupId>();
  let imageryOpacity = 1;
  let shown: BasePack | null = null;
  let beside: readonly BasePack[] = [];
  let overview: BaseOverview | null = null;
  const packsOnMap = (): readonly BasePack[] => (shown === null ? [] : [shown, ...beside]);
  const groundOnMap = (): readonly GroundOnMap[] =>
    overview === null ? packsOnMap() : [...packsOnMap(), overview];
  let laid: readonly MapSheetLayer[] = [];
  /** The sheets of the packs that are shown. */
  const sheetsShown = (): readonly MapSheetLayer[] => {
    const mounts = new Set(packsOnMap().map(({ mountId }) => mountId));
    return laid.filter(({ mountId }) => mounts.has(mountId));
  };
  const sheetFiles = (): readonly SheetFile[] =>
    packsOnMap().flatMap(({ mountId, manifest: opening }) =>
      laid
        .filter((sheet) => sheet.mountId === mountId)
        .map(({ key, path }) => ({ key, mountId, path, opening })),
    );
  const style = (
    pack = shown,
    { inLook = look, times = relief.get(), over = overlays.all }: StyleChoice = {},
  ) =>
    buildStyle(pack, {
      look: inLook,
      hidden,
      imageryOpacity,
      sheets: sheetsShown(),
      overlays: over,
      beside,
      overview,
      ...relief.style(),
      relief: times,
    });
  let tiles: BasemapTiles | null = null;
  const packListeners = new Set<() => void>();
  const tilesOf = ({ manifest }: BasePack): BasemapTiles | null => {
    const layer = manifest.layers.find(({ key }) => key === 'basemap');
    if (layer === undefined) return null;
    const { maxZoom, vectorLayers } = layer;
    return {
      zoom: maxZoom,
      hasRoads: vectorLayers.includes('road'),
      async read(x, y, zoom = maxZoom) {
        const url = tileAt(packTileUrlOf('basemap'), zoom, x, y);
        const { data } = await protocol.load({ url }, new AbortController());
        return data instanceof ArrayBuffer ? data : new ArrayBuffer(0);
      },
    };
  };
  /** The ground that a pack covers, as a box of the world. */
  const worldBoxOf = ({ manifest }: GroundOnMap): WorldBox => {
    const [west, south, east, north] = boundsOf(manifest);
    const corner = MercatorCoordinate.fromLngLat([west, north]);
    const opposite = MercatorCoordinate.fromLngLat([east, south]);
    return { west: corner.x, north: corner.y, east: opposite.x, south: opposite.y };
  };
  /** The layers of the packs on the map and the ground that they cover, for reading ahead. */
  const sourcesOnMap = (): Parameters<TileMemory['show']> => {
    const boxes = groundOnMap().map(worldBoxOf);
    const sources = [...archivesOf(groundOnMap()).values()].map((layer) => ({
      layer,
      tileUrl: (z: number, x: number, y: number) => tileAt(tileUrlOf(layer.key), z, x, y),
    }));
    // Of no pack there is no source, so its endless box is never read.
    return [
      sources,
      {
        west: Math.min(...boxes.map(({ west }) => west)),
        north: Math.min(...boxes.map(({ north }) => north)),
        east: Math.max(...boxes.map(({ east }) => east)),
        south: Math.max(...boxes.map(({ south }) => south)),
      },
    ];
  };
  /** The ground that another pack gives than `before`. */
  const changedGround = (before: readonly GroundOnMap[]): readonly WorldBox[] => {
    const after = groundOnMap();
    const idsOf = (on: readonly GroundOnMap[]): readonly string[] =>
      on.map(({ mountId }) => mountId);
    const isIn = (on: readonly GroundOnMap[], { mountId }: GroundOnMap): boolean =>
      idsOf(on).includes(mountId);
    const changed = [
      ...before.filter((pack) => !isIn(after, pack)),
      ...after.filter((pack) => !isIn(before, pack)),
    ];
    // In another order, ground that two of them share changes hands.
    const isReordered = changed.length === 0 && idsOf(before).join() !== idsOf(after).join();
    return (isReordered ? after : changed).map(worldBoxOf);
  };
  const isInView = ({ manifest }: BasePack): boolean => {
    const [west, south, east, north] = boundsOf(manifest);
    return map.getBounds().intersects([west, south, east, north]);
  };
  let isStyleLoaded = false;
  // A style that is still loading cannot be compared with, so it is replaced.
  const restyle = (diff = isStyleLoaded): void => {
    overlays.settle();
    map.setMaxPitch(relief.get() === null ? FLAT_MAX_PITCH : RAISED_MAX_PITCH);
    map.setStyle(style(), { diff });
    if (diff) sharpGround.apply(relief.get() !== null);
    points.restore();
    analysis.restore();
    roofs.restore();
    air.restore();
  };
  const relief = createRelief(
    protocol,
    () => archivesOf(groundOnMap()),
    () => {
      restyle();
    },
    (times) => {
      const terrain = isStyleLoaded ? map.getTerrain() : null;
      if (terrain === null) {
        restyle();
        return;
      }
      // Nothing else of the style depends on how high the ground is raised.
      map.setTerrain({ ...terrain, exaggeration: times });
      raiseBlocks(map, times);
      air.restore();
    },
  );
  const overlays = createOverlays(
    (id) => map.getSource(id),
    palette,
    restyle,
    ({ group, layersIn }) => {
      for (const { id } of layersIn(look.palette))
        if (map.getLayer(id) !== undefined) show(id, !hidden.has(group));
    },
  );
  const host = document.createElement('div');
  host.className = styles['host'] ?? '';
  const map = new MapLibreMap({
    container: host,
    style: style(),
    center: [0, 0],
    zoom: START_ZOOM,
    attributionControl: false, // no control on the canvas
    maxPitch: FLAT_MAX_PITCH,
    maxTileCacheSize: MOST_KEPT_TILES,
    trackResize: false, // `holdGround` follows the size
    fadeDuration: 0, // no frames for names that fade in (M1 plan 5.2)
  });
  const memory = createTileMemory({ map, ahead: protocol.ahead, forget: protocol.forget });
  const startAnew = holdGround(map);
  map.on('movestart', ({ originalEvent }) => {
    if (originalEvent !== undefined) map.setCenterClampedToGround(true);
  });
  const pointer = createPointer(map);
  const sharpGround = createSharpGround(map, () => [
    'imagery',
    ...sheetsShown().map(({ key }) => sheetLayerId(key)),
  ]);
  const frameBox = () => (shown === null ? null : boundsOf(shown.manifest));
  const camera = createCamera(map, frameBox, relief);
  const live = createLiveOverlay(map, camera);
  const preview = createLiveOverlay(map, camera);
  const points = createPointPaths(map, palette, () => isStyleLoaded);

  // Under the contours, roads and names, which stay readable, and over a photo, which has the buildings
  // under it. Over a map sheet, which would hide it.
  const overAnalysis = (on: MapLibreMap) => (): string | undefined => {
    const order = on.getLayersOrder();
    const sheet = order.findLastIndex(isSheetLayer);
    if (sheet !== -1) return order[sheet + 1];
    const overPhoto = order.slice(order.indexOf(IMAGERY_LAYER) + 1);
    return overPhoto.find((id) => OVER_ANALYSIS.has(groupOf(on.getLayer(id) ?? {})));
  };
  const analysis = createAnalysisLayer(map, overAnalysis(map), () => isStyleLoaded, palette);

  /** Under every name and the places of the tools, over all that lies on the ground. */
  const underNames = (on: MapLibreMap) => () => {
    const order = on.getLayersOrder();
    return order.slice(order.indexOf(DIVIDER_LAYER) + 1).find((id) => {
      const layer = on.getLayer(id);
      return layer !== undefined && isUpright(layer);
    });
  };
  /** How strong `on` draws the photo now, 0 to 1: a video may fade it for itself. */
  const photoStrengthOn = (on: MapLibreMap): number => {
    if (on.getLayer(IMAGERY_LAYER) === undefined) return 0;
    if (on.getLayoutProperty(IMAGERY_LAYER, 'visibility') === 'none') return 0;
    const strength: unknown = on.getPaintProperty(IMAGERY_LAYER, 'raster-opacity');
    return typeof strength === 'number' ? strength : 1;
  };
  /** The buildings of measured height on a map in `inLook`, under every name. */
  const roofsOn = (
    on: MapLibreMap,
    exaggeration: () => number | null,
    inLook: () => MapLook,
    isStyleReady: () => boolean,
  ): RoofLayer =>
    createRoofLayer(on, {
      protocol,
      exaggeration,
      isWanted: () => relief.hasBodies(),
      photo: () => archivesOf(groundOnMap()).get('imagery'),
      look: () => ({
        color: inLook().palette['map-block-building'],
        opacity: photoStrengthOn(on),
        light: inLook().imageryLight ?? 1,
      }),
      before: () => on.getLayersOrder().find((id) => on.getLayer(id)?.type === 'symbol'),
      isStyleLoaded: isStyleReady,
    });
  const roofs = roofsOn(
    map,
    () => relief.get(),
    () => look,
    () => isStyleLoaded,
  );
  const air = createAirLayer(
    map,
    palette,
    () => (hidden.has('analysis') ? null : relief.get()),
    underNames(map),
    () => isStyleLoaded,
  );

  let hasLoaded = false;
  const probe = createFrameProbe();
  const firstFrameListeners = new Set<() => void>();
  const frameListeners = new Set<(intervalMs: number) => void>();
  const moveEndListeners = new Set<(view: ViewState) => void>();
  map.on('moveend', (event) => {
    // A call of `jumpTo` within a longer movement ends nothing.
    if (moveEndListeners.size === 0 || 'isUnderWay' in event) return;
    const view = viewOf(map);
    for (const listener of moveEndListeners) listener(view);
  });
  /** Shows or hides a layer; one that sleeps on raised ground stays asleep. */
  const show = (id: string, visible: boolean): void => {
    const sleeps = [...overlays.all].some((overlay) =>
      overlay.layersIn(look.palette).some((layer) => layer.id === id && isAsleep(overlay, layer)),
    );
    const isShown = visible && !(sleeps && relief.get() !== null);
    map.setLayoutProperty(id, 'visibility', isShown ? 'visible' : 'none');
  };
  const fading = createGroupShares(map, show, (group) => !hidden.has(group));
  /** Draws the roads of the pack as they are with a photo under them, or without one. */
  const paintRoads = (): void => {
    if (shown === null) return;
    for (const { id, paint } of roadLayers(look.palette, isPhotoShown(packsOnMap(), hidden))) {
      if (map.getLayer(id) === undefined) continue;
      for (const [name, value] of Object.entries(paint ?? {})) {
        // SAFETY: names and values come together from the style's own layer.
        map.setPaintProperty(id, name as 'line-color', value as string);
      }
    }
  };
  // A group may be switched, or an overlay drawn, while a new style loads; the style then has the
  // earlier choice and data.
  map.on('style.load', () => {
    isStyleLoaded = true;
    overlays.restore();
    sharpGround.apply(relief.get() !== null);
    keepSpareGround(map);
    if (map.getLayer(IMAGERY_LAYER) !== undefined) {
      map.setPaintProperty(IMAGERY_LAYER, 'raster-opacity', imageryOpacity);
    }
    for (const id of map.getLayersOrder()) {
      const group = groupOf(map.getLayer(id) ?? {});
      if (group !== undefined) show(id, !hidden.has(group));
    }
    paintRoads();
    // Here alone: MapLibre tells of a style that it only compared as well, and twice would fade twice.
    fading.again();
    points.restore();
    analysis.restore();
    roofs.restore();
    air.restore();
  });
  // A new style has none of the pictures of the one before, and asks again.
  givePictures(map, overlays.picture);
  // A lost context takes the style and every object in it with it; MapLibre then loads the style anew.
  map.on('webglcontextlost', () => {
    isStyleLoaded = false;
    points.lost();
    analysis.lost();
    roofs.lost();
    air.lost();
  });
  void map.once('load', () => {
    hasLoaded = true;
    for (const listener of firstFrameListeners) listener();
    firstFrameListeners.clear();
  });
  map.on('render', () => {
    const intervalMs = probe.frame(performance.now());
    if (intervalMs === null) return;
    for (const listener of frameListeners) listener(intervalMs);
  });
  // The map draws only when something changes: the pause before the next frame is not a frame time.
  map.on('idle', () => {
    probe.rest();
  });

  return {
    camera,
    pointer,
    live,
    preview,
    analysis,
    air,
    relief,
    frameBoxes: () => packsOnMap().map(({ manifest }) => boundsOf(manifest)),
    blockAt(clientX, clientY) {
      const { left, top } = map.getContainer().getBoundingClientRect();
      return blockAt(map, [clientX - left, clientY - top]);
    },
    getBox: () => map.getContainer().getBoundingClientRect(),
    focus() {
      map.getCanvas().focus({ preventScroll: true });
    },
    mount(container) {
      const before = host.parentElement;
      const moveTo = (parent: HTMLElement): void => {
        if (host.parentElement === parent) return;
        parent.append(host);
        startAnew();
        map.resize();
      };
      moveTo(container);
      return () => {
        if (before !== null) moveTo(before);
      };
    },
    onFirstFrame(listener) {
      if (hasLoaded) listener();
      else firstFrameListeners.add(listener);
      return () => firstFrameListeners.delete(listener);
    },
    onFrame(listener) {
      frameListeners.add(listener);
      return () => frameListeners.delete(listener);
    },
    frameCount: () => probe.drawn(),
    onMoveEnd(listener) {
      moveEndListeners.add(listener);
      return () => moveEndListeners.delete(listener);
    },
    onPackReadFailure(listener) {
      readFailureListeners.add(listener);
      return () => readFailureListeners.delete(listener);
    },
    setLabel(label, description) {
      map.getCanvas().setAttribute('aria-label', label);
      if (description !== undefined) map.getCanvas().setAttribute('aria-description', description);
    },
    panBy(dxPx, dyPx, durationMs) {
      map.panBy([dxPx, dyPx], durationMs === undefined ? {} : { duration: durationMs });
    },
    getCenterE7() {
      const center = map.getCenter().wrap();
      return { lonE7: Math.round(center.lng * 1e7), latE7: Math.round(center.lat * 1e7) };
    },
    getZoomMilli() {
      return Math.round(map.getZoom() * 1000);
    },
    setBasePack(pack, others = [], under = null) {
      const before = groundOnMap();
      const isOpening = pack?.manifest !== shown?.manifest || pack?.mountId !== shown?.mountId;
      const isOther = pack !== null && pack.mountId !== shown?.mountId;
      // One that was drawn beside the earlier pack is on the map already.
      const isNew = isOpening && !(isOther && before.some((each) => each.mountId === pack.mountId));
      const isMoved = others.some((each, i) => each.manifest !== beside[i]?.manifest);
      const isOtherUnder = under?.manifest !== overview?.manifest;
      const isChange = isOpening || isMoved || isOtherUnder || others.length !== beside.length;
      shown = pack;
      beside = pack === null ? [] : others;
      overview = pack === null ? null : under;
      if (isChange) {
        protocol.show(groundOnMap().map(tilePackOf));
        roofs.forget();
        protocol.showSheets(sheetFiles());
        memory.show(...sourcesOnMap());
        if (isOpening) {
          relief.forgetHeights();
          tiles = pack === null ? null : tilesOf(pack);
        } else relief.renew();
        // A pack that is new here loads every source again; with other packs beside it the sources stay.
        if (isNew) isStyleLoaded = false;
        else if (isStyleLoaded) fitSources(map, style().sources, changedGround(before));
        for (const listener of packListeners) listener();
      }
      restyle(!isNew);
      if (isChange) relief.tell();
      if (isOther && (isNew || !isInView(pack)))
        map.fitBounds(boundsOf(pack.manifest), { animate: false });
      return new Promise((resolve) => {
        void map.once('idle', () => {
          resolve();
        });
        map.triggerRepaint(); // so that `idle` comes when the style did not change
      });
    },
    setSheets(sheets) {
      const before = sheetsShown();
      laid = sheets;
      const now = sheetsShown();
      if (shown === null || (before.length === 0 && now.length === 0)) return;
      const isOnlyFainter =
        isStyleLoaded &&
        !fading.now().has('sheets') &&
        before.length === now.length &&
        now.every(
          (sheet, i) =>
            JSON.stringify(sheet) === JSON.stringify({ ...before[i], strength: sheet.strength }),
        );
      if (!isOnlyFainter) {
        protocol.showSheets(sheetFiles());
        restyle();
        return;
      }
      for (const { key, strength } of now) {
        map.setPaintProperty(sheetLayerId(key), 'raster-opacity', strength);
      }
    },
    onBasePack(listener) {
      packListeners.add(listener);
      return () => packListeners.delete(listener);
    },
    basemapTiles: () => tiles,
    isGroupVisible: (group) => !hidden.has(group),
    setGroupVisible(group, visible) {
      const isChange = visible === hidden.has(group);
      if (visible) hidden.delete(group);
      else hidden.add(group);
      for (const id of map.getLayersOrder()) {
        if (groupOf(map.getLayer(id) ?? {}) === group) show(id, visible);
      }
      if (group === 'analysis') air.restore();
      if (group === 'imagery' && isChange) paintRoads();
    },
    setGroupShares: fading.set,
    palette,
    setLook(next) {
      if (next === look) return;
      look = next;
      // Whole, not by its differences: the pictures of the overlays are made again only for a new style.
      isStyleLoaded = false;
      restyle(false);
      for (const listener of lookListeners) listener();
    },
    onLook(listener) {
      lookListeners.add(listener);
      return () => lookListeners.delete(listener);
    },
    setImageryStrength(share) {
      imageryOpacity = share;
      if (map.getLayer(IMAGERY_LAYER) !== undefined) {
        map.setPaintProperty(IMAGERY_LAYER, 'raster-opacity', share);
      }
    },
    createGeoJsonOverlay: overlays.createGeoJsonOverlay,
    createPictureMap(options) {
      const { hasGround = true, isRaised, without = [], withoutGroups = [], grow = 1 } = options;
      const { paper, data = {} } = options;
      const now = relief.get();
      const times = (isRaised ?? now !== null) ? (now ?? 1) : null;
      // What is empty now may have something to draw at a later moment of a video.
      const over = new Set([...overlays.all].map((overlay) => ({ ...overlay, isUsed: true })));
      const { layers, ...rest } = style(hasGround ? shown : null, {
        inLook: pictureLook,
        times,
        over,
      });
      const left = layers.filter(
        (layer) =>
          !without.includes(layer.id) &&
          !withoutGroups.some((group) => group === groupOf(layer)) &&
          (hasGround || layer.id !== 'background'),
      );
      const looked = paper === undefined ? left : forPaper(left, paper);
      return createPictureMap(options, {
        style: { ...rest, layers: grow === 1 ? looked : grown(looked, grow) },
        maxPitch: rest.terrain === undefined ? FLAT_MAX_PITCH : RAISED_MAX_PITCH,
        groupShares: fading.now(),
        overlays: new Map([...overlays.all].map((own) => [own.id, data[own.id] ?? own.data])),
        pictureOf(name) {
          const picture = overlays.picture(name, pictureLook.palette);
          return picture && { ...picture, pixelRatio: picture.pixelRatio / grow };
        },
        addOwn(on, raisedBy) {
          const copy = createAnalysisLayer(
            on,
            overAnalysis(on),
            () => true,
            () => pictureLook.palette,
            Infinity,
          );
          if (hasGround) analysis.copyTo(copy);
          const lines = createAirLayer(
            on,
            () => pictureLook.palette,
            () => (hidden.has('analysis') ? null : raisedBy()),
            underNames(on),
            () => true,
          );
          air.copyTo(lines);
          const bodies = hasGround
            ? roofsOn(
                on,
                raisedBy,
                () => pictureLook,
                () => true,
              )
            : null;
          bodies?.restore();
          return {
            setShares: (shareOf) => {
              copy.setShares(shareOf);
            },
            setAir: (next) => {
              lines.setLines(next);
            },
            restore: () => {
              bodies?.restore();
              lines.restore();
            },
            isSent: () => copy.isSent() && (bodies?.isComplete() ?? true),
            destroy: () => {
              bodies?.destroy();
            },
          };
        },
      });
    },
    addPointPath: points.add,
    instanceWriter: (frame, rect) =>
      createInstanceWriter(createMercatorGrid(packFrameOf({ frame }), rect)),
    holdMotion: () => probe.hold(),
    repaint() {
      map.triggerRepaint();
    },
    destroy() {
      firstFrameListeners.clear();
      frameListeners.clear();
      moveEndListeners.clear();
      readFailureListeners.clear();
      lookListeners.clear();
      memory.destroy();
      pointer.destroy();
      live.destroy();
      preview.destroy();
      roofs.destroy();
      map.remove();
      host.remove();
      removeProtocol('pmtiles');
      joiner.close();
      relief.destroy();
    },
  };
}
