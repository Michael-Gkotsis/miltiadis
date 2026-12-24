//! The predictors of a grid file: a tile as differences, which DEFLATE packs far better (M2 plan 3.2).
//!
//! Owns: the gradient predictor, forward and back, for 16-bit and 8-bit cells, and the split of
//! 16-bit residuals into low and high bytes.
//! Does not own: compression (`inflate.rs`; the host's zlib) or the choice of a predictor (the builder).
//! Runs in: every terrain worker on one pool slot; the builder and the import; native tests.
//!
//! A cell is predicted as `left + up - up_left`, with 0 for a neighbour outside the tile. The residual
//! `q - prediction` wraps at the cell width and is stored in zigzag order (0, -1, 1, -2, ...), so small
//! differences of either sign are small numbers.
//!
//! INVARIANT: slices only, so every read and write is bounded. `cells.len()` is a multiple of `cols`.
//! DETERMINISM: every addition wraps, in Rust and in the TypeScript twin `terrain/src/kernels/ts/predictor.ts`.
//! PERF: `left - up_left` summed along a row is the difference to the row below it, so each row
//! needs one running sum.
//! Bench: terrain.tile.decode-u16

/// Undoes the gradient predictor in place: `cells` holds residuals and then the tile.
///
/// Cost: O(cells).
pub fn ungradient_u16(cells: &mut [u16], cols: usize) {
    if cols == 0 {
        return;
    }
    let mut done: &mut [u16] = &mut [];
    for row in cells.chunks_exact_mut(cols) {
        let mut sum = 0u16;
        for (x, cell) in row.iter_mut().enumerate() {
            let z = *cell;
            sum = sum.wrapping_add((z >> 1) ^ (z & 1).wrapping_neg());
            *cell = sum.wrapping_add(done.get(x).copied().unwrap_or(0));
        }
        done = row;
    }
}

/// As `ungradient_u16`, for cells of 8 bits.
pub fn ungradient_u8(cells: &mut [u8], cols: usize) {
    if cols == 0 {
        return;
    }
    let mut done: &mut [u8] = &mut [];
    for row in cells.chunks_exact_mut(cols) {
        let mut sum = 0u8;
        for (x, cell) in row.iter_mut().enumerate() {
            let z = *cell;
            sum = sum.wrapping_add((z >> 1) ^ (z & 1).wrapping_neg());
            *cell = sum.wrapping_add(done.get(x).copied().unwrap_or(0));
        }
        done = row;
    }
}

/// Puts residuals together from `planes`: all low bytes, then all high bytes. `planes` has two bytes
/// for each cell.
pub fn join_planes(planes: &[u8], cells: &mut [u16]) {
    let (low, high) = planes.split_at(planes.len() / 2);
    for ((cell, &l), &h) in cells.iter_mut().zip(low).zip(high) {
        *cell = u16::from_le_bytes([l, h]);
    }
}

/// The residual of the cell at `at` in zigzag order.
fn residual_u16(cells: &[u16], cols: usize, at: usize) -> u16 {
    let has_left = !at.is_multiple_of(cols);
    let up = if at >= cols { cells[at - cols] } else { 0 };
    let left = if has_left { cells[at - 1] } else { 0 };
    let corner = if has_left && at >= cols {
        cells[at - cols - 1]
    } else {
        0
    };
    let d = cells[at].wrapping_sub(left).wrapping_sub(up).wrapping_add(corner);
    (d << 1) ^ (d >> 15).wrapping_neg()
}

/// Writes the residuals of `cells` to `out`: cell by cell, or all low bytes and then all high bytes
/// when `split`. `out` has two bytes for each cell.
///
/// Cost: O(cells). Used when a file is written, never while someone waits.
pub fn gradient_u16(cells: &[u16], cols: usize, split: bool, out: &mut [u8]) {
    if cols == 0 {
        return;
    }
    let count = cells.len();
    for at in 0..count {
        let [low, high] = residual_u16(cells, cols, at).to_le_bytes();
        let (to_low, to_high) = if split {
            (at, count + at)
        } else {
            (2 * at, 2 * at + 1)
        };
        out[to_low] = low;
        out[to_high] = high;
    }
}

/// As `gradient_u16`, for cells of 8 bits, which have nothing to split.
pub fn gradient_u8(cells: &[u8], cols: usize, out: &mut [u8]) {
    if cols == 0 {
        return;
    }
    for at in 0..cells.len() {
        let has_left = !at.is_multiple_of(cols);
        let up = if at >= cols { cells[at - cols] } else { 0 };
        let left = if has_left { cells[at - 1] } else { 0 };
        let corner = if has_left && at >= cols {
            cells[at - cols - 1]
        } else {
            0
        };
        let d = cells[at].wrapping_sub(left).wrapping_sub(up).wrapping_add(corner);
        out[at] = (d << 1) ^ (d >> 7).wrapping_neg();
    }
}
