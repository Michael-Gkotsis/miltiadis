//! By how many observers each cell of an area is seen: the classes of several viewsheds, counted together
//! (M5 plan 4.8, brought forward to M2 as T63).
//!
//! Owns: the word of a counted cell; `add_row`, which adds one row of one viewshed to it.
//! Does not own: the class of a texel (`classify.rs`); which viewsheds are counted and where they lie.
//! Runs in: the kernel module and native tests.
//!
//! DETERMINISM: sums of whole numbers, so neither the order of the observers nor that of the rows can change
//! an answer; the TypeScript twin is `terrain/src/kernels/ts/exposure.ts`.

use crate::classify;

/// Most observers of one count: every count then fits its byte.
pub const MAX_VIEWS: usize = 64;

/// The part of a viewshed that lies in one row of the area.
#[derive(Clone, Copy, Debug)]
pub struct ViewRow<'a> {
    /// The texels of the row, all of them.
    pub texels: &'a [u32],
    /// The column of the area in which the first texel lies; below 0 when it lies west of the area.
    pub col: i32,
}

/// What a cell of `class` adds to its word: 1 to the byte of the seen, the uncertain, the hidden or the
/// unknown, from the lowest byte up. A cell that was not asked for adds nothing.
const fn one_of(class: u8) -> u32 {
    match class {
        classify::SEEN => 1,
        classify::MARGINAL_SEEN | classify::MARGINAL_HIDDEN => 1 << 8,
        classify::HIDDEN => 1 << 16,
        classify::UNKNOWN => 1 << 24,
        _ => 0,
    }
}

/// Adds a viewshed's part of one row to the words of that row, for a target `target_mm` above the ground.
/// Gives how many cells both have. At most `MAX_VIEWS` viewsheds may be added to a row.
pub fn add_row(view: ViewRow<'_>, target_mm: i32, margins: &[u32; 16], to: &mut [u32]) -> usize {
    let west = usize::try_from(view.col).unwrap_or(0);
    let beyond = usize::try_from(-i64::from(view.col)).unwrap_or(0);
    let texels = view.texels.get(beyond..).unwrap_or_default();
    let cells = to.get_mut(west..).unwrap_or_default();
    let shared = texels.len().min(cells.len());
    for (cell, &texel) in cells.iter_mut().zip(texels) {
        // Cannot overflow: no byte gets more than `MAX_VIEWS`.
        *cell = cell.wrapping_add(one_of(classify::class_of(texel, target_mm, margins)));
    }
    shared
}
