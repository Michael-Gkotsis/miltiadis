//! Slope bands: how steep each cell of a tile is, as one of 16 classes (M2 plan 4.11).
//!
//! Owns: `EDGES`, the committed edges of the bands; `band_tile`, which classes a tile.
//! Does not own: where tiles lie (`kernels-wasm`); names and colours of slopes (the application).
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-SLOPE-V1): slope by Horn's method, from the eight cells around each one, on bare ground.
//! At the edge of the frame the last row or column stands for the one beyond it.
//!
//! UNITS: centimetres; the edges are thousandths of height over length.
//! DETERMINISM: integers only, no square root: the squared rise is compared with squared edges. The
//! TypeScript twin is `terrain/src/kernels/ts/slope.ts`.

use crate::pyramid::{MAX_BASE, MAX_SHIFT, MIN_BASE, NO_DATA_U16};
use crate::tile_cursor::{Cells, TILE_AREA, TILE_LOG2, Tiles};

const COLS: usize = 1 << TILE_LOG2;

/// The lower edges of bands 1 to 15: tangents of 2, 4, 6, 8, 10, 13, 16, 20, 24, 28, 32, 36, 40, 45 and 60
/// degrees, in thousandths. The same list is `SLOPE_BAND_EDGES_V1` of `domain`.
pub const EDGES: [u32; 15] = [
    35, 70, 105, 141, 176, 231, 287, 364, 445, 532, 625, 727, 839, 1000, 1732,
];
/// The band of a cell whose slope is not known.
pub const NO_BAND: u8 = 0xFF;
/// The largest rise that is told apart: its square and another one fit `i32`.
const MAX_RISE: i32 = 0x7FFF;
/// Stands for no height. Eight of them, and eight heights of any tile, stay inside `i32`.
const NO_CM: i32 = -(1 << 27);

/// Where the tile lies.
#[derive(Clone, Copy, Debug)]
pub struct Place {
    /// Columns and rows of the frame at this level.
    pub frame: (u32, u32),
    /// Column and row of the tile.
    pub tile: (u32, u32),
    /// Side of a cell.
    pub cell_mm: u32,
}

/// What the tile holds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Bands {
    /// Smallest and largest band; `NO_BAND` when no cell has one.
    pub least: u8,
    /// See `least`.
    pub most: u8,
    /// Cells that have a band.
    pub valid: u32,
}

/// What the rises are shifted by, and the least square of the shifted rise of each band from 1 on.
fn thresholds(cell_mm: u32) -> (u32, [i32; 15]) {
    // Horn's sums are eight times the rise over a cell; the rise of an edge is this over 10,000.
    let rise = |edge: u32| 8 * u64::from(cell_mm) * u64::from(edge);
    let mut shift = 0;
    while (rise(EDGES[14]) / 10_000) >> shift > MAX_RISE as u64 {
        shift += 1;
    }
    let square = |edge: u32| {
        let (whole, rest) = (rise(edge) / 10_000, rise(edge) % 10_000);
        let square = whole * whole + (20_000 * whole * rest + rest * rest) / 100_000_000;
        (square >> (2 * shift)) as i32
    };
    (shift, EDGES.map(square))
}

/// A row of the tile with a cell on each side.
type Row = [i32; COLS + 2];

/// Writes the heights of `out.len()` cells from `cell` on. `None` for a tile that is none.
fn copy<'t, T: Tiles<'t>>(tiles: &T, index: u32, cell: usize, out: &mut [i32]) -> Option<()> {
    let tile = tiles.ground(index)?;
    // Heights in this range cannot leave `i32`, whatever the cells hold.
    if !(MIN_BASE..=MAX_BASE).contains(&tile.base) || tile.shift > MAX_SHIFT {
        return None;
    }
    let cm = |q: u16| {
        if q == NO_DATA_U16 {
            NO_CM
        } else {
            tile.base + (i32::from(q) << tile.shift)
        }
    };
    match tile.cells {
        Cells::Each(cells) => {
            for (to, &q) in out.iter_mut().zip(cells.get(cell..)?) {
                *to = cm(q);
            }
        }
        Cells::All(q) => out.fill(cm(q)),
    }
    Some(())
}

/// Fills `out` with row `row` of the frame, as far as the tile and the cells beside it go.
fn fill<'t, T: Tiles<'t>>(tiles: &T, place: &Place, row: u32, out: &mut Row) -> Option<()> {
    let tile_cols = place.frame.0.div_ceil(COLS as u32);
    let index = (row >> TILE_LOG2) * tile_cols + place.tile.0;
    let first = (row as usize % COLS) * COLS;
    let cols = COLS.min((place.frame.0 - place.tile.0 * COLS as u32) as usize);
    copy(tiles, index, first, &mut out[1..=cols])?;
    out[0] = out[1];
    if place.tile.0 > 0 {
        copy(tiles, index - 1, first + COLS - 1, &mut out[..1])?;
    }
    out[cols + 1] = out[cols];
    if place.tile.0 + 1 < tile_cols {
        copy(tiles, index + 1, first, &mut out[cols + 1..cols + 2])?;
    }
    Some(())
}

/// The bands of a row from the rows south of it, its own and north of it.
fn band_row(rows: [&Row; 3], shift: u32, edges: &[i32; 15], out: &mut [u8; COLS]) {
    let [s, m, n] = rows;
    // PERF: no branch in this loop, so that it is done four cells at a time.
    // Bench: terrain.slope.tile
    for (i, to) in out.iter_mut().enumerate() {
        let east = s[i + 2] + 2 * m[i + 2] + n[i + 2];
        let west = s[i] + 2 * m[i] + n[i];
        let north = n[i] + 2 * n[i + 1] + n[i + 2];
        let south = s[i] + 2 * s[i + 1] + s[i + 2];
        let x = ((east - west).abs() >> shift).min(MAX_RISE);
        let y = ((north - south).abs() >> shift).min(MAX_RISE);
        let square = x * x + y * y;
        let band = edges
            .iter()
            .fold(0, |band, &edge| band + i32::from(square >= edge));
        let sides = s[i].min(s[i + 1]).min(s[i + 2]).min(m[i]).min(m[i + 2]);
        let least = sides.min(m[i + 1]).min(n[i]).min(n[i + 1]).min(n[i + 2]);
        *to = if least == NO_CM { NO_BAND } else { band as u8 };
    }
}

/// Classes every cell of the tile at `place`, which lies on the frame. `None` when it or a tile beside it is
/// not pinned.
///
/// Complexity: O(cells), 15 comparisons each.
pub fn band_tile<'t, T: Tiles<'t>>(tiles: &T, place: &Place, out: &mut [u8; TILE_AREA]) -> Option<Bands> {
    let (shift, edges) = thresholds(place.cell_mm);
    let south = place.tile.1 * COLS as u32;
    let cols = COLS.min((place.frame.0 - place.tile.0 * COLS as u32) as usize);
    let count = COLS.min((place.frame.1 - south) as usize);
    let mut bands = Bands {
        least: NO_BAND,
        most: 0,
        valid: 0,
    };
    let mut rows = [[NO_CM; COLS + 2]; 3];
    fill(tiles, place, south.saturating_sub(1), &mut rows[0])?;
    fill(tiles, place, south, &mut rows[1])?;
    let (lines, _) = out.as_chunks_mut::<COLS>();
    for (i, line) in lines.iter_mut().enumerate() {
        if i >= count {
            line.fill(NO_BAND);
            continue;
        }
        let north = (south + i as u32 + 1).min(place.frame.1 - 1);
        fill(tiles, place, north, &mut rows[(i + 2) % 3])?;
        let of = |n: usize| &rows[(i + n) % 3];
        band_row([of(0), of(1), of(2)], shift, &edges, line);
        line[cols..].fill(NO_BAND);
        for &band in &line[..cols] {
            let is_known = band != NO_BAND;
            bands.least = bands.least.min(band);
            bands.most = bands.most.max(if is_known { band } else { 0 });
            bands.valid += u32::from(is_known);
        }
    }
    if bands.valid == 0 {
        bands.most = NO_BAND;
    }
    Some(bands)
}
