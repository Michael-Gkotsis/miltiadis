/**
 * The height tiles that the ground of the 3D map stands on, where better heights lie over the pack
 * (M2 plan T42).
 *
 * @remarks
 * Owns: making a tile from those of the pack's archive, finer than the archive goes, with the better
 * heights written over it.
 * Does not own: the archive (`../pmtiles/protocol.ts`), the better heights (`relief.ts` is given them) or the
 * source in the style (`../style/build-style.ts`).
 * Runs in: Electron renderer, main thread.
 *
 * For the picture only: no calculation reads these tiles. A pack without better heights does not use them,
 * its ground comes from the archive as it is.
 */
import { DataError } from '@miltiadis/domain';
import { EQUATOR_M } from '../view.ts';

/** Better heights than those of the archive, for a part of the pack. */
export interface GroundHeights {
  /** The boxes that they lie in, in degrees: west, south, east, north. */
  readonly areas: readonly (readonly [number, number, number, number])[];
  /** Metres between two of them, where they are finest. */
  readonly cellM: number;
  /**
   * The heights in metres at places given as longitude and latitude in turn, NaN where there is none that is
   * better; null when they cannot be had now.
   */
  readonly heightsAt: (lonLat: Float64Array) => Promise<Float64Array | null>;
}

/** The archive that the tiles start from. */
export interface GroundArchive {
  readonly tileSizePx: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly read: (
    z: number,
    x: number,
    y: number,
    abort: AbortController,
  ) => Promise<ArrayBuffer | ImageBitmap | null>;
  /** What stands on the ground, put on the tile that was made. */
  readonly dress: (
    tile: ArrayBuffer | ImageBitmap,
    at: readonly [z: number, x: number, y: number],
    signal: AbortSignal,
  ) => Promise<ArrayBuffer | ImageBitmap>;
}

/** Pixels between two places that are asked for: the ground is drawn with no more corners. */
const STEP_PX = 2;
/** Places on a side of one question; its square stays under the 990 of the terrain service. */
const BLOCK = 31;
/** Questions of one tile under way at a time, so that those of the tools find a free place. */
const AT_ONCE = 4;
/** Decoded tiles of the archive that are kept: neighbours are made from the same few. */
const KEPT = 6;
/** The first pause before a question without an answer is asked again; each one after it is twice as long. */
const PAUSE_MS = 250;
const LONGEST_PAUSE_MS = 8000;
const DEEPEST_ZOOM = 19;
/** Corners along a tile of the ground: MapLibre draws a height tile as two by two of 128. */
const CORNERS = 256;

/** The zoom at which the corners of the ground are as close as the heights, within the limits. */
export function deepestZoom(archiveZoom: number, { areas, cellM }: GroundHeights): number {
  const [, south, , north] = areas[0] ?? [0, 0, 0, 0];
  const round = EQUATOR_M * Math.cos((((south + north) / 2) * Math.PI) / 180);
  const zoom = Math.ceil(Math.log2(round / (CORNERS * cellM)));
  return Math.max(archiveZoom, Math.min(DEEPEST_ZOOM, zoom));
}

const lonOf = (x: number): number => x * 360 - 180;
const latOf = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** The heights of a picture in the terrarium code, in metres. */
export function decodeHeights(rgba: Uint8ClampedArray): Float32Array {
  const heights = new Float32Array(rgba.length / 4);
  for (let i = 0; i < heights.length; i += 1) {
    const [r = 0, g = 0, b = 0] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
    heights[i] = r * 256 + g + b / 256 - 32_768;
  }
  return heights;
}

/** The picture of the heights in the terrarium code. */
export function encodeHeights(heights: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(heights.length * 4);
  for (let i = 0; i < heights.length; i += 1) {
    const code = Math.round(((heights[i] ?? 0) + 32_768) * 256);
    rgba[i * 4] = code >> 16;
    rgba[i * 4 + 1] = (code >> 8) & 255;
    rgba[i * 4 + 2] = code & 255;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

/** The part of a tile that a tile `depth` zooms deeper covers, smoothed to a whole tile. */
export function enlarged(
  heights: Float32Array,
  size: number,
  depth: number,
  [x, y]: readonly [number, number],
): Float32Array {
  if (depth === 0) return heights.slice();
  const parts = 2 ** depth;
  const out = new Float32Array(size * size);
  /** For each pixel along a side: the pixel before it in `heights`, and how far it lies to the next. */
  const along = (part: number): readonly [Int32Array, Float32Array] => {
    const [before, on] = [new Int32Array(size), new Float32Array(size)];
    for (let i = 0; i < size; i += 1) {
      const at = Math.max(0, ((part % parts) * size + i + 0.5) / parts - 0.5);
      before[i] = Math.min(size - 2, Math.floor(at));
      on[i] = Math.min(1, at - Math.floor(at) + (Math.floor(at) > size - 2 ? 1 : 0));
    }
    return [before, on];
  };
  const [lefts, us] = along(x);
  const [tops, vs] = along(y);
  // Hot: a tile has 262,144 pixels, and this runs beside the movement of the map.
  for (let row = 0; row < size; row += 1) {
    const top = (tops[row] ?? 0) * size;
    const v = vs[row] ?? 0;
    for (let col = 0; col < size; col += 1) {
      const at = top + (lefts[col] ?? 0);
      const u = us[col] ?? 0;
      const a = heights[at] ?? 0;
      const c = heights[at + size] ?? 0;
      const north = a + ((heights[at + 1] ?? 0) - a) * u;
      const south = c + ((heights[at + size + 1] ?? 0) - c) * u;
      out[row * size + col] = north + (south - north) * v;
    }
  }
  return out;
}

/**
 * The better heights at `places`, asked for until they are there: a tile that was made without them would
 * stay as coarse as the archive for as long as it is kept. Null once nobody waits for the tile.
 */
export async function heightsInTime(
  { heightsAt }: Pick<GroundHeights, 'heightsAt'>,
  places: Float64Array,
  signal: AbortSignal,
): Promise<Float64Array | null> {
  for (let pauseMs = PAUSE_MS; !signal.aborted; pauseMs = Math.min(LONGEST_PAUSE_MS, pauseMs * 2)) {
    const answer = await heightsAt(places);
    if (answer !== null) return answer;
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  return null;
}

/** Writes the better heights of one tile over `heights`; false when they cannot be had now. */
async function improve(
  heights: Float32Array,
  size: number,
  [z, x, y]: readonly [number, number, number],
  better: GroundHeights,
  signal: AbortSignal,
): Promise<boolean> {
  const tiles = 2 ** z;
  const side = size / STEP_PX + 1;
  const west = (i: number): number => lonOf((x + (i * STEP_PX) / size) / tiles);
  const north = (i: number): number => latOf((y + (i * STEP_PX) / size) / tiles);
  const lons = Float64Array.from({ length: side }, (_, i) => west(i));
  const lats = Float64Array.from({ length: side }, (_, i) => north(i));
  const found = new Float64Array(side * side).fill(Number.NaN);
  const blocks: (readonly [number, number])[] = [];
  for (let row = 0; row < side; row += BLOCK) {
    for (let col = 0; col < side; col += BLOCK) {
      const [w = 0, e = 0] = [lons[col], lons[Math.min(side, col + BLOCK) - 1]];
      const [n = 0, s = 0] = [lats[row], lats[Math.min(side, row + BLOCK) - 1]];
      const isIn = better.areas.some(
        ([aw, as, ae, an]) => aw <= e && ae >= w && as <= n && an >= s,
      );
      if (isIn) blocks.push([row, col]);
    }
  }
  const ask = async ([row0, col0]: readonly [number, number]): Promise<boolean> => {
    const cells: number[] = [];
    for (let row = row0; row < Math.min(side, row0 + BLOCK); row += 1) {
      for (let col = col0; col < Math.min(side, col0 + BLOCK); col += 1)
        cells.push(row * side + col);
    }
    const places = new Float64Array(cells.length * 2);
    for (const [i, cell] of cells.entries()) {
      places[i * 2] = lons[cell % side] ?? 0;
      places[i * 2 + 1] = lats[Math.floor(cell / side)] ?? 0;
    }
    const answer = await heightsInTime(better, places, signal);
    if (answer === null) return false;
    for (const [i, cell] of cells.entries()) found[cell] = answer[i] ?? Number.NaN;
    return true;
  };
  for (let i = 0; i < blocks.length; i += AT_ONCE) {
    if (signal.aborted) return false;
    const answers = await Promise.all(blocks.slice(i, i + AT_ONCE).map(ask));
    if (answers.includes(false)) return false;
  }
  for (let row = 0; row < size; row += 1) {
    // The middle of a pixel lies between four places.
    const v = (row + 0.5) / STEP_PX;
    const top = Math.floor(v) * side;
    for (let col = 0; col < size; col += 1) {
      const u = (col + 0.5) / STEP_PX;
      const at = top + Math.floor(u);
      const a = found[at] ?? 0;
      const c = found[at + side] ?? 0;
      const above = a + ((found[at + 1] ?? 0) - a) * (u % 1);
      const below = c + ((found[at + side + 1] ?? 0) - c) * (u % 1);
      const height = above + (below - above) * (v % 1);
      // Beside a place without one, the height of the archive stays.
      if (!Number.isNaN(height)) heights[row * size + col] = height;
    }
  }
  return true;
}

const pictureOf = async (
  tile: ArrayBuffer | ImageBitmap,
  size: number,
): Promise<Uint8ClampedArray> => {
  const bitmap =
    tile instanceof ImageBitmap
      ? tile
      : await createImageBitmap(new Blob([tile]), {
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none',
        });
  const context = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
  if (context === null) throw new DataError('pack.tile-unknown');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, size, size).data;
};

/** Makes the tiles of one pack with `better` heights over it. */
export function createGroundTiles(
  archive: GroundArchive,
  better: GroundHeights,
): (
  z: number,
  x: number,
  y: number,
  abort: AbortController,
) => Promise<ArrayBuffer | ImageBitmap | null> {
  const size = archive.tileSizePx;
  const decoded = new Map<string, Promise<Float32Array | null>>();

  const heightsOf = (z: number, x: number, y: number): Promise<Float32Array | null> => {
    const key = [z, x, y].join('/');
    const kept = decoded.get(key);
    decoded.delete(key);
    const now =
      kept ??
      // Shared by several tiles, so the end of one request does not end it.
      archive.read(z, x, y, new AbortController()).then(async (bytes) => {
        return bytes === null ? null : decodeHeights(await pictureOf(bytes, size));
      });
    decoded.set(key, now);
    for (const old of decoded.keys()) {
      if (decoded.size <= KEPT) break;
      decoded.delete(old);
    }
    now.catch(() => decoded.delete(key));
    return now;
  };

  return async (z, x, y, abort) => {
    const depth = Math.max(0, z - archive.maxZoom);
    const [west, east] = [lonOf(x / 2 ** z), lonOf((x + 1) / 2 ** z)];
    const [north, south] = [latOf(y / 2 ** z), latOf((y + 1) / 2 ** z)];
    const isIn = better.areas.some(
      ([w, s, e, n]) => w < east && e > west && s < north && n > south,
    );
    if (depth === 0 && !isIn) {
      const own = await archive.read(z, x, y, abort);
      return own && archive.dress(own, [z, x, y], abort.signal);
    }
    const from = await heightsOf(z - depth, x >> depth, y >> depth);
    if (from === null) return null;
    const heights = enlarged(from, size, depth, [x, y]);
    // Without an answer the ground of the pack stands there; new heights bring new tiles.
    if (isIn) await improve(heights, size, [z, x, y], better, abort.signal);
    const made = await createImageBitmap(new ImageData(encodeHeights(heights), size, size), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    return archive.dress(made, [z, x, y], abort.signal);
  };
}

const TILE_URL = /^ground:\/\/\d+\/(\d+)\/(\d+)\/(\d+)$/;

/** Answers the URL of a tile of the ground from `tiles`; one of an earlier pack is none. */
export async function loadGroundTile(
  tiles: ReturnType<typeof createGroundTiles> | null,
  url: string,
  abort: AbortController,
): Promise<ArrayBuffer | ImageBitmap | null> {
  const [, z, x, y] = TILE_URL.exec(url) ?? [];
  if (tiles === null || z === undefined) return null;
  return tiles(Number(z), Number(x), Number(y), abort);
}
