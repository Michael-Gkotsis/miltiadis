/**
 * The predictors of a grid file: the TypeScript twin of `crates/tk-core/src/predictor.rs`, which
 * explains them (M2 plan 3.2).
 *
 * @remarks
 * Owns: the gradient predictor, forward and back, for cells of 8 and 16 bits, and the split of 16-bit
 * residuals into low and high bytes.
 * Does not own: compression (`inflate.ts`; the host's zlib).
 * Runs in: every runtime that runs kernels, when the module is not used. No DOM, no Node imports.
 *
 * DETERMINISM: every result is cut to the cell width by its mask or by the array that takes it, as the
 * wrapping additions of the kernel do. Test: `tile-codec.parity.test.ts`.
 */

/** Cells of a tile, 16 or 8 bits wide. */
export type TileCells = Uint16Array | Uint8Array;

/** Undoes the gradient predictor in place: `cells` holds residuals and then the tile. */
export function ungradientTs(cells: TileCells, cols: number): void {
  for (let row = 0; row < cells.length; row += cols) {
    let sum = 0;
    for (let at = row; at < row + cols; at += 1) {
      const z = cells[at] ?? 0;
      sum += (z >> 1) ^ -(z & 1);
      cells[at] = sum + (cells[at - cols] ?? 0);
    }
  }
}

/** Puts 16-bit residuals together from `planes`: all low bytes, then all high bytes. */
export function joinPlanesTs(planes: Uint8Array, cells: Uint16Array): void {
  for (let i = 0; i < cells.length; i += 1) {
    cells[i] = (planes[i] ?? 0) | ((planes[cells.length + i] ?? 0) << 8);
  }
}

/** The residuals of `cells`, in zigzag order and the width of the cells. */
export function gradientTs(cells: TileCells, cols: number): TileCells {
  const residuals = cells.slice();
  const sign = cells.BYTES_PER_ELEMENT * 8 - 1;
  const mask = (2 << sign) - 1;
  for (let at = 0; at < cells.length; at += 1) {
    const hasLeft = at % cols !== 0;
    const left = hasLeft ? (cells[at - 1] ?? 0) : 0;
    const corner = hasLeft ? (cells[at - cols - 1] ?? 0) : 0;
    const d = ((cells[at] ?? 0) - left - (cells[at - cols] ?? 0) + corner) & mask;
    residuals[at] = (d << 1) ^ -(d >> sign);
  }
  return residuals;
}

/** 16-bit residuals as all low bytes and then all high bytes. */
export function splitPlanesTs(cells: Uint16Array): Uint8Array {
  const planes = new Uint8Array(cells.length * 2);
  for (const [i, cell] of cells.entries()) {
    planes[i] = cell;
    planes[cells.length + i] = cell >> 8;
  }
  return planes;
}
