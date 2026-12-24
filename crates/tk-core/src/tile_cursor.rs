//! Heights along a ray, read straight from the tiles of the pool (M2 plan 4.4).
//!
//! Owns: `Heights`, what every ray walk reads from; `Tiles`, the pinned tiles that a caller has; and
//! `TileCursor`, which joins the two and keeps the tile that each lane of a ray is in.
//! Does not own: the walk (`los.rs`); where a tile lies in memory (`kernels-wasm`).
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-BLOCK-V1): what blocks a line is the ground and, if the caller names a surface layer,
//! what stands on it; if it names a canopy layer too, only where no tree stands.
//!
//! UNITS: heights in millimetres; tiles hold centimetres, and quarter metres above the ground.
//! DETERMINISM: integers only. The TypeScript twin is `terrain/src/kernels/ts/tile-cursor.ts`.

use crate::pyramid::{MAX_BASE, MAX_SHIFT, MIN_BASE, NO_DATA_U8, NO_DATA_U16};

/// Binary logarithm of the cells on a side of a tile.
pub const TILE_LOG2: u32 = 9;
/// Cells of a tile.
pub const TILE_AREA: usize = 1 << (2 * TILE_LOG2);
/// Millimetres in one step of a height above the ground.
pub const OBJECT_MM: i32 = 250;
const NO_TILE: u32 = u32::MAX;

/// The cells of a tile, row 0 south.
#[derive(Clone, Copy)]
pub enum Cells<'a, T> {
    /// Every cell of its own.
    Each(&'a [T; TILE_AREA]),
    /// One value for all.
    All(T),
}

impl<T: Copy> Cells<'_, T> {
    #[inline(always)]
    pub(crate) fn at(&self, cell: usize) -> T {
        match self {
            Cells::Each(cells) => cells[cell % TILE_AREA],
            Cells::All(value) => *value,
        }
    }
}

/// A tile of ground heights.
#[derive(Clone, Copy)]
pub struct GroundTile<'a> {
    /// Its cells.
    pub cells: Cells<'a, u16>,
    /// Centimetres of the value 0.
    pub base: i32,
    /// Binary logarithm of the centimetres in one step.
    pub shift: u32,
    /// Place of its source by vertical error.
    pub rank: u8,
}

/// A tile of heights above the ground.
#[derive(Clone, Copy)]
pub struct ObjectTile<'a> {
    /// Its cells.
    pub cells: Cells<'a, u8>,
    /// Place of its source by vertical error.
    pub rank: u8,
}

/// The layers of heights above the ground.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ObjectLayer {
    /// Whatever stands there.
    Surface,
    /// Trees alone.
    Canopy,
}

/// The pinned tiles of a call, numbered row by row from the south-west.
pub trait Tiles<'a> {
    /// The ground of tile `index`; `None` when the caller did not pin it.
    fn ground(&self, index: u32) -> Option<GroundTile<'a>>;
    /// The same for a layer above the ground, which `has` said is there.
    fn objects(&self, layer: ObjectLayer, index: u32) -> Option<ObjectTile<'a>>;
    /// Whether the call names this layer.
    fn has(&self, layer: ObjectLayer) -> bool;
}

/// What a ray walk reads. A lane is one of the two cells beside the ray.
pub trait Heights {
    /// Height of the ground, in millimetres; `None` where it is not known.
    fn ground_mm(&mut self, lane: usize, col: i32, row: i32) -> Option<i32>;
    /// Height of what blocks a line, in millimetres; `None` where it is not known.
    fn blocking_mm(&mut self, lane: usize, col: i32, row: i32) -> Option<i32>;
    /// Largest source rank read since the last call.
    fn take_rank(&mut self) -> u8;
}

/// The tiles that one lane is in.
#[derive(Clone, Copy)]
struct Lane<'a> {
    tile: u32,
    ground: GroundTile<'a>,
    surface: Option<ObjectTile<'a>>,
    canopy: Option<ObjectTile<'a>>,
}

const EMPTY: Lane<'static> = Lane {
    tile: NO_TILE,
    ground: GroundTile {
        cells: Cells::All(NO_DATA_U16),
        base: 0,
        shift: 0,
        rank: 0,
    },
    surface: None,
    canopy: None,
};

/// Reads heights from tiles, looking a tile up only when a lane enters it.
pub struct TileCursor<'a, T: Tiles<'a>> {
    tiles: T,
    /// Tiles in a row of the frame.
    tile_cols: u32,
    lanes: [Lane<'a>; 2],
    rank: u8,
    /// Tiles looked up.
    pub switches: u32,
    /// Whether a tile was not pinned; what the walk gave is then worth nothing.
    pub is_missing: bool,
}

impl<'a, T: Tiles<'a>> TileCursor<'a, T> {
    /// A cursor on a frame of `cols` cells from west to east.
    pub fn new(tiles: T, cols: u32) -> Self {
        Self {
            tiles,
            tile_cols: cols.div_ceil(1 << TILE_LOG2),
            lanes: [EMPTY; 2],
            rank: 0,
            switches: 0,
            is_missing: false,
        }
    }

    fn look_up(&self, tile: u32) -> Option<Lane<'a>> {
        let ground = self.tiles.ground(tile)?;
        // Heights in this range cannot leave `i32`, whatever the cells hold.
        if !(MIN_BASE..=MAX_BASE).contains(&ground.base) || ground.shift > MAX_SHIFT {
            return None;
        }
        let objects = |layer| {
            if self.tiles.has(layer) {
                self.tiles.objects(layer, tile).map(Some)
            } else {
                Some(None)
            }
        };
        Some(Lane {
            tile,
            ground,
            surface: objects(ObjectLayer::Surface)?,
            canopy: objects(ObjectLayer::Canopy)?,
        })
    }

    #[cold]
    #[inline(never)]
    fn enter(&mut self, lane: usize, tile: u32) {
        self.switches += 1;
        let Some(found) = self.look_up(tile) else {
            self.is_missing = true;
            self.lanes[lane] = Lane { tile, ..EMPTY };
            return;
        };
        self.lanes[lane] = found;
    }

    /// The tile that `lane` is in and the number of the cell in it.
    #[inline(always)]
    fn at(&mut self, lane: usize, col: i32, row: i32) -> (&Lane<'a>, usize) {
        let (col, row) = (col as u32, row as u32);
        let tile = (row >> TILE_LOG2) * self.tile_cols + (col >> TILE_LOG2);
        if self.lanes[lane].tile != tile {
            self.enter(lane, tile);
        }
        let found = &self.lanes[lane];
        // A lane may still be in its tile from the ray before, whose rank was taken.
        self.rank = self.rank.max(found.ground.rank);
        for objects in [&found.surface, &found.canopy].into_iter().flatten() {
            self.rank = self.rank.max(objects.rank);
        }
        let within = (1 << TILE_LOG2) - 1;
        (found, (((row & within) << TILE_LOG2) + (col & within)) as usize)
    }
}

#[inline(always)]
fn ground_of(lane: &Lane, cell: usize) -> Option<i32> {
    let q = lane.ground.cells.at(cell);
    if q == NO_DATA_U16 {
        return None;
    }
    Some(10 * (lane.ground.base + (i32::from(q) << lane.ground.shift)))
}

impl<'a, T: Tiles<'a>> Heights for TileCursor<'a, T> {
    #[inline(never)]
    fn ground_mm(&mut self, lane: usize, col: i32, row: i32) -> Option<i32> {
        let (lane, cell) = self.at(lane, col, row);
        ground_of(lane, cell)
    }

    // One copy for all walks: a call costs less than the module's size is worth.
    #[inline(never)]
    fn blocking_mm(&mut self, lane: usize, col: i32, row: i32) -> Option<i32> {
        let (lane, cell) = self.at(lane, col, row);
        let ground = ground_of(lane, cell)?;
        let Some(surface) = &lane.surface else {
            return Some(ground);
        };
        let above = surface.cells.at(cell);
        let trees = lane.canopy.as_ref().map_or(0, |canopy| canopy.cells.at(cell));
        if above == NO_DATA_U8 || trees == NO_DATA_U8 {
            return None;
        }
        Some(if trees == 0 {
            ground + OBJECT_MM * i32::from(above)
        } else {
            ground
        })
    }

    fn take_rank(&mut self) -> u8 {
        core::mem::take(&mut self.rank)
    }
}
