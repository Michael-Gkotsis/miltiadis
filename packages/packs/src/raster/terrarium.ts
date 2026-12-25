/**
 * The Terrarium encoding of the display elevation: a height as three bytes (M1 plan 3.5).
 *
 * @remarks
 * Owns: `encodeTerrarium` and the value of a cell without data.
 * Does not own: warping the raster (`dem-tiler.ts`) or the PNG (`png.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * INVARIANT: these bytes are a picture for hillshade. No code reads a height from them; analysis reads
 * the grid store (M1 plan 3.5).
 *
 * UNITS: a height in metres becomes `q`, its number of steps of `1/demStepInv` m, and then
 * `t = q * (256 / demStepInv) + 8388608`; red, green and blue are bytes 2, 1 and 0 of `t`.
 * A reader gets back `R * 256 + G + B / 256 - 32768` metres.
 *
 * DETERMINISM: one rounding (halves upwards), then integers. Test: `../raster.test.ts`.
 */
import { DEM_NO_DATA } from '../steps/dem-utm.ts';

/** 32,768 m in the units of `t`. */
const OFFSET = 32_768 * 256;

/** The largest `t` of three bytes. */
const MOST = 0xff_ff_ff;

/**
 * Writes the three bytes of every height of `heights` into `rgb`. A cell without data is filled with
 * 0 m, for display only; a height outside the range of the encoding is cut to it. `demStepInv` is a
 * power of two from 1 to 256, which the build configuration holds it to.
 */
export function encodeTerrarium(heights: Float32Array, demStepInv: number, rgb: Uint8Array): void {
  const step = 256 / demStepInv;
  for (let i = 0; i < heights.length; i += 1) {
    // SAFETY: `i` is below the length, so `?? 0` never applies.
    const h = heights[i] ?? 0;
    const metres = h === DEM_NO_DATA || Number.isNaN(h) ? 0 : h;
    const t = Math.min(MOST, Math.max(0, Math.round(metres * demStepInv) * step + OFFSET));
    rgb[3 * i] = t >> 16;
    rgb[3 * i + 1] = (t >> 8) & 255;
    rgb[3 * i + 2] = t & 255;
  }
}
