/**
 * The map drawn at a size of its own, apart from the window: for pictures, videos and the printed map
 * (M2 plan 1.11, T103; ADR-0080).
 *
 * @remarks
 * Owns: a second MapLibre map in a hidden element, which lives only while something is saved; its size
 * in dots; waiting until a frame is complete; the copy of that frame.
 * Does not own: what is drawn (`index.ts` gives it the style, the overlays and the rasters of the map
 * in the window), credits, words or files (the callers).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a frame is given out only when every tile, name and raster in it is drawn. A tile that
 * cannot be read, a lost context or a size that the graphics card refuses rejects instead.
 *
 * It does not wait for the frames of the window, which stop while the window is minimised.
 */
import type { LayerGroupId } from '@miltiadis/domain';
import {
  Map as MapLibreMap,
  type MapOptions,
  type DataDrivenPropertyValueSpecification,
  type StyleSpecification,
} from 'maplibre-gl';
import { holdHeight, type CameraPose } from './camera.ts';
import { dataAddressOf, svg, type SvgNode } from '../lib/index.ts';
import type { ShareOf } from './analysis/analysis-raster.ts';
import type { AirLine } from './relief/air-layer.ts';
import { DIVIDER_LAYER } from './style/build-style.ts';
import { drawnShapes, numbered, withPictures } from './shapes/drawn-shapes.ts';
import { shapeNodes } from './shapes/shape-nodes.ts';
import type { PaperLook } from './style/for-paper.ts';
import { createGroupShares, type GroupShares } from './style/group-shares.ts';
import { groupOf, type MapGroupId } from './style/group.ts';
import { raiseBlocks } from './style/fragments/blocks.ts';
import { CONTOUR_TILE_LAYERS } from './style/fragments/relief.ts';
import {
  givePictures,
  isUpright,
  setOverlayData,
  type OverlayData,
  type OverlayPicture,
} from './style/overlay.ts';

/** UNITS: dots of the picture, whole. */
export interface PictureSize {
  readonly widthPx: number;
  readonly heightPx: number;
  /** Dots to one CSS pixel, by which lines and letters grow; need not be whole, such as 300 / 96. */
  readonly pixelRatio: number;
}

export interface PictureOptions extends PictureSize {
  /** False for the drawings alone, on a clear ground. */
  readonly hasGround?: boolean;
  /** Ids of style layers that are left out, such as the names of the grid. */
  readonly without?: readonly string[];
  /**
   * Whether any view that will be drawn is of raised ground: its heights are then read with the rest.
   * Left out, it is as in the window.
   */
  readonly isRaised?: boolean;
  /** Lines and letters are drawn so many times as large, for a view closer than its scale. */
  readonly grow?: number;
  /** Groups that are left out though the window shows them. */
  readonly withoutGroups?: readonly LayerGroupId[];
  /** What overlays show in this map alone, by their id. */
  readonly data?: Readonly<Record<string, OverlayData>>;
  /** Draws the ground for paper instead of the screen. */
  readonly paper?: PaperLook;
}

/** A picture in two parts. */
export interface PictureShapes {
  readonly ground: OffscreenCanvas;
  readonly nodes: readonly SvgNode[];
  /** UNITS: CSS pixels, not whole. */
  readonly width: number;
  readonly height: number;
}

/** A map of a fixed size, for one picture or for the frames of one video. */
export interface PictureMap {
  /** The data of an overlay in this map alone; the window keeps its own. */
  setData(overlayId: string, data: OverlayData): void;
  /** How much of each analysis raster is there in this map alone, from the next drawing on. */
  setShares(shareOf: ShareOf): void;
  /** How much of some layer groups is there in this map alone, from the next drawing on. */
  setGroupShares(shares: GroupShares): void;
  /** The lines in the air of this map alone, from the next drawing on; they are drawn on raised ground. */
  setAir(lines: readonly AirLine[]): void;
  /**
   * Draws the view at `pose` in the middle of the picture. The canvas is used again by the next call.
   *
   * @throws When the picture cannot be complete, or `signal` stops it.
   */
  draw(pose: CameraPose, signal?: AbortSignal): Promise<OffscreenCanvas>;
  /**
   * The height between two contours of the last picture; null when it has fewer than two.
   *
   * UNITS: m.
   */
  contourStepM(): number | null;
  /**
   * Draws the view at `pose` with everything over the ground as shapes, from the lowest, and the ground
   * under them as a picture without them. The names of the ground stand where the words of the shapes leave
   * room, as a clear picture among the shapes: over the lines and areas, and under the points and words.
   * `prefix` goes before every id. A tilted view has no shapes.
   *
   * UNITS: the nodes are in CSS pixels of the picture, from its left upper corner.
   */
  drawShapes(pose: CameraPose, prefix: string, signal?: AbortSignal): Promise<PictureShapes>;
  /** Gives the graphics memory back, and empties the canvas that `draw` gave. */
  destroy(): void;
}

/** The rasters, the buildings and the lines in the air, which are no layers of the style. */
export interface OwnLayers {
  readonly setShares: (shareOf: ShareOf) => void;
  readonly setAir: (lines: readonly AirLine[]) => void;
  /** After the ground was raised or laid flat. */
  readonly restore: () => void;
  /** Whether every raster and every building is on the graphics card. */
  readonly isSent: () => boolean;
  /** Ends what is still being read. */
  readonly destroy: () => void;
}

/** What `index.ts` puts on every new map. */
export interface PictureParts {
  readonly style: StyleSpecification;
  /** UNITS: degrees from straight down. */
  readonly maxPitch: number;
  /** How much of some groups the window shows now, until this map is told otherwise. */
  readonly groupShares: GroupShares;
  /** Adds what the map draws by itself, once the style is loaded; `raisedBy` is null for flat ground. */
  readonly addOwn: (map: MapLibreMap, raisedBy: () => number | null) => OwnLayers;
  /** The overlays by their ids, which are those of their sources. */
  readonly overlays: ReadonlyMap<string, OverlayData>;
  /** The picture that a layer names. */
  readonly pictureOf: (name: string) => OverlayPicture | null;
}

/** The dots of a canvas that is `css` wide. */
const dotsOf = (css: number, pixelRatio: number): number => Math.round(css * pixelRatio);

/** Tries of `cssSizeOf`: a ratio that is not whole meets both parities within a few. */
const TRIES = 8;
/** UNITS: ms. How long a frame waits for tiles before it is drawn again all the same. */
const WAIT_MS = 1000;
/** Dots to a CSS pixel while tiles come in. */
const ROUGH_RATIO = 0.25;
/** The graphics card cannot draw so many dots; fewer may do. */
export class GraphicsLimitError extends Error {
  override readonly name = 'GraphicsLimitError';
}

/** UNITS: ms. The same once every tile is in: then only names wait for their places, and nothing tells of them. */
const SHORT_WAIT_MS = 20;
const TOO_LARGE = 'picture: too large for the graphics card';

/**
 * Whole CSS pixels that give at least `dots`, since the size of an element is read in whole ones. What
 * is over is cut off evenly on both sides where the ratio allows, so that the middle stays the middle.
 */
export function cssSizeOf(dots: number, pixelRatio: number): number {
  const least = Math.ceil(dots / pixelRatio);
  for (let css = least; css < least + TRIES; css += 1) {
    const over = dotsOf(css, pixelRatio) - dots;
    if (over >= 0 && over % 2 === 0) return css;
  }
  return dotsOf(least, pixelRatio) < dots ? least + 1 : least;
}

/**
 * The dots to a CSS pixel with which a picture holds all that the window shows, with its lines and
 * letters as large against the map as they are there.
 */
export function ratioFor(
  window: { readonly width: number; readonly height: number },
  { widthPx, heightPx }: Pick<PictureSize, 'widthPx' | 'heightPx'>,
): number {
  return Math.min(widthPx / window.width, heightPx / window.height);
}

/** The longest side that the graphics card draws. */
function mostDots(): number {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  if (gl === null) return 0;
  const most = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
  // Given back at once: a page may hold few contexts.
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return most;
}

/** `style` with the features of the overlays numbered, so that a shape finds its feature. */
const withNumbers = (
  style: StyleSpecification,
  overlays: ReadonlyMap<string, OverlayData>,
): StyleSpecification => ({
  ...style,
  // What is changed between two drawings is changed at once.
  transition: { duration: 0, delay: 0 },
  sources: {
    ...style.sources,
    ...Object.fromEntries(
      [...overlays].map(([id, data]) => [id, { type: 'geojson' as const, data: numbered(data) }]),
    ),
  },
});

const OPACITIES = {
  line: ['line-opacity'],
  fill: ['fill-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  symbol: ['text-opacity', 'icon-opacity'],
} as const;
type Opacity = (typeof OPACITIES)[keyof typeof OPACITIES][number];

/**
 * The opacities of the layers of the overlays, with the values that they have on `map`. At 0 a layer is
 * not drawn, but its texts keep their places, so that no name of the ground moves in under a label.
 */
function seenThrough(
  map: Pick<MapLibreMap, 'getPaintProperty'>,
  layers: StyleSpecification['layers'],
  overlays: ReadonlyMap<string, OverlayData>,
): readonly (readonly [string, Opacity, number | DataDrivenPropertyValueSpecification<number>])[] {
  return layers.flatMap((layer) => {
    if (!('source' in layer) || !overlays.has(layer.source)) return [];
    if (!(layer.type in OPACITIES)) return [];
    return OPACITIES[layer.type as keyof typeof OPACITIES].map((property) => {
      const now = map.getPaintProperty<Opacity>(layer.id, property);
      return [layer.id, property, now ?? 1] as const;
    });
  });
}

/** The names of the ground among `layers`: every text that no overlay writes. */
const namesOf = (
  layers: StyleSpecification['layers'],
  overlays: ReadonlyMap<string, OverlayData>,
): readonly string[] =>
  layers.flatMap((layer) =>
    layer.type === 'symbol' &&
    !overlays.has(layer.source) &&
    layer.id !== DIVIDER_LAYER &&
    layer.layout?.visibility !== 'none'
      ? [layer.id]
      : [],
  );

/** The map in `host`, which goes again where no map can be made. */
function mapIn(host: HTMLElement, options: Omit<MapOptions, 'container'>): MapLibreMap {
  try {
    return new MapLibreMap({ ...options, container: host });
  } catch (error) {
    host.remove();
    throw error;
  }
}

/** @throws When the graphics card cannot draw so many dots. */
export function createPictureMap(
  { widthPx, heightPx, pixelRatio }: PictureSize,
  { style, maxPitch, groupShares, overlays, pictureOf, addOwn }: PictureParts,
): PictureMap {
  const [width, height] = [cssSizeOf(widthPx, pixelRatio), cssSizeOf(heightPx, pixelRatio)];
  // MapLibre rounds the size of its canvas in the same way.
  const dots = [dotsOf(width, pixelRatio), dotsOf(height, pixelRatio)] as const;
  // Asked first, since a graphics card that is asked for more than it has can fail for the window too.
  if (Math.max(...dots) > mostDots()) throw new GraphicsLimitError(TOO_LARGE);
  const host = document.createElement('div');
  Object.assign(host.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    width: `${String(width)}px`,
    height: `${String(height)}px`,
  });
  host.inert = true;
  document.body.append(host);
  /** What is on the overlays now. */
  const shown = new Map(overlays);
  /** Written by the events of the map while a frame waits. */
  const seen: { failure: Error | null; isIdle: boolean } = { failure: null, isIdle: false };
  /** The groups that the style leaves out, though a moment of a video may show them. */
  const isInStyle = (group: MapGroupId): boolean =>
    style.layers.some((layer) => groupOf(layer) === group && layer.layout?.visibility !== 'none');
  let shares = groupShares;
  let raisedBy = style.terrain?.exaggeration ?? null;
  /** Null until they are on the map. */
  let own: OwnLayers | null = null;
  let isStyleThere = false;
  /** What was set before they are; undefined for what the window has. */
  const wanted: { shareOf?: ShareOf; air?: readonly AirLine[] } = {};
  let wake: (() => void) | null = null;
  const fail = (error: Error): void => {
    seen.failure ??= error;
    wake?.();
  };
  const map = mapIn(host, {
    style: withNumbers(style, overlays),
    pixelRatio,
    maxPitch,
    // MapLibre's own limit of 4,096 is below a sheet of A3 and a picture of 3,840 with an edge.
    maxCanvasSize: [dots[0] + 1, dots[1] + 1],
    interactive: false,
    trackResize: false,
    attributionControl: false,
    fadeDuration: 0,
  });
  givePictures(map, pictureOf);
  const canvas = map.getCanvas();
  const picture = new OffscreenCanvas(widthPx, heightPx);
  const context = picture.getContext('2d');
  map.on('error', ({ error }) => {
    fail(new Error(`picture: ${error.message}`));
  });
  map.on('webglcontextlost', () => {
    fail(new GraphicsLimitError('picture: the graphics card gave up'));
  });
  /** Also after a failure, which the next drawing then tells. */
  const isStyleReady = new Promise<void>((resolve) => {
    map.once('style.load', () => {
      resolve();
    });
    map.once('error', () => {
      resolve();
    });
  });
  const fading = createGroupShares(
    map,
    (id, isVisible) => map.setLayoutProperty(id, 'visibility', isVisible ? 'visible' : 'none'),
    isInStyle,
  );
  map.on('style.load', () => {
    isStyleThere = true;
    fading.set(shares);
    // Until now there was no source to take what was set since the map was made.
    for (const [id, data] of shown) {
      if (data !== overlays.get(id)) setOverlayData(map.getSource(id), numbered(data));
    }
  });
  map.on('idle', () => {
    seen.isIdle = true;
  });
  // Tiles come one by one, and a drawing takes half a second without a graphics card.
  map.on('data', () => {
    if (map.areTilesLoaded()) wake?.();
  });

  /** Until every tile is in, or a while has passed. */
  const news = (): Promise<void> =>
    new Promise((resolve) => {
      const timer = setTimeout(resolve, map.areTilesLoaded() ? SHORT_WAIT_MS : WAIT_MS);
      wake = () => {
        wake = null;
        clearTimeout(timer);
        resolve();
      };
    });

  /** Raises the ground, or lays it flat; a style without heights is always flat. */
  const raise = (times: number | null): void => {
    const { terrain } = style;
    if (terrain === undefined || times === raisedBy) return;
    raisedBy = times;
    map.setTerrain(times === null ? null : { ...terrain, exaggeration: times });
    raiseBlocks(map, times);
    own?.restore();
  };

  /** Draws now, and so also in a window that is minimised. */
  const redrawn = (): typeof seen => {
    seen.isIdle = false;
    map.redraw();
    return seen;
  };

  /**
   * Draws until all of the view at the pose is there. Without a graphics card a drawing of every dot takes
   * seconds, and tiles and names need several. So `rough` draws few dots and no rasters until the rest is there.
   * `styled` draws every dot, and leaves out what `addOwn` adds where it is not on the map yet.
   */
  const settle = async (
    pose: CameraPose,
    detail: 'rough' | 'styled' | 'whole',
    signal?: AbortSignal,
  ): Promise<void> => {
    const { center, zoom, bearingDeg, pitchDeg, relief } = pose;
    if (style.terrain !== undefined) await isStyleReady;
    signal?.throwIfAborted();
    raise(relief);
    const isRough = detail === 'rough';
    // The view, and with it the place of every name, is measured in CSS pixels and stays the same.
    const ratio = isRough ? Math.min(ROUGH_RATIO, pixelRatio) : pixelRatio;
    if (map.getPixelRatio() !== ratio) {
      map.setPixelRatio(ratio);
      // What was painted on raised ground with few dots is kept, and would stay blurred.
      if (raisedBy !== null) map.setTerrain(map.getTerrain());
    }
    map.jumpTo({
      center: [center.lonDeg, center.latDeg],
      zoom,
      bearing: bearingDeg,
      pitch: pitchDeg,
      ...holdHeight(map, pose, raisedBy),
    });
    for (;;) {
      signal?.throwIfAborted();
      const heightBefore = map.getCenterElevation();
      const { failure, isIdle } = redrawn();
      if (failure !== null) throw failure;
      // On raised ground the camera stands on the height of the middle, which came with the last tile.
      const isAtRest = map.getCenterElevation() === heightBefore;
      if (isIdle && isAtRest) {
        if (detail !== 'whole') return;
        if (own === null) {
          own = addOwn(map, () => raisedBy);
          if (wanted.shareOf !== undefined) own.setShares(wanted.shareOf);
          if (wanted.air !== undefined) own.setAir(wanted.air);
          // Drawn once more, now with them.
          continue;
        }
        if (own.isSent()) return;
      }
      // Rasters are sent a piece with each drawing, and nothing tells of them. Buildings come from a worker.
      if (!isIdle || own?.isSent() === false) await news();
    }
  };

  /** Hides the layers of `map` for which `isLeftOut` holds; the returned function shows them again. */
  const hideLayers = (isLeftOut: (id: string) => boolean): (() => void) => {
    const shownNow = map
      .getLayersOrder()
      .filter((id) => isLeftOut(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    const setAll = (visibility: 'visible' | 'none'): void => {
      for (const id of shownNow) map.setLayoutProperty(id, 'visibility', visibility);
    };
    setAll('none');
    return () => {
      setAll('visible');
    };
  };

  let isFirst = true;
  const drawn = async (
    pose: CameraPose,
    detail: 'styled' | 'whole',
    signal?: AbortSignal,
  ): Promise<OffscreenCanvas> => {
    // The next frames of a video have most of what they need already.
    if (isFirst) await settle(pose, 'rough', signal);
    isFirst = false;
    await settle(pose, detail, signal);
    if (canvas.width !== dots[0] || canvas.height !== dots[1] || context === null) {
      throw new GraphicsLimitError(TOO_LARGE);
    }
    // Now, before the browser clears what was drawn.
    context.clearRect(0, 0, widthPx, heightPx);
    context.drawImage(
      canvas,
      -Math.floor((dots[0] - widthPx) / 2),
      -Math.floor((dots[1] - heightPx) / 2),
    );
    return picture;
  };

  return {
    setData(overlayId, data) {
      shown.set(overlayId, data);
      setOverlayData(map.getSource(overlayId), numbered(data));
    },
    setShares(shareOf) {
      wanted.shareOf = shareOf;
      own?.setShares(shareOf);
    },
    setGroupShares(next) {
      shares = next;
      if (isStyleThere) fading.set(shares);
    },
    setAir(lines) {
      wanted.air = lines;
      own?.setAir(lines);
    },
    draw: (pose, signal) => drawn(pose, 'whole', signal),
    async drawShapes(pose, prefix, signal) {
      if (pose.pitchDeg !== 0) throw new Error('picture: a tilted view has no shapes');
      await settle(pose, 'rough', signal);
      const edge = [
        Math.floor((dots[0] - widthPx) / 2) / pixelRatio,
        Math.floor((dots[1] - heightPx) / 2) / pixelRatio,
      ] as const;
      const shapes = drawnShapes(map, style.layers, shown, edge);
      const [flat, upright] = await withPictures(
        { prefix, stretch: 2 ** (pose.zoom % 1) },
        pictureOf,
        (tools) => [
          shapeNodes(
            shapes.filter((shape) => !isUpright(shape)),
            tools,
          ),
          shapeNodes(shapes.filter(isUpright), tools),
        ],
      );
      const [width, height] = [widthPx / pixelRatio, heightPx / pixelRatio];
      const names = new Set(namesOf(style.layers, overlays));
      const seeThrough = seenThrough(map, style.layers, overlays);
      for (const [id, property] of seeThrough) map.setPaintProperty(id, property, 0);
      let showAgain: () => void = () => undefined;
      try {
        // Without some of its layers it is drawn a few times again until it is still, so with few dots first.
        const drawnWithout = (
          isLeftOut: (id: string) => boolean,
          detail: 'styled' | 'whole',
        ): Promise<OffscreenCanvas> => {
          showAgain();
          showAgain = hideLayers(isLeftOut);
          isFirst = true;
          return drawn(pose, detail, signal);
        };
        const nodes = [...flat];
        if (names.size > 0) {
          // The words of the overlays stay, unseen, and keep their places. The rasters come with the ground:
          // on the names they would lie over the shapes, and be there twice.
          const isNoWord = (id: string): boolean => map.getLayer(id)?.type !== 'symbol';
          const href = await dataAddressOf(await drawnWithout(isNoWord, 'styled'), {
            type: 'image/png',
          });
          nodes.push(svg('image', { id: `${prefix}names`, href, width, height }));
        }
        nodes.push(...upright);
        const ground = await drawnWithout((id) => names.has(id), 'whole');
        return { ground, nodes, width, height };
      } finally {
        showAgain();
        for (const [id, property, before] of seeThrough) map.setPaintProperty(id, property, before);
      }
    },
    contourStepM() {
      if (map.getSource('contours') === undefined) return null;
      const heights = new Set(
        CONTOUR_TILE_LAYERS.flatMap((sourceLayer) =>
          map
            .querySourceFeatures('contours', { sourceLayer })
            .map(({ properties }) => Number(properties['elev_m'])),
        ),
      );
      const rising = [...heights].sort((a, b) => a - b);
      const steps = rising.slice(1).map((height, i) => height - (rising[i] ?? height));
      return steps.length === 0 ? null : Math.min(...steps);
    },
    destroy() {
      own?.destroy();
      map.remove();
      host.remove();
      // Else their dots are held until the next garbage collection, which does not know how large they are.
      for (const each of [canvas, picture]) Object.assign(each, { width: 0, height: 0 });
    },
  };
}
