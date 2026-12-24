//! Sight line between two cells: what stands in it, by how much, and how high a target must be (M2 plan
//! 4.3 to 4.6).
//!
//! Owns: `check`, the limits of a ray; `sight`, the walk that answers for both ends at once; `profile`,
//! the same walk step by step for a chart.
//! Does not own: where heights come from (`Heights`); which pairs are asked for.
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-SAMPLE-V1): the surface is bilinear through the centres of the cells; a ray between two
//! centres is sampled where it crosses the grid lines of its longer axis.
//! ASSUMPTION(TER-CURV-V1): the curved earth stands above the chord between the ends, rounded to 1 mm.
//! ASSUMPTION(TER-MARGIN-V1): a gap within the margin of the worst source on the ray is marginal.
//!
//! UNITS: millimetres. Inside the walk everything is multiplied by the number of steps `n`, so that no
//! step divides.
//! DETERMINISM: integers only, every product below 2^53, so the TypeScript twin
//! `terrain/src/kernels/ts/los.ts` has the same values in doubles. Heights lie between -1,000 and 9,064 m
//! and eyes up to 1,000 m above them, so |S| < 1.2e7 n, and |S k| < 5.1e15 for n up to 20,480.

use crate::int::n64;
use crate::tile_cursor::Heights;

/// Fewest steps of a ray: between neighbours nothing can stand.
pub const MIN_STEPS: i64 = 2;
/// Most steps of a ray.
pub const MAX_STEPS: i64 = 20_480;
/// Longest ray.
pub const MAX_LENGTH_MM: i64 = 30_000_000;
/// Highest eye and target above the ground.
pub const MAX_ABOVE_MM: i32 = 1_000_000;
/// Widest cell of any level.
pub const MAX_CELL_MM: u32 = 1_024_000;
/// Largest margin that a source may have.
pub const MAX_MARGIN_MM: u32 = 10_000_000;
/// The rank of a source whose error is not stated.
pub const RANK_NOT_STATED: u8 = 15;

/// Target seen.
pub const VISIBLE: u8 = 1;
/// The gap is within the margin.
pub const MARGINAL: u8 = 2;
/// A height on the ray is not known.
pub const UNKNOWN: u8 = 4;
/// The walk stopped early: the gap is an upper bound.
pub const STOPPED: u8 = 8;
/// A source on the ray does not state its error, so nothing is called marginal.
pub const ERROR_NOT_STATED: u8 = 16;

/// 14 R in millimetres (`domain/src/det-math/curvature.ts`).
const CURVATURE_DENOMINATOR: i64 = 89_293_918_000;

/// Two cells and what is above them.
#[derive(Clone, Copy, Debug)]
pub struct Pair {
    /// Column and row of A.
    pub a: (i32, i32),
    /// Column and row of B.
    pub b: (i32, i32),
    /// Eye at A above the ground.
    pub eye_a: i32,
    /// Top of the target at B above the ground.
    pub tgt_b: i32,
    /// Eye at B; below 0 when B does not look back.
    pub eye_b: i32,
    /// Top of the target at A.
    pub tgt_a: i32,
}

/// What holds for every ray of a call.
#[derive(Clone, Copy, Debug)]
pub struct Rules {
    /// Side of a cell.
    pub cell_mm: u32,
    /// Whether the earth is curved.
    pub is_curved: bool,
    /// Whether a walk may stop when nothing that follows can change the class.
    pub stops_early: bool,
    /// Margin of each source rank.
    pub margins: [u32; 16],
}

/// What one end sees of the other.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Sight {
    /// Smallest gap between line and terrain, rounded down.
    pub min_clear: i32,
    /// Height above the ground from which a target is seen.
    pub required: i32,
    /// Step of the smallest gap from the eye; of equal ones the first.
    pub crit_step: u16,
    /// First step that stands in the line; 0 for none.
    pub first_block: u16,
    /// Step of the sample that `required` clears; of equal ones the first that the walk met.
    pub steep_step: u16,
    /// `VISIBLE` and the other bits.
    pub flags: u8,
    /// Largest source rank on the ray.
    pub rank: u8,
    /// Step at which the walk ended, counted from A.
    pub steps: u16,
}

/// Whether the ray of `pair` is inside the limits, for cells inside the frame.
pub fn check(pair: &Pair, rules: &Rules) -> bool {
    let (dx, dy) = deltas(pair);
    let n = dx.abs().max(dy.abs());
    let is_above = |mm: i32, least: i32| (least..=MAX_ABOVE_MM).contains(&mm);
    let cell = i64::from(rules.cell_mm);
    (MIN_STEPS..=MAX_STEPS).contains(&n)
        && n * cell <= MAX_LENGTH_MM
        && (dx * dx + dy * dy) * cell * cell <= MAX_LENGTH_MM * MAX_LENGTH_MM
        && is_above(pair.eye_a, 0)
        && is_above(pair.tgt_b, 0)
        && is_above(pair.eye_b, i32::MIN)
        && is_above(pair.tgt_a, 0)
}

fn deltas(pair: &Pair) -> (i64, i64) {
    let along = |a: i32, b: i32| i64::from(b) - i64::from(a);
    (along(pair.a.0, pair.b.0), along(pair.a.1, pair.b.1))
}

/// The height of the curved earth above the chord, carried from step to step (`bulgeMm` of `curvature.ts`).
struct Bulge {
    /// Drop over the whole ray in micrometres; 0 on a flat earth.
    drop_um: i64,
    n: i64,
    denominator: i64,
    mm: i64,
    rest: i64,
}

impl Bulge {
    fn new(square_mm2: i64, n: i64, is_curved: bool) -> Self {
        let six = if is_curved { 6 * square_mm2 } else { 0 };
        let (whole, rest) = (six / CURVATURE_DENOMINATOR, six % CURVATURE_DENOMINATOR);
        Self {
            drop_um: whole * 1000 + rest * 1000 / CURVATURE_DENOMINATOR,
            n,
            denominator: 1000 * n * n,
            mm: 0,
            rest: 500 * n * n,
        }
    }

    /// Goes from step `k - 1` to step `k`.
    #[inline(always)]
    fn step(&mut self, k: i64) -> i64 {
        // k (n - k) grows by n - 2k + 1.
        self.rest += (n64(self.drop_um) * n64(self.n - 2 * k + 1)).0;
        if self.rest < 0 || self.rest >= self.denominator {
            self.mm += self.rest.div_euclid(self.denominator);
            self.rest = self.rest.rem_euclid(self.denominator);
        }
        self.mm
    }
}

/// The samples of a ray, one after the other.
struct Ray {
    n: i64,
    m: i64,
    /// Which axis is the longer one, and the directions along both.
    is_x_major: bool,
    along: i32,
    across: i32,
    start: (i32, i32),
    /// Steps across so far, and what is left over, in parts of `n`.
    j: i32,
    acc: i64,
    bulge: Bulge,
}

impl Ray {
    fn new(pair: &Pair, rules: &Rules) -> Self {
        let (dx, dy) = deltas(pair);
        let is_x_major = dx.abs() >= dy.abs();
        let (major, minor) = if is_x_major { (dx, dy) } else { (dy, dx) };
        let cell = i64::from(rules.cell_mm);
        let n = major.abs();
        Self {
            n,
            m: minor.abs(),
            is_x_major,
            along: major.signum() as i32,
            across: minor.signum() as i32,
            start: pair.a,
            j: 0,
            acc: 0,
            bulge: Bulge::new((dx * dx + dy * dy) * cell * cell, n, rules.is_curved),
        }
    }

    #[inline(always)]
    fn cell(&self, k: i32, j: i32) -> (i32, i32) {
        let (along, across) = (self.along * k, self.across * j);
        if self.is_x_major {
            (self.start.0 + along, self.start.1 + across)
        } else {
            (self.start.0 + across, self.start.1 + along)
        }
    }

    /// Height of what blocks at step `k` with the earth's bulge, times `n`. The steps are asked in order.
    #[inline(always)]
    fn sample<H: Heights>(&mut self, heights: &mut H, k: i64) -> Option<i64> {
        self.acc += self.m;
        if self.acc >= self.n {
            self.acc -= self.n;
            self.j += 1;
        }
        let bulge = self.bulge.step(k);
        let (col, row) = self.cell(k as i32, self.j);
        let low = i64::from(heights.blocking_mm(0, col, row)?);
        // On a centre the cell beside it has no part, and may lie outside the frame.
        if self.acc == 0 {
            return Some((n64(low + bulge) * n64(self.n)).0);
        }
        let (col, row) = self.cell(k as i32, self.j + 1);
        let high = i64::from(heights.blocking_mm(1, col, row)?);
        let sum = n64(low) * n64(self.n - self.acc) + n64(high) * n64(self.acc) + n64(bulge) * n64(self.n);
        Some(sum.0)
    }
}

/// What the walk has found so far for one end.
struct Side {
    /// Eye, and top of the target above the eye.
    eye: i64,
    rise: i64,
    ground: i64,
    /// Smallest gap times n, and its step.
    min: i64,
    crit: i64,
    first_block: i64,
    /// The steepest sample as height above the eye, times n, and its step.
    steep: i64,
    steep_step: i64,
}

impl Side {
    fn new(eye: i64, top: i64, ground: i64) -> Self {
        Self {
            eye,
            rise: top - eye,
            ground,
            min: i64::MAX,
            crit: 0,
            first_block: 0,
            steep: -1,
            steep_step: 0,
        }
    }

    /// Takes the sample `z` (times `n`) at step `k` from this end. `REVERSED` when the steps come from the
    /// far end: then the last of equal ones is the first from here.
    #[inline(always)]
    fn take<const REVERSED: bool>(&mut self, z: i64, k: i64, n: i64) {
        let above = (n64(z) - n64(self.eye) * n64(n)).0;
        let gap = (n64(self.rise) * n64(k) - n64(above)).0;
        if gap < self.min || (REVERSED && gap == self.min) {
            self.min = gap;
            self.crit = k;
        }
        if gap < 0 && (REVERSED || self.first_block == 0) {
            self.first_block = k;
        }
        if n64(above) * n64(self.steep_step) > n64(self.steep) * n64(k) {
            self.steep = above;
            self.steep_step = k;
        }
    }

    fn finish(&self, n: i64, rank: u8, rules: &Rules, stopped_at: Option<i64>) -> Sight {
        let min_clear = self.min.div_euclid(n) as i32;
        let required = self.eye + div_ceil(self.steep, self.steep_step) - self.ground;
        let mut flags = if self.min >= 0 { VISIBLE } else { 0 };
        if rank == RANK_NOT_STATED {
            flags |= ERROR_NOT_STATED;
        } else if min_clear.unsigned_abs() <= rules.margins[usize::from(rank)] {
            flags |= MARGINAL;
        }
        if stopped_at.is_some() {
            flags |= STOPPED;
        }
        Sight {
            min_clear,
            // Beyond any target; a first step up a cliff can ask for more than 32 bits.
            required: required.clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32,
            crit_step: self.crit as u16,
            first_block: self.first_block as u16,
            steep_step: self.steep_step as u16,
            flags,
            rank,
            steps: stopped_at.unwrap_or(n) as u16,
        }
    }
}

fn div_ceil(a: i64, b: i64) -> i64 {
    -(-a).div_euclid(b)
}

/// The answer when a height at step `at` is not known.
fn unknown(at: i64) -> Sight {
    Sight {
        flags: UNKNOWN,
        steps: at as u16,
        ..Sight::default()
    }
}

/// Walks the ray of `pair`, which `check` accepted, and answers for A and, if it looks back, for B.
///
/// A height that is not known ends the walk, and both answers are unknown.
pub fn sight<H: Heights>(heights: &mut H, pair: &Pair, rules: &Rules) -> (Sight, Option<Sight>) {
    heights.take_rank();
    let mut ray = Ray::new(pair, rules);
    let n = ray.n;
    let looks_back = pair.eye_b >= 0;
    let both = |sight: Sight| (sight, looks_back.then_some(sight));
    let Some(ground_a) = heights.ground_mm(0, pair.a.0, pair.a.1) else {
        return both(unknown(0));
    };
    let Some(ground_b) = heights.ground_mm(1, pair.b.0, pair.b.1) else {
        return both(unknown(0));
    };
    let (ground_a, ground_b) = (i64::from(ground_a), i64::from(ground_b));
    let mut from_a = Side::new(
        ground_a + i64::from(pair.eye_a),
        ground_b + i64::from(pair.tgt_b),
        ground_b,
    );
    let mut from_b = Side::new(
        ground_b + i64::from(pair.eye_b),
        ground_a + i64::from(pair.tgt_a),
        ground_a,
    );
    // No source on the rest of the ray can have a larger margin than this.
    let widest = rules.margins.iter().fold(0, |most, &mm| most.max(mm));
    let hidden = -i64::from(widest) * n;
    let mut stopped_at = None;
    for k in 1..n {
        let Some(z) = ray.sample(heights, k) else {
            return both(unknown(k));
        };
        from_a.take::<false>(z, k, n);
        if looks_back {
            from_b.take::<true>(z, n - k, n);
        }
        if rules.stops_early && from_a.min < hidden && (!looks_back || from_b.min < hidden) {
            stopped_at = Some(k);
            break;
        }
    }
    let rank = heights.take_rank();
    (
        from_a.finish(n, rank, rules, stopped_at),
        looks_back.then(|| from_b.finish(n, rank, rules, stopped_at)),
    )
}

/// What a profile holds where a height is not known.
pub const NO_HEIGHT: i32 = i32::MIN;

/// The steps of the ray of `pair`, ends included.
pub fn profile_len(pair: &Pair) -> u32 {
    let (dx, dy) = deltas(pair);
    dx.abs().max(dy.abs()) as u32 + 1
}

/// Gives, for each step from A to B, the height of what blocks with the earth's bulge, and the height of
/// the line from the eye at A to the top of the target at B; both rounded so that their difference is the
/// gap rounded down, as `min_clear` is.
///
/// The ends stand on their ground. Where a height is not known, and for the whole line when that of an end
/// is not, the value is `NO_HEIGHT`.
pub fn profile<H: Heights>(heights: &mut H, pair: &Pair, rules: &Rules, mut put: impl FnMut(u32, i32, i32)) {
    let mut ray = Ray::new(pair, rules);
    let n = ray.n;
    let ground_a = heights.ground_mm(0, pair.a.0, pair.a.1);
    let ground_b = heights.ground_mm(1, pair.b.0, pair.b.1);
    let ends = ground_a.zip(ground_b).map(|(a, b)| {
        let eye = i64::from(a) + i64::from(pair.eye_a);
        (eye, i64::from(b) + i64::from(pair.tgt_b) - eye)
    });
    for k in 0..=n {
        let block = match k {
            0 => ground_a.map(|mm| i64::from(mm) * n),
            _ if k == n => ground_b.map(|mm| i64::from(mm) * n),
            _ => ray.sample(heights, k),
        };
        let (block_mm, line_mm) = match (block, ends) {
            (Some(block), Some((eye, rise))) => {
                let line = eye * n + rise * k;
                let line_mm = line.div_euclid(n);
                (line_mm - (line - block).div_euclid(n), line_mm)
            }
            (Some(block), None) => (block.div_euclid(n), i64::from(NO_HEIGHT)),
            (None, Some((eye, rise))) => (i64::from(NO_HEIGHT), (eye * n + rise * k).div_euclid(n)),
            (None, None) => (i64::from(NO_HEIGHT), i64::from(NO_HEIGHT)),
        };
        put(k as u32, block_mm as i32, line_mm as i32);
    }
}
