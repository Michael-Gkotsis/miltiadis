/**
 * What a map drew of its overlays: each feature with the values that its layer drew it with (M2 plan 1.9,
 * T104).
 *
 * @remarks
 * Owns: asking MapLibre which features and texts are in the picture, and joining the answer to the whole
 * geometry, since MapLibre keeps features cut at the edges of tiles; the pictures of the layers as data.
 * Does not own: writing shapes (`shape-nodes.ts`) or the map (`../picture-map.ts`).
 * Runs in: Electron renderer.
 *
 * The map is asked instead of the layers being read a second time, so that a shape has the look, and a text
 * gives way to another, as on the map.
 */
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import type { OverlayData, OverlayPicture } from '../style/overlay.ts';
import type { Spot } from './offset-line.ts';
import type { DrawnShape, ShapePicture, ShapeTools, TextFont } from './shape-nodes.ts';

/** The property that says which feature of its overlay one is. */
const NUMBER = '@n';

/** `data` with the number of each feature, so that it is found again. */
export const numbered = (data: OverlayData): OverlayData => ({
  type: 'FeatureCollection',
  features: data.features.map((each, n) => ({
    ...each,
    properties: { ...each.properties, [NUMBER]: n },
  })),
});

const TYPES: ReadonlySet<string> = new Set<DrawnShape['type']>([
  'line',
  'fill',
  'circle',
  'symbol',
]);
const isDrawn = (type: string): type is DrawnShape['type'] => TYPES.has(type);

/** `ring` running clockwise on the screen, or against it: MapLibre turns the edge and the holes so. */
function turned(ring: readonly Spot[], isClockwise: boolean): readonly Spot[] {
  const twice = ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[i + 1] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);
  return twice > 0 === isClockwise ? ring : ring.toReversed();
}

/**
 * The shapes of `overlays` on `map`, from the lowest. `edge` is what the picture cuts off at the left and
 * at the top, in CSS pixels.
 */
export function drawnShapes(
  map: MapLibreMap,
  layers: StyleSpecification['layers'],
  overlays: ReadonlyMap<string, OverlayData>,
  edge: Spot,
): readonly DrawnShape[] {
  const spotOf = ([lon, lat]: readonly [number, number]): Spot => {
    const { x, y } = map.project([lon, lat]);
    return [x - edge[0], y - edge[1]];
  };
  return layers.flatMap((layer): DrawnShape[] => {
    const data = 'source' in layer ? overlays.get(layer.source) : undefined;
    if (data === undefined || !isDrawn(layer.type)) return [];
    const { type } = layer;
    const found = new Map<number, ReturnType<MapLibreMap['queryRenderedFeatures']>[number]>();
    for (const each of map.queryRenderedFeatures({ layers: [layer.id] })) {
      const n: unknown = each.properties[NUMBER];
      // Once for each tile that it is in.
      if (typeof n === 'number' && !found.has(n)) found.set(n, each);
    }
    return [...found]
      .sort(([a], [b]) => a - b)
      .flatMap(([n, { layer: drawn }]): DrawnShape[] => {
        const feature = data.features[n];
        if (feature === undefined) return [];
        const { geometry, properties } = feature;
        const { id } = properties;
        const shape = {
          layerId: layer.id,
          type,
          paint: { ...(drawn.paint as object) },
          layout: { ...(drawn.layout as object) },
          thing: id === undefined ? null : String(id),
        };
        switch (geometry.type) {
          case 'Point':
            return [{ ...shape, geometry: { type: 'point', at: spotOf(geometry.coordinates) } }];
          case 'LineString':
            return [
              { ...shape, geometry: { type: 'line', line: geometry.coordinates.map(spotOf) } },
            ];
          case 'Polygon': {
            const rings = geometry.coordinates.map((ring, i) => turned(ring.map(spotOf), i === 0));
            return [{ ...shape, geometry: { type: 'area', rings } }];
          }
        }
      });
  });
}

/** UNITS: pixels. The size of the map's glyphs; each is a whole number of them wide. */
const GLYPH_PX = 24;
/** UNITS: pixels. They have the font's shapes for small text, which are wider than those for large text. */
const CUT_PX = 14;

/** Two dots to a CSS pixel where a picture is grown, so that it stays sharp. */
const GROWN_RATIO = 2;

function canvasOf(picture: OverlayPicture): OffscreenCanvas {
  const canvas = new OffscreenCanvas(picture.width, picture.height);
  const image = new ImageData(picture.width, picture.height);
  image.data.set(picture.data);
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  return canvas;
}

/** `picture` in a size of its own, with its corners as they are. */
function grownTo(picture: OverlayPicture, width: number, height: number): OffscreenCanvas {
  const from = canvasOf(picture);
  const { pixelRatio } = picture;
  const canvas = new OffscreenCanvas(
    Math.ceil(width * GROWN_RATIO),
    Math.ceil(height * GROWN_RATIO),
  );
  const context = canvas.getContext('2d');
  const scale = GROWN_RATIO / pixelRatio;
  /** Where the three parts of a side begin and end, in the picture and in the canvas. */
  const cuts = (side: number, to: number, part: readonly [number, number] | undefined) => {
    const [start, end] = part ?? [0, side];
    return {
      from: [0, start, end, side],
      to: [0, start * scale, to - (side - end) * scale, to],
    };
  };
  const x = cuts(picture.width, canvas.width, picture.stretch?.x);
  const y = cuts(picture.height, canvas.height, picture.stretch?.y);
  const piece = (all: readonly number[], i: number): readonly [number, number] => {
    const at = all[i] ?? 0;
    return [at, (all[i + 1] ?? at) - at];
  };
  for (const row of [0, 1, 2]) {
    for (const col of [0, 1, 2]) {
      const [fromX, fromW] = piece(x.from, col);
      const [fromY, fromH] = piece(y.from, row);
      const [toX, toW] = piece(x.to, col);
      const [toY, toH] = piece(y.to, row);
      if (fromW <= 0 || fromH <= 0 || toW <= 0 || toH <= 0) continue;
      context?.drawImage(from, fromX, fromY, fromW, fromH, toX, toY, toW, toH);
    }
  }
  return canvas;
}

async function hrefOf(canvas: OffscreenCanvas): Promise<string> {
  const bytes = new Uint8Array(
    await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer(),
  );
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return `data:image/png;base64,${btoa(text)}`;
}

/**
 * The tools with which `write` makes nodes. It is called twice: a picture can only be turned into text
 * between two calls, so the first call says which are needed.
 */
export async function withPictures<Result>(
  { prefix, stretch }: Pick<ShapeTools, 'prefix' | 'stretch'>,
  pictureOf: (name: string) => OverlayPicture | null,
  write: (tools: ShapeTools) => Result,
): Promise<Result> {
  const context = new OffscreenCanvas(1, 1).getContext('2d');
  const widthOf = (text: string, { weight, isItalic }: TextFont): number => {
    if (context === null) return text.length / 2;
    context.font = `${isItalic ? 'italic ' : ''}${String(weight)} ${String(CUT_PX)}px Inter`;
    let width = 0;
    for (const letter of text)
      width += Math.round((context.measureText(letter).width / CUT_PX) * GLYPH_PX);
    return width / GLYPH_PX;
  };
  const made = new Map<string, ShapePicture>();
  const wanted = new Map<string, () => Promise<ShapePicture | null>>();
  const tools: ShapeTools = {
    prefix,
    stretch,
    widthOf,
    pictureOf(name, size) {
      const key = `${name} ${String(size?.width)} ${String(size?.height)}`;
      wanted.set(key, async () => {
        const picture = pictureOf(name);
        if (picture === null) return null;
        const { pixelRatio } = picture;
        const { width, height } = size ?? {
          width: picture.width / pixelRatio,
          height: picture.height / pixelRatio,
        };
        const canvas =
          size === undefined ? canvasOf(picture) : grownTo(picture, size.width, size.height);
        return { href: await hrefOf(canvas), width, height };
      });
      return made.get(key) ?? null;
    },
  };
  write(tools);
  for (const [key, make] of wanted) {
    const picture = await make();
    if (picture !== null) made.set(key, picture);
  }
  return write(tools);
}
