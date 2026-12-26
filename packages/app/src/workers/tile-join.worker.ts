/**
 * The tile worker: makes tiles that no archive has, beside the window: those that several packs share (M16 plan
 * T04), and the ground and the buildings of the map in 3D (M17).
 *
 * @remarks
 * Owns: decoding and encoding the pictures of a tile, and this worker's dispatch by the kind of tile.
 * Does not own: the messages (`tile-join-messages.ts`), how tiles are joined (`@miltiadis/domain/tiles`), what
 * stands on the ground (`standing/`) or
 * which pack gives which ground (`renderer/shared/map-adapter/pmtiles/pack-ground.ts`).
 * Runs in: Web Worker, started from `app://bundle` with the first such tile.
 *
 * A tile of heights takes some 20 ms, longer than a frame, so none is made in the window.
 */
import { DataError } from '@miltiadis/domain';
import {
  enlargeHeights,
  fillHeights,
  joinVectorTiles,
  layPixels,
  type VectorPart,
} from '@miltiadis/domain/tiles';
import { serve } from './serve.ts';
import { areasIn } from './standing/areas.ts';
import { dressGround } from './standing/ground.ts';
import { roofMesh, type RoofMesh } from './standing/roofs.ts';
import type {
  GroundRequest,
  HeightPicture,
  JoinedTile,
  RoofRequest,
  TileJoinReply,
  TileJoinRequest,
  TileRequest,
} from './tile-join-messages.ts';

/** The numbers of a height must arrive as they were written. */
const AS_WRITTEN = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } as const;

/** UNITS: m. A height is written from this far below 0 on, in 1/256 m. */
const TERRARIUM_ZERO_M = 32_768;

/** How far GDAL writes a tile of features beyond its edges, as a part of its side: 80 of 4096 units. */
const MARGIN_SHARE = 80 / 4096;

let canvas: OffscreenCanvasRenderingContext2D | null = null;

/** What `draw` leaves on the empty canvas, which is `sidePx` wide and high. */
function pixelsDrawn(
  sidePx: number,
  draw: (on: OffscreenCanvasRenderingContext2D) => void,
): ImageData {
  if (canvas?.canvas.width !== sidePx) {
    canvas = new OffscreenCanvas(sidePx, sidePx).getContext('2d', { willReadFrequently: true });
  }
  if (canvas === null) throw new DataError('pack.tile-unknown');
  canvas.clearRect(0, 0, sidePx, sidePx);
  draw(canvas);
  return canvas.getImageData(0, 0, sidePx, sidePx);
}

/** The pixels of the picture `part`, with the part of a coarser tile drawn as large as a whole one. */
async function pixelsOf(
  { bytes, depth, place }: VectorPart,
  isHeights: boolean,
): Promise<{ readonly pixels: Uint32Array; readonly sidePx: number }> {
  const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)]), AS_WRITTEN);
  const sidePx = picture.width;
  // Heights are smoothed as numbers: the parts of a number that a colour is may not be mixed.
  const times = isHeights ? 1 : 2 ** depth;
  const [column, row] = isHeights ? [0, 0] : place;
  const drawnPx = sidePx * times;
  const { data } = pixelsDrawn(sidePx, (on) => {
    on.drawImage(picture, -column * sidePx, -row * sidePx, drawnPx, drawnPx);
  });
  picture.close();
  const pixels = new Uint32Array(data.buffer);
  const isPart = isHeights && depth > 0;
  return { pixels: isPart ? enlargeHeights(pixels, sidePx, { depth, place }) : pixels, sidePx };
}

async function joinPictures({ parts, kind }: TileJoinRequest): Promise<ImageBitmap | null> {
  const isHeights = kind === 'heights';
  let out: Uint32Array<ArrayBuffer> | null = null;
  let side = 0;
  for (const part of parts) {
    // One after another: they share the canvas.
    const { pixels, sidePx } = await pixelsOf(part, isHeights);
    if (out === null) {
      side = sidePx;
      out = new Uint32Array(side * side);
    }
    if (sidePx !== side) throw new DataError('pack.tile-unknown');
    layPixels(out, pixels, side, part.areas);
  }
  if (out === null) return null;
  if (isHeights) fillHeights(out, side);
  const image = new ImageData(new Uint8ClampedArray(out.buffer), side, side);
  return createImageBitmap(image, AS_WRITTEN);
}

let last: Promise<unknown> = Promise.resolve();

/** The heights of a picture, in metres. */
async function heightsOf(
  from: HeightPicture,
): Promise<{ readonly heights: Float32Array; readonly sidePx: number }> {
  const picture =
    from instanceof ImageBitmap ? from : await createImageBitmap(new Blob([from]), AS_WRITTEN);
  const sidePx = picture.width;
  const { data } = pixelsDrawn(sidePx, (on) => {
    on.drawImage(picture, 0, 0);
  });
  picture.close();
  const heights = new Float32Array(sidePx * sidePx);
  for (let i = 0; i < heights.length; i += 1) {
    const at = i * 4;
    heights[i] =
      (data[at] ?? 0) * 256 + (data[at + 1] ?? 0) + (data[at + 2] ?? 0) / 256 - TERRARIUM_ZERO_M;
  }
  return { heights, sidePx };
}

/** A tile of the ground of the map in 3D. */
async function groundTile(request: GroundRequest): Promise<ImageBitmap> {
  const { heights, sidePx } = await heightsOf(request.heights);
  const bare = request.bare === null ? null : await heightsOf(request.bare);
  if (bare !== null && bare.sidePx !== sidePx) throw new DataError('pack.tile-unknown');
  dressGround({
    heights,
    sidePx,
    pixelM: request.sideM / sidePx,
    marginPx: MARGIN_SHARE * sidePx * Math.min(...request.objects.map(({ times }) => times)),
    woods: areasIn(request.objects, 'woods', 'height_m'),
    blocks: areasIn(request.objects, 'buildings'),
    measured: bare && { outlines: areasIn(request.outlines, 'building'), bare: bare.heights },
  });
  // Hot: a tile has 262,144 pixels. Red, the highest part of the number, is the lowest byte of a pixel.
  const pixels = new Uint32Array(heights.length);
  for (let i = 0; i < heights.length; i += 1) {
    const code = Math.round(((heights[i] ?? 0) + TERRARIUM_ZERO_M) * 256);
    pixels[i] = 0xff000000 | ((code & 0xff) << 16) | (code & 0xff00) | (code >>> 16);
  }
  const image = new ImageData(new Uint8ClampedArray(pixels.buffer), sidePx, sidePx);
  return createImageBitmap(image, AS_WRITTEN);
}

/** The bodies of the buildings of a tile; null for none. */
async function roofsOf(request: RoofRequest): Promise<RoofMesh | null> {
  const outlines = areasIn(request.outlines, 'building');
  if (outlines.length === 0) return null;
  const surface = await heightsOf(request.surface);
  const bare = await heightsOf(request.bare);
  const { sidePx } = surface;
  if (bare.sidePx !== sidePx) throw new DataError('pack.tile-unknown');
  const { times, from, sideM } = request;
  return roofMesh({
    outlines,
    surface: surface.heights,
    bare: bare.heights,
    sidePx,
    times,
    from,
    pixelM: (sideM * times) / sidePx,
  });
}

/** One request after another, since all use the one canvas. */
function made(request: TileRequest): Promise<JoinedTile | RoofMesh> {
  if (request.kind === 'features') {
    return Promise.resolve(joinVectorTiles(request.parts).slice().buffer);
  }
  const now = last.then((): Promise<JoinedTile | RoofMesh> => {
    if (request.kind === 'ground') return groundTile(request);
    return request.kind === 'roofs' ? roofsOf(request) : joinPictures(request);
  });
  last = now.catch(() => undefined);
  return now;
}

async function answer(request: TileRequest): Promise<TileJoinReply> {
  try {
    return { ok: true, tile: await made(request) };
  } catch (error) {
    // A damaged tile is the fault of one pack, not of this worker, which goes on.
    // So is one that holds more than there is room for.
    const isOfTile =
      error instanceof DataError || error instanceof DOMException || error instanceof RangeError;
    if (isOfTile) return { ok: false };
    throw error;
  }
}

// SAFETY: only the client of `tile-join-client.ts` posts here.
serve(
  self,
  (request) => answer(request as TileRequest),
  (reply) => {
    if (!reply.ok || reply.tile === null) return [];
    return [reply.tile instanceof Float32Array ? reply.tile.buffer : reply.tile];
  },
);
