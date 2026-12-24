//! Viewshed with a sight line to every cell, over a window: what the viewshed by rays (`viewshed_r2.rs`)
//! is compared with, and what printed products use (M2 plan 4.8).
//!
//! Owns: `answer_row`, the texels of one row of the window.
//! Does not own: the walk along a sight line (`los.rs`), so that both give the same; the window
//! (`window.rs`), which here is built without curvature, because the walk adds the earth's bulge.
//! Runs in: the kernel module and native tests.
//!
//! DETERMINISM: integers only; the TypeScript twin is `terrain/src/kernels/ts/viewshed-r3.ts`.

use crate::classify::{self, class_of_sight};
use crate::los::{self, Pair, Rules, Sight};
use crate::tile_cursor::Heights;
use crate::viewshed_r2::{self as r2, LOWEST_CM, Ranks, UNKNOWN_CM, View, Window};
use crate::window::NO_HEIGHT;

/// What a row took.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Counts {
    /// Sight lines walked.
    pub rays: u32,
    /// Samples taken; wraps.
    pub steps: u32,
}

/// The heights of a window by the cells of the frame.
struct WindowHeights<'a> {
    window: &'a Window<'a>,
    ranks: Ranks<'a>,
    rank: u8,
}

impl WindowHeights<'_> {
    #[inline(always)]
    fn at(&mut self, col: i32, row: i32) -> usize {
        let rank = match self.ranks.only {
            Some(rank) => rank,
            None => self.ranks.at(col, row),
        };
        // Four bits, also in a window that nobody built.
        self.rank = self.rank.max(rank & 15);
        self.window.place.cell(col, row)
    }
}

impl Heights for WindowHeights<'_> {
    #[inline(always)]
    fn ground_mm(&mut self, _lane: usize, col: i32, row: i32) -> Option<i32> {
        let cell = self.at(col, row);
        let ground = r2::ground_of(self.window, self.window.blocking[cell], cell);
        (ground != NO_HEIGHT).then_some(ground)
    }

    #[inline(always)]
    fn blocking_mm(&mut self, _lane: usize, col: i32, row: i32) -> Option<i32> {
        let height = self.window.blocking[self.at(col, row)];
        (height != NO_HEIGHT).then_some(height)
    }

    fn take_rank(&mut self) -> u8 {
        core::mem::take(&mut self.rank)
    }
}

/// The texel of a cell `n` steps away, without its class.
fn texel_of(sight: &Sight, n: i32) -> u32 {
    if sight.flags & los::UNKNOWN != 0 {
        return r2::texel(UNKNOWN_CM, 0, 0);
    }
    let crit = r2::crit(i32::from(sight.steep_step), 65_536 / n as u32);
    r2::texel(r2::required_cm(sight.required.into()), crit, sight.rank)
}

/// Gives `put` the place in the window and the texel of each cell of `row`, a row of the frame, that `view`
/// asks for. `target` is the height above the ground for which each texel gets its class.
pub fn answer_row(
    window: &Window,
    view: &View,
    rules: &Rules,
    target: Option<i32>,
    row: i32,
    put: &mut impl FnMut(usize, u32),
) -> Counts {
    let place = window.place;
    let mut heights = WindowHeights {
        window,
        ranks: Ranks::new(window),
        rank: 0,
    };
    let mut counts = Counts::default();
    let y = row - place.observer.1;
    for col in place.first.0..place.first.0 + place.size.0 {
        let x = col - place.observer.0;
        if !view.has(x, y) {
            continue;
        }
        let n = x.abs().max(y.abs());
        let sight = if n < 2 {
            // Between neighbours nothing can stand.
            near(&mut heights, place.observer, (col, row))
        } else {
            let pair = Pair {
                a: place.observer,
                b: (col, row),
                eye_a: view.eye_mm,
                tgt_b: target.unwrap_or(0),
                eye_b: -1,
                tgt_a: 0,
            };
            let (sight, _) = los::sight(&mut heights, &pair, rules);
            counts.rays += 1;
            let has_end = sight.flags & los::UNKNOWN == 0;
            counts.steps = counts
                .steps
                .wrapping_add(u32::from(sight.steps) - u32::from(has_end));
            sight
        };
        let texel = if n < 2 && sight.flags & los::UNKNOWN == 0 {
            r2::texel(LOWEST_CM, 0, sight.rank)
        } else {
            texel_of(&sight, n.max(1))
        };
        let class = target.map_or(classify::UNASKED, |_| class_of_sight(sight.flags));
        put(place.cell(col, row), texel | u32::from(class) << 28);
    }
    counts
}

/// The sight of the observer's own cell or one beside it.
fn near(heights: &mut WindowHeights, a: (i32, i32), b: (i32, i32)) -> Sight {
    heights.take_rank();
    let is_known = heights.ground_mm(0, a.0, a.1).is_some() && heights.ground_mm(1, b.0, b.1).is_some();
    Sight {
        flags: if is_known { los::VISIBLE } else { los::UNKNOWN },
        rank: heights.take_rank(),
        ..Sight::default()
    }
}
