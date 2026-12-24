//! The height at any point, and along a line (M2 plan 4.13).
//!
//! Owns: `sample`, the ground at a point and what stands there; `station`, the points of a profile.
//! Does not own: where tiles lie (`kernels-wasm`), reading them (`tile_cursor.rs`).
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-SAMPLE-V1): the ground is the bilinear surface through the heights at the centres of the
//! cells; beyond the outermost centres it goes on level. What stands on it is that of the cell.
//!
//! UNITS: millimetres, points from the south-west corner of the frame.
//! DETERMINISM: integers only; every product fits 53 bits, so the TypeScript twin
//! `terrain/src/kernels/ts/sample.ts` has the same values in doubles.

use crate::tile_cursor::Heights;

/// The ground is not known: `ground_mm` is 0.
pub const NO_GROUND: u8 = 1;
/// What stands there is not known: `object_mm` is 0.
pub const NO_OBJECT: u8 = 2;

/// Where the cells lie.
#[derive(Clone, Copy, Debug)]
pub struct Grid {
    /// Columns and rows.
    pub size: (i32, i32),
    /// Side of a cell.
    pub cell_mm: i64,
}

/// What is at a point.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Sample {
    /// Height of the ground, rounded half up.
    pub ground_mm: i32,
    /// Height above the ground of what stands there.
    pub object_mm: i32,
    /// `NO_GROUND` and `NO_OBJECT`.
    pub flags: u8,
    /// Largest source rank of what was read.
    pub rank: u8,
}

/// The two cells beside a coordinate, and the weight of the second in half cells of a millimetre.
fn beside(mm: i64, cell_mm: i64, count: i32) -> ([i32; 2], i64) {
    // Twice the distance to the first centre, so that it is whole for a cell of an odd size.
    let from = 2 * mm - cell_mm;
    let first = from.div_euclid(2 * cell_mm) as i32;
    let on = |cell: i32| cell.clamp(0, count - 1);
    ([on(first), on(first + 1)], from.rem_euclid(2 * cell_mm))
}

/// The mean of `a` and `b` with the weights `side - w` and `w`, as quotient and remainder of `side`.
fn mix(a: i64, b: i64, w: i64, side: i64) -> (i64, i64) {
    let sum = a * (side - w) + b * w;
    (sum.div_euclid(side), sum.rem_euclid(side))
}

/// What is at the point `at`, which lies on the frame.
pub fn sample<H: Heights>(heights: &mut H, grid: &Grid, at: (i64, i64)) -> Sample {
    let side = 2 * grid.cell_mm;
    let (cols, x) = beside(at.0, grid.cell_mm, grid.size.0);
    let (rows, y) = beside(at.1, grid.cell_mm, grid.size.1);
    let mut found = Sample::default();
    // A corner without weight says nothing, so it may be unknown.
    let mut corner = |i: usize, j: usize| {
        if (i == 1 && x == 0) || (j == 1 && y == 0) {
            return Some(0);
        }
        heights.ground_mm(i, cols[i], rows[j]).map(i64::from)
    };
    let four = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
    if let [Some(sw), Some(se), Some(nw), Some(ne)] = four {
        // The mean over both directions has the denominator side^2. Taken apart like this, no part of it
        // leaves 53 bits: the quotients carry the height, the remainders are below `side`.
        let (south, south_rest) = mix(sw, se, x, side);
        let (north, north_rest) = mix(nw, ne, x, side);
        let (whole, rest) = mix(south, north, y, side);
        let small = rest * side + south_rest * (side - y) + north_rest * y + side * side / 2;
        found.ground_mm = (whole + small.div_euclid(side * side)) as i32;
    } else {
        found.flags |= NO_GROUND;
    }
    let col = (at.0 / grid.cell_mm).min(i64::from(grid.size.0 - 1)) as i32;
    let row = (at.1 / grid.cell_mm).min(i64::from(grid.size.1 - 1)) as i32;
    // The cell of the point is one of the four, so its lane is in the right tile already.
    let lane = usize::from(col != cols[0]);
    let under = heights.ground_mm(lane, col, row);
    if let (Some(top), Some(under)) = (heights.blocking_mm(lane, col, row), under) {
        found.object_mm = top - under;
    } else {
        found.flags |= NO_OBJECT;
    }
    found.rank = heights.take_rank();
    found
}

/// Point `i` of the `count` at equal distances from `a` to `b`, both included.
pub fn station(a: (i32, i32), b: (i32, i32), i: u32, count: u32) -> (i64, i64) {
    let on = |a: i32, b: i32| {
        let (a, b) = (i64::from(a), i64::from(b));
        a + ((b - a) * i64::from(i)).div_euclid(i64::from(count) - 1)
    };
    (on(a.0, b.0), on(a.1, b.1))
}
