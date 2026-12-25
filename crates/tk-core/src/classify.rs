//! Which cells of a viewshed are seen when the target has a certain height (M2 plan 4.6).
//!
//! Owns: the classes; `classify`, which reads them off the texels of a viewshed; `class_of_sight`.
//! Does not own: the texels (`viewshed_r2.rs`, `viewshed_r3.rs`).
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-MARGIN-V2): a gap within the margin of the worst source on the ray is marginal. A texel
//! does not hold the gap, so it is estimated from the critical sample: exact as the gap nears 0.
//!
//! DETERMINISM: integers of 32 bits; the TypeScript twin is `terrain/src/kernels/ts/classify.ts`.

use crate::los::{self, RANK_NOT_STATED};
use crate::viewshed_r2::{LOWEST_CM, NOT_COMPUTED, UNKNOWN_CM};

/// No answer was asked for.
pub const UNASKED: u8 = 0;
/// Seen for certain.
pub const SEEN: u8 = 1;
/// Seen, by less than the margin.
pub const MARGINAL_SEEN: u8 = 2;
/// Hidden, by no more than the margin.
pub const MARGINAL_HIDDEN: u8 = 3;
/// Hidden for certain.
pub const HIDDEN: u8 = 4;
/// A height on the way is not known.
pub const UNKNOWN: u8 = 15;

/// Cells of each class; both marginal ones together.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Tally {
    /// Seen for certain.
    pub seen: u32,
    /// Seen or hidden by no more than the margin.
    pub marginal: u32,
    /// Hidden for certain.
    pub hidden: u32,
    /// A height on the way is not known.
    pub unknown: u32,
    /// Outside what was asked for.
    pub not_computed: u32,
}

const fn class(is_seen: bool, is_marginal: bool) -> u8 {
    match (is_seen, is_marginal) {
        (true, false) => SEEN,
        (true, true) => MARGINAL_SEEN,
        (false, true) => MARGINAL_HIDDEN,
        (false, false) => HIDDEN,
    }
}

/// The class that the flags of a sight line say.
pub fn class_of_sight(flags: u8) -> u8 {
    if flags & los::UNKNOWN != 0 {
        return UNKNOWN;
    }
    class(flags & los::VISIBLE != 0, flags & los::MARGINAL != 0)
}

/// The class of a texel for a target `target_mm` above the ground, up to `los::MAX_ABOVE_MM`.
#[inline(always)]
pub(crate) fn class_of(texel: u32, target_mm: i32, margins: &[u32; 16]) -> u8 {
    let required = i32::from(texel as u16 as i16);
    if required == i32::from(NOT_COMPUTED as u16 as i16) {
        return UNASKED;
    }
    if required == UNKNOWN_CM {
        return UNKNOWN;
    }
    let crit = (texel >> 16 & 0xFF) as i32;
    let rank = (texel >> 24 & 0xF) as u8;
    // Nothing stands between neighbours, so no error can hide one from the other.
    if required == LOWEST_CM && crit == 0 {
        return SEEN;
    }
    let spare = target_mm - 10 * required;
    let gap = (spare * crit).div_euclid(255);
    let is_marginal = rank != RANK_NOT_STATED && gap.unsigned_abs() <= margins[usize::from(rank)];
    class(spare >= 0, is_marginal)
}

/// Writes the class of each texel for a target `target_mm` above the ground, and counts them.
pub fn classify(texels: &[u32], target_mm: i32, margins: &[u32; 16], out: &mut [u8]) -> Tally {
    let mut of = [0u32; 16];
    for (&texel, to) in texels.iter().zip(out) {
        let class = class_of(texel, target_mm, margins);
        *to = class;
        of[usize::from(class & 15)] += 1;
    }
    let [not_computed, seen, marginal_seen, marginal_hidden, hidden, ..] = of;
    Tally {
        seen,
        marginal: marginal_seen + marginal_hidden,
        hidden,
        unknown: of[usize::from(UNKNOWN)],
        not_computed,
    }
}
