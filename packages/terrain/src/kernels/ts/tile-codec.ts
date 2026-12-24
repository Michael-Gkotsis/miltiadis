/**
 * Decoding and filtering one tile of a grid file without the kernel module: the TypeScript twins of
 * `tk_tile_decode` and `tk_tile_filter` (M2 plan 4.12).
 *
 * @remarks
 * Owns: how predictor and compressor follow each other.
 * Does not own: the parts (`inflate.ts`, `predictor.ts`, `crc32.ts`); compressing, which the host does
 * on the filtered bytes; the shared memory: these functions take arrays.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the same bytes as the kernel. Test: `tile-codec.parity.test.ts`.
 */
import { inflateTs } from './inflate.ts';
import {
  gradientTs,
  joinPlanesTs,
  splitPlanesTs,
  ungradientTs,
  type TileCells,
} from './predictor.ts';

/** What the low half of a codec byte says. */
export const PREDICTOR = { none: 0, gradient: 1, gradientSplit: 2 } as const;

/** What the high half of a codec byte says. */
export const COMPRESSOR = { stored: 0, deflate: 1 } as const;

/** Unpacks `payload` into `bytes`, which it must fill. */
function unpack(payload: Uint8Array, compressor: number, bytes: Uint8Array): boolean {
  if (compressor === COMPRESSOR.deflate) return inflateTs(payload, bytes);
  if (compressor !== COMPRESSOR.stored || payload.length !== bytes.length) return false;
  bytes.set(payload);
  return true;
}

/** The bytes of `cells`. */
const bytesOf = (cells: TileCells): Uint8Array =>
  new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);

/** Decodes `payload` into `cells`; false for a damaged payload or a codec that does not exist. */
export function decodeTileTs(
  payload: Uint8Array,
  codec: number,
  cells: TileCells,
  cols: number,
): boolean {
  const predictor = codec & 15;
  const compressor = codec >> 4;
  if (predictor === PREDICTOR.gradientSplit) {
    if (!(cells instanceof Uint16Array)) return false;
    const planes = new Uint8Array(cells.byteLength);
    if (!unpack(payload, compressor, planes)) return false;
    joinPlanesTs(planes, cells);
    ungradientTs(cells, cols);
    return true;
  }
  if (predictor > PREDICTOR.gradientSplit || !unpack(payload, compressor, bytesOf(cells))) {
    return false;
  }
  if (predictor === PREDICTOR.gradient) ungradientTs(cells, cols);
  return true;
}

/** The bytes of `cells` after `predictor`, ready to compress. */
export function filterTileTs(cells: TileCells, predictor: number, cols: number): Uint8Array {
  if (predictor === PREDICTOR.none) return bytesOf(cells).slice();
  const residuals = gradientTs(cells, cols);
  return predictor === PREDICTOR.gradientSplit && residuals instanceof Uint16Array
    ? splitPlanesTs(residuals)
    : bytesOf(residuals);
}

/** Whether `codec` is one that a tile with cells of `cellBytes` may have. */
export const isCodecOf = (codec: number, cellBytes: number): boolean =>
  codec >>> 4 <= COMPRESSOR.deflate &&
  (codec & 15) <= (cellBytes === 2 ? PREDICTOR.gradientSplit : PREDICTOR.gradient);
