/**
 * The tile worker: puts together the tiles that several packs share, beside the window (M16 plan T04).
 *
 * @remarks
 * Owns: decoding and encoding the pictures of a tile, and this worker's dispatch by the kind of tile.
 * Does not own: the messages (`tile-join-messages.ts`), how tiles are joined (`@miltiadis/domain/tiles`) or
 * which pack gives which ground (`renderer/shared/map-adapter/pmtiles/pack-ground.ts`).
 * Runs in: Web Worker, started from `app://bundle` once several packs lie on the map.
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
import type { JoinedTile, TileJoinReply, TileJoinRequest } from './tile-join-messages.ts';

/** The numbers of a height must arrive as they were written. */
const AS_WRITTEN = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } as const;

let canvas: OffscreenCanvasRenderingContext2D | null = null;

/** The pixels of the picture `part`, with the part of a coarser tile drawn as large as a whole one. */
async function pixelsOf(
  { bytes, depth, place }: VectorPart,
  isHeights: boolean,
): Promise<{ readonly pixels: Uint32Array; readonly sidePx: number }> {
  const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)]), AS_WRITTEN);
  const sidePx = picture.width;
  if (canvas?.canvas.width !== sidePx) {
    canvas = new OffscreenCanvas(sidePx, sidePx).getContext('2d', { willReadFrequently: true });
  }
  if (canvas === null) throw new DataError('pack.tile-unknown');
  canvas.clearRect(0, 0, sidePx, sidePx);
  // Heights are smoothed as numbers: the parts of a number that a colour is may not be mixed.
  const times = isHeights ? 1 : 2 ** depth;
  const [column, row] = isHeights ? [0, 0] : place;
  const drawnPx = sidePx * times;
  canvas.drawImage(picture, -column * sidePx, -row * sidePx, drawnPx, drawnPx);
  picture.close();
  const { data } = canvas.getImageData(0, 0, sidePx, sidePx);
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

/** One request after another, since all use the one canvas. */
function join(request: TileJoinRequest): Promise<JoinedTile> {
  if (request.kind === 'features') {
    return Promise.resolve(joinVectorTiles(request.parts).slice().buffer);
  }
  const now = last.then(() => joinPictures(request));
  last = now.catch(() => undefined);
  return now;
}

async function answer(request: TileJoinRequest): Promise<TileJoinReply> {
  try {
    return { ok: true, tile: await join(request) };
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
  (request) => answer(request as TileJoinRequest),
  (reply) => (reply.ok && reply.tile !== null ? [reply.tile] : []),
);
