//! One tile of a finer level from the coarser tiles under it, for places where the finer level holds no
//! data (M2 plan 3.1, 4.12; `TER-LEVEL-V1`).
//!
//! Owns: `heights`, bilinear between the centres of the coarse cells, and `nearest_u8`.
//! Does not own: which coarse tiles lie under a tile (the tile cache), or the choice of the level.
//! Runs in: terrain workers, through the kernel module; native tests.
//!
//! UNITS: a height is `base + (q << shift)` centimetres. Positions count from the south-west cell of
//! the first source tile. `f` is the number of fine cells along a coarse one, a power of two.
//! DETERMINISM: integers only. The weights have the denominator `2f`, so the result is exact before
//! its one rounding, half up. The TypeScript twin is `terrain/src/kernels/ts/upsample.ts`.

use crate::pyramid::{NO_DATA_U8, NO_DATA_U16, Reduced};

/// The most levels between a tile and its source.
pub const MAX_STEPS: u32 = 8;

/// A coarse tile.
#[derive(Clone, Copy)]
pub enum Source<'a, T> {
    /// No cell of it has a value.
    Empty,
    /// Every cell has this height, or this value for cells of 8 bits.
    Constant(i32),
    /// `cols` x `cols` cells, the height of the value 0 and the shift.
    Cells(&'a [T], i32, u32),
}

/// Where the new tile lies over its sources, which are south-west, south-east, north-west, north-east.
#[derive(Clone, Copy)]
pub struct Place {
    /// Cells of a row of every tile.
    pub cols: usize,
    /// Binary logarithm of `f`, 1 to `MAX_STEPS`.
    pub steps: u32,
    /// Fine cells from the west edge of the first source to the new tile.
    pub col0: usize,
    /// Fine cells from its south edge.
    pub row0: usize,
    /// The last coarse column and row inside the frame; beyond them the edge goes on.
    pub last_col: usize,
    /// See `last_col`.
    pub last_row: usize,
}

fn coarse_height(sources: &[Source<u16>; 4], cols: usize, col: usize, row: usize) -> Option<i64> {
    match sources[(row / cols) * 2 + col / cols] {
        Source::Empty => None,
        Source::Constant(cm) => Some(cm.into()),
        Source::Cells(cells, base, shift) => {
            let q = cells[(row % cols) * cols + col % cols];
            (q != NO_DATA_U16).then(|| i64::from(base) + (i64::from(q) << shift))
        }
    }
}

/// The two coarse cells beside fine cell `c`, and the weight of the second in parts of `2f`.
fn beside(c: usize, steps: u32, last: usize) -> (usize, usize, i64) {
    let f = 1i64 << steps;
    let at = 2 * c as i64 + 1 - f;
    let low = at >> (steps + 1);
    let weight = at & (2 * f - 1);
    let inside = |i: i64| i.clamp(0, last as i64) as usize;
    (inside(low), inside(low + 1), weight)
}

/// One pass over the cells of the new tile. Without `out` it finds the lowest and the highest height;
/// with it, the base and the shift that follow from them, it writes the values and counts them.
///
/// Not inlined: the two passes share one copy of the code, which keeps the module small.
#[inline(never)]
fn pass(
    sources: &[Source<u16>; 4],
    at: &Place,
    made: &mut Reduced,
    mut out: Option<&mut [u16]>,
) -> (i32, i32) {
    let whole = 2i64 << at.steps;
    let square = 2 * at.steps + 2;
    let (mut low, mut high) = (i32::MAX, i32::MIN);
    for y in 0..at.cols {
        let (south, north, up) = beside(at.row0 + y, at.steps, at.last_row);
        // Many fine cells lie between the same two coarse columns, so those two are kept.
        let mut pair = (usize::MAX, None);
        for x in 0..at.cols {
            let (west, east, right) = beside(at.col0 + x, at.steps, at.last_col);
            let key = west * 2 + usize::from(east != west);
            if pair.0 != key {
                let [w, e] = [west, east].map(|col| {
                    let from = [south, north].map(|row| coarse_height(sources, at.cols, col, row));
                    from[0].zip(from[1]).map(|(s, n)| s * (whole - up) + n * up)
                });
                pair = (key, w.zip(e));
            }
            let cm = pair.1.map(|(w, e)| {
                let sum = w * (whole - right) + e * right;
                ((sum + (1 << (square - 1))) >> square) as i32
            });
            match (&mut out, cm) {
                (None, None) => {}
                (None, Some(cm)) => {
                    low = low.min(cm);
                    high = high.max(cm);
                }
                (Some(out), None) => out[y * at.cols + x] = NO_DATA_U16,
                (Some(out), Some(cm)) => {
                    let q = ((cm - made.base + ((1 << made.shift) >> 1)) >> made.shift) as u32;
                    made.min_q = made.min_q.min(q);
                    made.max_q = made.max_q.max(q);
                    made.valid += 1;
                    out[y * at.cols + x] = q as u16;
                }
            }
        }
    }
    (low, high)
}

/// Fills `out` with heights between those of `sources`. A cell has none when one of the coarse cells
/// that it lies between has none: a height is never made up beside a hole.
///
/// Cost: O(cells), in two passes: the first finds the base and the shift.
pub fn heights(sources: &[Source<u16>; 4], at: &Place, out: &mut [u16]) -> Reduced {
    let empty = u32::from(NO_DATA_U16);
    let mut made = Reduced {
        base: 0,
        shift: 0,
        min_q: empty,
        max_q: 0,
        valid: 0,
    };
    let (low, high) = pass(sources, at, &mut made, None);
    if low > high {
        out.fill(NO_DATA_U16);
        made.max_q = empty;
        return made;
    }
    made.base = low;
    while (high - low + (1 << made.shift) - 1) >> made.shift >= i32::from(NO_DATA_U16) {
        made.shift += 1;
    }
    pass(sources, at, &mut made, Some(out));
    made
}

/// Fills `out` with the value of the coarse cell that each fine cell lies in.
pub fn nearest_u8(sources: &[Source<u8>; 4], at: &Place, out: &mut [u8]) -> Reduced {
    let empty = u32::from(NO_DATA_U8);
    let mut made = Reduced {
        base: 0,
        shift: 0,
        min_q: empty,
        max_q: 0,
        valid: 0,
    };
    for (i, cell) in out.iter_mut().enumerate() {
        let col = ((at.col0 + i % at.cols) >> at.steps).min(at.last_col);
        let row = ((at.row0 + i / at.cols) >> at.steps).min(at.last_row);
        *cell = match sources[(row / at.cols) * 2 + col / at.cols] {
            Source::Empty => NO_DATA_U8,
            Source::Constant(q) => q as u8,
            Source::Cells(cells, ..) => cells[(row % at.cols) * at.cols + col % at.cols],
        };
        if *cell != NO_DATA_U8 {
            made.min_q = made.min_q.min((*cell).into());
            made.max_q = made.max_q.max((*cell).into());
            made.valid += 1;
        }
    }
    if made.valid == 0 {
        made.max_q = empty;
    }
    made
}
