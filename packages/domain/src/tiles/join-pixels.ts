/**
 * One tile of pixels, heights or a photo, from those of several packs.
 *
 * @remarks
 * Owns: laying the pixels of a pack on its ground, the part of a coarser tile of heights smoothed to a whole
 * one, and what stands where no pack has a height.
 * Does not own: decoding and encoding pictures (the caller) or which pack gives which ground.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: a pixel is one 32-bit number, its red in the lowest byte. A height is written in the terrarium code:
 * red, green and blue are one number, in 1/256 m from -32,768 m. The number 0 is a pixel that nothing has
 * laid.
 */
import { ceil, floor, max, min, round } from '../det-math/exact.ts';
import type { Convex } from './convex.ts';

/** Which part of a coarser tile is meant. */
export interface TilePlace {
  /** How many zooms coarser it is. */
  readonly depth: number;
  /** Counted eastward and southward. */
  readonly place: readonly [column: number, row: number];
}

/** The pixel of `pixels` that is not empty beside `i`, or 0. */
function heightBeside(pixels: Uint32Array, i: number, sidePx: number): number {
  const column = i % sidePx;
  if (column > 0 && pixels[i - 1] !== 0) return pixels[i - 1] ?? 0;
  if (column < sidePx - 1 && pixels[i + 1] !== 0) return pixels[i + 1] ?? 0;
  if (i >= sidePx && pixels[i - sidePx] !== 0) return pixels[i - sidePx] ?? 0;
  return pixels[i + sidePx] ?? 0;
}

/** 0 m, in the byte order of a pixel. */
const SEA_LEVEL = 0xff000080;
/** Pixels that heights go on beyond the ground, so that the shading there draws no cliff inside it. */
const SPREAD = 2;

/** Lays the pixels of `from` whose middle lies in one of `areas`, or all for `null`, on `out`. */
export function layPixels(
  out: Uint32Array,
  from: Uint32Array,
  sidePx: number,
  areas: readonly Convex[] | null,
): void {
  if (areas === null) {
    out.set(from);
    return;
  }
  for (const area of areas) {
    const ys = area.map(([, y]) => y * sidePx - 0.5);
    const last = min(sidePx - 1, floor(max(...ys)));
    for (let row = max(0, ceil(min(...ys))); row <= last; row += 1) {
      const y = (row + 0.5) / sidePx;
      let [left, right] = [Infinity, -Infinity];
      for (const [i, [ax, ay]] of area.entries()) {
        const [bx, by] = area[(i + 1) % area.length] ?? [ax, ay];
        // Half-open, so that a corner counts once.
        if (ay > y === by > y) continue;
        const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
        left = min(left, x);
        right = max(right, x);
      }
      if (left > right) continue;
      const first = max(0, ceil(left * sidePx - 0.5));
      const end = min(sidePx, ceil(right * sidePx - 0.5));
      if (first < end)
        out.set(from.subarray(row * sidePx + first, row * sidePx + end), row * sidePx + first);
    }
  }
}

/** The part of a tile of heights that a deeper tile covers, smoothed to a whole tile. */
export function enlargeHeights(
  from: Uint32Array,
  sidePx: number,
  { depth, place }: TilePlace,
): Uint32Array<ArrayBuffer> {
  const parts = 1 << depth;
  const codes = new Float64Array(from.length);
  for (let i = 0; i < from.length; i += 1) {
    const pixel = from[i] ?? 0;
    codes[i] = ((pixel & 0xff) << 16) | (pixel & 0xff00) | ((pixel >>> 16) & 0xff);
  }
  /** For each pixel along a side: the one before it in `from`, and how far it lies to the next. */
  const along = (part: number): readonly [Int32Array, Float64Array] => {
    const [before, share] = [new Int32Array(sidePx), new Float64Array(sidePx)];
    for (let i = 0; i < sidePx; i += 1) {
      const at = min(sidePx - 1, max(0, (part * sidePx + i + 0.5) / parts - 0.5));
      before[i] = min(sidePx - 2, floor(at));
      share[i] = at - (before[i] ?? 0);
    }
    return [before, share];
  };
  const [lefts, us] = along(place[0]);
  const [tops, vs] = along(place[1]);
  const out = new Uint32Array(from.length);
  // Hot: a tile has 262,144 pixels.
  for (let row = 0; row < sidePx; row += 1) {
    const top = (tops[row] ?? 0) * sidePx;
    const v = vs[row] ?? 0;
    for (let column = 0; column < sidePx; column += 1) {
      const at = top + (lefts[column] ?? 0);
      const u = us[column] ?? 0;
      const [a, c] = [codes[at] ?? 0, codes[at + sidePx] ?? 0];
      const north = a + ((codes[at + 1] ?? 0) - a) * u;
      const south = c + ((codes[at + sidePx + 1] ?? 0) - c) * u;
      const code = round(north + (south - north) * v);
      out[row * sidePx + column] =
        (0xff000000 | ((code & 0xff) << 16) | (code & 0xff00) | (code >>> 16)) >>> 0;
    }
  }
  return out;
}

/** Gives every pixel without a height one: beside the ground that of the nearest, further away 0 m. */
export function fillHeights(pixels: Uint32Array, sidePx: number): void {
  const empty: number[] = [];
  for (let i = 0; i < pixels.length; i += 1) if (pixels[i] === 0) empty.push(i);
  let left: readonly number[] = empty;
  for (let ring = 0; ring < SPREAD; ring += 1) {
    const found: [number, number][] = [];
    const none: number[] = [];
    for (const i of left) {
      const beside = heightBeside(pixels, i, sidePx);
      if (beside === 0) none.push(i);
      else found.push([i, beside]);
    }
    for (const [i, height] of found) pixels[i] = height;
    left = none;
  }
  for (const i of left) pixels[i] = SEA_LEVEL;
}
