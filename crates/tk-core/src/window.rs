//! The window of a viewshed: the heights around an observer as one block of cells (M2 plan 3.6, 4.10).
//!
//! Owns: `build_row`, which copies a row from the tiles; `tile_rank`, what the rank map holds.
//! Does not own: the walk over the window (`viewshed_r2.rs`); where tiles and window lie (`kernels-wasm`).
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-BLOCK-V1): what blocks a line is as in `tile_cursor.rs`.
//! ASSUMPTION(TER-CURV-V1): with curvature each cell is lowered by the drop at its distance from the
//! observer, rounded to 1 mm.
//!
//! UNITS: millimetres; heights above the ground in quarter metres.
//! DETERMINISM: integers only, every product below 2^53, so the TypeScript twin
//! `terrain/src/kernels/ts/window.ts` has the same values in doubles.

use crate::pyramid::{MAX_BASE, MAX_SHIFT, MIN_BASE, NO_DATA_U8, NO_DATA_U16};
use crate::tile_cursor::{Cells, GroundTile, OBJECT_MM, ObjectLayer, TILE_LOG2, Tiles};

/// What a window holds where a height is not known.
pub const NO_HEIGHT: i32 = i32::MIN;

/// 7 R in millimetres: the drop at the distance d is 3 d^2 / this (`curvature.ts` has twice both).
const HALF_DENOMINATOR: i64 = 44_646_959_000;

/// Where a window lies. The observer is inside it.
#[derive(Clone, Copy, Debug)]
pub struct Place {
    /// Cells of the frame from west to east.
    pub frame_cols: u32,
    /// First column and row of the window on the frame.
    pub first: (i32, i32),
    /// Columns and rows of the window.
    pub size: (i32, i32),
    /// Column and row of the observer on the frame.
    pub observer: (i32, i32),
    /// Side of a cell.
    pub cell_mm: u32,
    /// Whether the earth is curved.
    pub is_curved: bool,
}

impl Place {
    /// Where the window holds a cell of the frame that lies in it.
    #[inline(always)]
    pub fn cell(&self, col: i32, row: i32) -> usize {
        ((row - self.first.1) * self.size.0 + col - self.first.0) as usize
    }
}

/// Where the ground under a cell goes.
pub enum Ground<'a, T> {
    /// The object height that the blocking height includes; the ground is what is left.
    Objects(&'a mut [u8]),
    /// The ground itself, from these tiles: the blocking heights are the highest of each cell.
    Own(&'a mut [i32], T),
}

/// The drop at the distance of a cell, carried from column to column without dividing.
struct Drop {
    mm: i64,
    rest: i64,
    /// What the next step adds, and what each step adds to that; both as quotient and remainder.
    step: (i64, i64),
    growth: (i64, i64),
}

fn divided(n: i64) -> (i64, i64) {
    (n.div_euclid(HALF_DENOMINATOR), n.rem_euclid(HALF_DENOMINATOR))
}

impl Drop {
    fn new(dx: i64, dy: i64, cell_mm: u32) -> Self {
        let square = i64::from(cell_mm) * i64::from(cell_mm);
        let (mm, rest) = divided(3 * square * (dx * dx + dy * dy) + HALF_DENOMINATOR / 2);
        Self {
            mm,
            rest,
            step: divided(3 * square * (2 * dx + 1)),
            growth: divided(6 * square),
        }
    }

    /// The drop here; goes on to the next column.
    #[inline(always)]
    fn take(&mut self) -> i32 {
        let here = self.mm as i32;
        self.mm += self.step.0;
        self.rest += self.step.1;
        if self.rest >= HALF_DENOMINATOR {
            self.rest -= HALF_DENOMINATOR;
            self.mm += 1;
        }
        self.step.0 += self.growth.0;
        self.step.1 += self.growth.1;
        if self.step.1 >= HALF_DENOMINATOR {
            self.step.1 -= HALF_DENOMINATOR;
            self.step.0 += 1;
        }
        here
    }
}

fn ground_mm(tile: &GroundTile, q: u16) -> i32 {
    if q == NO_DATA_U16 {
        NO_HEIGHT
    } else {
        10 * (tile.base + (i32::from(q) << tile.shift))
    }
}

/// Writes the ground of `out.len()` cells from `cell` on.
fn copy_ground(tile: &GroundTile, cell: usize, out: &mut [i32]) -> Option<()> {
    // Heights in this range cannot leave `i32`, whatever the cells hold.
    if !(MIN_BASE..=MAX_BASE).contains(&tile.base) || tile.shift > MAX_SHIFT {
        return None;
    }
    match tile.cells {
        Cells::Each(cells) => {
            for (to, &q) in out.iter_mut().zip(cells.get(cell..)?) {
                *to = ground_mm(tile, q);
            }
        }
        Cells::All(q) => out.fill(ground_mm(tile, q)),
    }
    Some(())
}

fn lower(place: &Place, row: i32, heights: &mut [i32]) {
    let dx = i64::from(place.first.0) - i64::from(place.observer.0);
    let dy = i64::from(row) - i64::from(place.observer.1);
    let mut drop = Drop::new(dx, dy, place.cell_mm);
    for height in heights {
        let mm = drop.take();
        if *height != NO_HEIGHT {
            *height -= mm;
        }
    }
}

/// Writes the row `row` of the frame, as far as the window goes: what blocks a line into `blocking`, and
/// the ground as `ground` says. `None` when a tile is not pinned.
pub fn build_row<'t, T: Tiles<'t>>(
    tiles: &T,
    place: &Place,
    row: i32,
    blocking: &mut [i32],
    ground: &mut Ground<'_, T>,
) -> Option<()> {
    let within = (1 << TILE_LOG2) - 1;
    let tile_cols = place.frame_cols.div_ceil(1 << TILE_LOG2);
    let mut at = 0;
    while at < blocking.len() {
        let col = place.first.0 as u32 + at as u32;
        let end = blocking
            .len()
            .min(at + (1 << TILE_LOG2) - (col & within) as usize);
        let tile = (row as u32 >> TILE_LOG2) * tile_cols + (col >> TILE_LOG2);
        let cell = (((row as u32 & within) << TILE_LOG2) + (col & within)) as usize;
        let span = &mut blocking[at..end];
        copy_ground(&tiles.ground(tile)?, cell, span)?;
        let objects = |layer| {
            if tiles.has(layer) {
                tiles.objects(layer, tile).map(Some)
            } else {
                Some(None)
            }
        };
        let surface = objects(ObjectLayer::Surface)?;
        let canopy = objects(ObjectLayer::Canopy)?;
        if surface.is_none()
            && let Ground::Objects(out) = ground
        {
            out[at..end].fill(0);
        }
        for (i, height) in span.iter_mut().enumerate() {
            let Some(surface) = &surface else { break };
            let above = surface.cells.at(cell + i);
            let trees = canopy.as_ref().map_or(0, |tile| tile.cells.at(cell + i));
            if above == NO_DATA_U8 || trees == NO_DATA_U8 {
                *height = NO_HEIGHT;
            }
            let object = if *height == NO_HEIGHT || trees != 0 {
                0
            } else {
                above
            };
            *height += OBJECT_MM * i32::from(object);
            if let Ground::Objects(out) = ground {
                out[at + i] = object;
            }
        }
        if let Ground::Own(out, from) = ground {
            copy_ground(&from.ground(tile)?, cell, &mut out[at..end])?;
        }
        at = end;
    }
    if place.is_curved {
        lower(place, row, blocking);
        if let Ground::Own(out, _) = ground {
            lower(place, row, out);
        }
    }
    Some(())
}

/// Largest source rank of the layers of tile `index`. `None` when a tile is not pinned.
pub fn tile_rank<'t, T: Tiles<'t>>(tiles: &T, index: u32) -> Option<u8> {
    let mut rank = tiles.ground(index)?.rank;
    for layer in [ObjectLayer::Surface, ObjectLayer::Canopy] {
        if tiles.has(layer) {
            rank = rank.max(tiles.objects(layer, index)?.rank);
        }
    }
    Some(rank)
}
