//! One tile of a coarser level from the four tiles below it (M2 plan 3.1, 4.12).
//!
//! Owns: `reduce_u16` for heights and `reduce_max_u8` for steps of 0.25 m, and the choice of base and
//! shift of the new tile.
//! Does not own: which tiles lie below which (the builder, the import), or a tile's encoding.
//! Runs in: the pack builder and the patch import, through the kernel module; native tests.
//!
//! UNITS: a height is `base + (q << shift)` centimetres; `NO_DATA` is no height.
//! DETERMINISM: integers only. A mean is rounded half up, also below zero; a maximum is rounded up to
//! the step of the new tile, so no height below it is ever above it. The TypeScript twin is
//! `terrain/src/kernels/ts/pyramid.ts`.

/// A cell of 16 bits without a height.
pub const NO_DATA_U16: u16 = 0xFFFF;
/// A cell of 8 bits without a value.
pub const NO_DATA_U8: u8 = 0xFF;
/// The largest shift: 10,000 m of relief in one tile need 4.
pub const MAX_SHIFT: u32 = 4;
/// Heights that a tile may start at, in centimetres.
pub const MIN_BASE: i32 = -100_000;
/// The highest base, in centimetres.
pub const MAX_BASE: i32 = 900_000;

/// How four cells become one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rule {
    /// The mean of the cells that have a height.
    Mean,
    /// The highest of them.
    Max,
}

/// A tile of heights below the new one.
#[derive(Clone, Copy)]
pub struct Child<'a> {
    /// `cols` x `cols` cells, row 0 south.
    pub cells: &'a [u16],
    /// Centimetres of the value 0.
    pub base: i32,
    /// Binary logarithm of the centimetres in one step.
    pub shift: u32,
}

/// What the header entry of the new tile says.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Reduced {
    /// Centimetres of the value 0; 0 for a tile without any height.
    pub base: i32,
    /// Binary logarithm of the centimetres in one step.
    pub shift: u32,
    /// Smallest value of a cell; the no-data code when no cell has one.
    pub min_q: u32,
    /// Largest value of a cell; the no-data code when no cell has one.
    pub max_q: u32,
    /// Cells that have a value.
    pub valid: u32,
}

/// The height of the new cell over the four cells of `child` from `at` on, if any of them has one.
fn height(child: &Child, at: usize, cols: usize, rule: Rule) -> Option<i32> {
    let mut sum = 0i32;
    let mut count = 0i32;
    let mut most = i32::MIN;
    for i in [at, at + 1, at + cols, at + cols + 1] {
        let q = child.cells[i];
        if q != NO_DATA_U16 {
            // Below 100,000 + (65,534 << 4) cm in size, so four of them are far from the end of i32.
            let cm = child.base + (i32::from(q) << child.shift);
            sum += cm;
            count += 1;
            most = most.max(cm);
        }
    }
    match (count, rule) {
        (0, _) => None,
        (_, Rule::Mean) => Some((2 * sum + count).div_euclid(2 * count)),
        (_, Rule::Max) => Some(most),
    }
}

/// One pass over the cells of the new tile, south-west child first. Without `out` it finds the lowest
/// and the highest height; with it, the base and the shift that follow from them, it writes the values
/// and counts them.
///
/// Not inlined: the two passes share one copy of the code, which keeps the module small.
#[inline(never)]
fn pass(
    children: &[Option<Child>; 4],
    cols: usize,
    rule: Rule,
    made: &mut Reduced,
    mut out: Option<&mut [u16]>,
) -> (i32, i32) {
    let half = cols / 2;
    let (mut low, mut high) = (i32::MAX, i32::MIN);
    for (c, child) in children.iter().enumerate() {
        let corner = (c / 2) * half * cols + (c % 2) * half;
        for y in 0..half {
            for x in 0..half {
                let cm = child
                    .as_ref()
                    .and_then(|child| height(child, 2 * (y * cols + x), cols, rule));
                match (&mut out, cm) {
                    (None, None) => {}
                    (None, Some(cm)) => {
                        low = low.min(cm);
                        high = high.max(cm);
                    }
                    (Some(out), None) => out[corner + y * cols + x] = NO_DATA_U16,
                    (Some(out), Some(cm)) => {
                        let step = 1 << made.shift;
                        let round = if rule == Rule::Max { step - 1 } else { step >> 1 };
                        let q = ((cm - made.base + round) >> made.shift) as u32;
                        made.min_q = made.min_q.min(q);
                        made.max_q = made.max_q.max(q);
                        made.valid += 1;
                        out[corner + y * cols + x] = q as u16;
                    }
                }
            }
        }
    }
    (low, high)
}

/// Fills `out` from `children`, in the order south-west, south-east, north-west, north-east; `None` is a
/// tile without any height. Every tile is `cols` x `cols` cells and `cols` is even.
///
/// Cost: O(cells), in two passes: the first finds the base and the shift.
pub fn reduce_u16(children: &[Option<Child>; 4], cols: usize, rule: Rule, out: &mut [u16]) -> Reduced {
    let empty = u32::from(NO_DATA_U16);
    let mut made = Reduced {
        base: 0,
        shift: 0,
        min_q: empty,
        max_q: 0,
        valid: 0,
    };
    let (low, high) = pass(children, cols, rule, &mut made, None);
    if low > high {
        out.fill(NO_DATA_U16);
        made.max_q = empty;
        return made;
    }
    made.base = low;
    while (high - low + (1 << made.shift) - 1) >> made.shift >= i32::from(NO_DATA_U16) {
        made.shift += 1;
    }
    pass(children, cols, rule, &mut made, Some(out));
    made
}

/// As `reduce_u16` with the rule `Max`, for cells of 8 bits, which have one step and no base.
pub fn reduce_max_u8(children: &[Option<&[u8]>; 4], cols: usize, out: &mut [u8]) -> Reduced {
    let half = cols / 2;
    let empty = u32::from(NO_DATA_U8);
    let mut made = Reduced {
        base: 0,
        shift: 0,
        min_q: empty,
        max_q: 0,
        valid: 0,
    };
    for (c, child) in children.iter().enumerate() {
        let corner = (c / 2) * half * cols + (c % 2) * half;
        for y in 0..half {
            for x in 0..half {
                let at = 2 * (y * cols + x);
                let most = child.and_then(|cells| {
                    [at, at + 1, at + cols, at + cols + 1]
                        .into_iter()
                        .map(|i| cells[i])
                        .filter(|&q| q != NO_DATA_U8)
                        .max()
                });
                out[corner + y * cols + x] = most.unwrap_or(NO_DATA_U8);
                if let Some(q) = most {
                    made.min_q = made.min_q.min(q.into());
                    made.max_q = made.max_q.max(q.into());
                    made.valid += 1;
                }
            }
        }
    }
    if made.valid == 0 {
        made.max_q = empty;
    }
    made
}
