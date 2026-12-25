//! Viewshed by rays to the edge of the circle, R2: for each cell the height from which a target is seen
//! (M2 plan 4.7).
//!
//! Owns: `octant_rays`, how the circle is cut; `walk_rays`, the walk over a window; the texel of a cell.
//! Does not own: the window (`window.rs`); the class of a cell, which follows from its height and that of
//! the target; who walks which part.
//! Runs in: the kernel module and native tests.
//!
//! ASSUMPTION(TER-SAMPLE-V1): a ray is sampled where it crosses the grid lines of its longer axis, between
//! the two cells beside it; in a window of highest cells the higher of the two counts.
//! ASSUMPTION(TER-R2-OWNER-V1): a cell takes its answer from the one ray that is nearest its direction.
//! ASSUMPTION(TER-BANDS-V1): a coarser window answers only for the cells from `inner` on.
//! Beyond the edge of the window the ground goes on as at the edge.
//!
//! UNITS: millimetres in the window, centimetres in a texel. Inside the walk heights above the eye are
//! multiplied by the radius `r`, so that no step divides.
//! DETERMINISM: integers only. A cell belongs to one ray, `round(j r / k)`, so the result does not depend
//! on how the rays are shared out. Heights above the eye are below 1.2e7 and r at most 2,048, so
//! |S k| < 5.1e13. The TypeScript twin is `terrain/src/kernels/ts/viewshed-r2.ts`.

use crate::int::{Bounded, n32, n64};
use crate::tile_cursor::{OBJECT_MM, TILE_LOG2};
use crate::window::{NO_HEIGHT, Place};

/// Largest radius in cells.
pub const MAX_RADIUS: u32 = 2048;
/// Largest part of a limit vector.
pub const MAX_LIMIT: i32 = 1 << 20;

/// Required height, in centimetres, of a cell of which nothing is known.
pub const UNKNOWN_CM: i32 = -32_768;
/// The same where nothing can block, and for all that is lower.
pub const LOWEST_CM: i32 = -32_767;
/// The same for all that is higher.
pub const HIGHEST_CM: i32 = 32_766;
/// The texel of a cell that no ray answers for: a required height of 32,767.
pub const NOT_COMPUTED: u32 = 0x7FFF;

/// The ground under the cells of a window.
#[derive(Clone, Copy)]
pub enum Ground<'a> {
    /// What the blocking height includes above it, in quarter metres.
    Objects(&'a [u8]),
    /// Heights of its own; then the window holds the highest of each cell.
    Own(&'a [i32]),
}

/// A window and what it says of its cells, row by row from the south-west.
#[derive(Clone, Copy)]
pub struct Window<'a> {
    /// Where it lies.
    pub place: Place,
    /// Height of what blocks a line.
    pub blocking: &'a [i32],
    /// The ground.
    pub ground: Ground<'a>,
    /// Largest source rank of each tile that the window touches.
    pub ranks: &'a [u8],
}

/// What is asked for.
#[derive(Clone, Copy, Debug)]
pub struct View {
    /// Eye above the ground at the observer.
    pub eye_mm: i32,
    /// Radius in cells, at least 1.
    pub radius: u32,
    /// Cells nearer than this are left out.
    pub inner: u32,
    /// Vectors east and north to the left and the right limit; the view goes clockwise from left to right.
    pub limits: Option<[(i32, i32); 2]>,
}

/// What a walk did.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Counts {
    /// Samples taken.
    pub samples: u32,
    /// Cells answered.
    pub cells: u32,
    /// Times that a sample became the steepest of its ray.
    pub horizon_updates: u32,
}

/// Directions along and across of each octant, counter-clockwise from the east. Even ones have the axis,
/// odd ones the diagonal.
const OCTANTS: [[(i32, i32); 2]; 8] = [
    [(1, 0), (0, 1)],
    [(0, 1), (1, 0)],
    [(0, 1), (-1, 0)],
    [(-1, 0), (0, 1)],
    [(-1, 0), (0, -1)],
    [(0, -1), (-1, 0)],
    [(0, -1), (1, 0)],
    [(1, 0), (0, -1)],
];

/// The octant of `sector` and the first and the end of its rays, for circles cut in 8 `per_octant` sectors.
pub fn octant_rays(sector: u32, per_octant: u32, radius: u32) -> (u32, u32, u32) {
    let (octant, part) = (sector / per_octant, sector % per_octant);
    let odd = octant % 2;
    let from = |part: u32| radius * part / per_octant + odd;
    (octant, from(part), from(part + 1))
}

pub(crate) fn texel(required_cm: i32, crit: u32, rank: u8) -> u32 {
    (required_cm as u32 & 0xFFFF) | (crit << 16) | (u32::from(rank) << 24)
}

fn is_inside(limits: &[(i32, i32); 2], x: i32, y: i32) -> bool {
    let cross =
        |a: (i32, i32), b: (i32, i32)| i64::from(a.0) * i64::from(b.1) - i64::from(a.1) * i64::from(b.0);
    let [left, right] = *limits;
    let is_right_of_left = cross(left, (x, y)) <= 0;
    let is_left_of_right = cross((x, y), right) <= 0;
    if cross(left, right) < 0 {
        is_right_of_left && is_left_of_right
    } else {
        // Half a turn or more.
        is_right_of_left || is_left_of_right
    }
}

/// The height in a texel for a target that is seen from `mm` above the ground: rounded up, within limits.
#[inline(always)]
pub(crate) fn required_cm(mm: i64) -> i32 {
    // The limits first, so that 32 bits are enough to round up to centimetres.
    let mm = mm.clamp(10 * i64::from(LOWEST_CM), 10 * i64::from(HIGHEST_CM));
    -(-mm as i32).div_euclid(10)
}

/// Where the critical sample lies: `step` of the steps whose number `inverse` is 65,536 divided by, in
/// parts of 255, rounded up.
#[inline(always)]
pub(crate) fn crit(step: i32, inverse: u32) -> u32 {
    ((step as u32 * inverse * 255 + 65_535) >> 16).min(255)
}

/// `crit` of a cell whose height of `mm` lies outside the limits of a texel: larger by as much as the height is
/// cut, so that the gap that is estimated from the two stays what it was.
#[inline(never)]
fn crit_beyond(mm: i64, crit: u32) -> u32 {
    let limit = if mm < 0 { -LOWEST_CM } else { HIGHEST_CM } as u32;
    // More than this times any `crit` gives 255, and the product stays within 32 bits.
    let cm = (-(-mm).div_euclid(10)).unsigned_abs().min(255 * u64::from(limit)) as u32;
    (crit * cm).div_ceil(limit).min(255)
}

/// The texel of a cell whose target is seen from `mm` above the ground.
#[inline(always)]
pub(crate) fn answer(mm: i64, crit: u32, rank: u8) -> u32 {
    let cm = required_cm(mm);
    let is_cut = cm == LOWEST_CM || cm == HIGHEST_CM;
    texel(cm, if is_cut { crit_beyond(mm, crit) } else { crit }, rank)
}

impl View {
    /// Whether the view asks for the cell `x` east and `y` north of the observer.
    pub(crate) fn has(&self, x: i32, y: i32) -> bool {
        let square = x.unsigned_abs().pow(2) + y.unsigned_abs().pow(2);
        (self.inner.pow(2)..=self.radius.pow(2)).contains(&square)
            && (square == 0 || self.limits.is_none_or(|limits| is_inside(&limits, x, y)))
    }
}

/// Ranks by cell of the frame.
pub(crate) struct Ranks<'a> {
    map: &'a [u8],
    first: (i32, i32),
    cols: i32,
    /// The rank, when every tile has the same.
    pub(crate) only: Option<u8>,
}

impl<'a> Ranks<'a> {
    pub(crate) fn new(window: &Window<'a>) -> Self {
        let Place { first, size, .. } = window.place;
        let tile = |cell: i32| cell >> TILE_LOG2;
        let head = window.ranks.first().copied().unwrap_or(0);
        Self {
            map: window.ranks,
            first: (tile(first.0), tile(first.1)),
            cols: tile(first.0 + size.0 - 1) - tile(first.0) + 1,
            only: window.ranks.iter().all(|&rank| rank == head).then_some(head),
        }
    }

    #[inline(always)]
    pub(crate) fn at(&self, col: i32, row: i32) -> u8 {
        let (x, y) = (
            (col >> TILE_LOG2) - self.first.0,
            (row >> TILE_LOG2) - self.first.1,
        );
        self.map[(y * self.cols + x) as usize]
    }
}

/// The sight line over the steepest sample so far, as height above the eye, carried from step to step: it
/// is divided only when the steepest sample changes.
#[derive(Clone, Copy)]
struct Line {
    /// The height, rounded up, and what it lacks to the next millimetre, in parts of `denominator`.
    mm: Bounded<i64>,
    rest: Bounded<i64>,
    /// What a step adds.
    step_mm: Bounded<i64>,
    step_rest: Bounded<i64>,
    denominator: Bounded<i64>,
}

impl Line {
    const NONE: Self = Self {
        mm: n64(0),
        rest: n64(0),
        step_mm: n64(0),
        step_rest: n64(0),
        denominator: n64(1),
    };

    /// The line over a sample `above` the eye, times `r`, at step `k`, where it stands now.
    fn over(above: Bounded<i64>, k: Bounded<i64>, r: Bounded<i64>) -> Self {
        let denominator = r * k;
        let step_mm = n64(above.0.div_euclid(denominator.0));
        let step_rest = above - step_mm * denominator;
        // Rounding up is rounding down with the largest rest added.
        let sum = step_rest * k + denominator - n64(1);
        Self {
            mm: step_mm * k + n64(sum.0 / denominator.0),
            rest: n64(sum.0 % denominator.0),
            step_mm,
            step_rest,
            denominator,
        }
    }

    #[inline(always)]
    fn step(&mut self) {
        // Without a jump: the carry is as good as random.
        let rest = self.rest + self.step_rest;
        let carry = i64::from(rest >= self.denominator);
        self.mm += self.step_mm + n64(carry);
        self.rest = rest - n64(self.denominator.0 & -carry);
    }
}

/// The ground at the observer with the eye above it, or `None` when it is not known.
fn eye_of(window: &Window, view: &View, cell: usize) -> Option<i64> {
    let ground = ground_of(window, window.blocking[cell], cell);
    (ground != NO_HEIGHT).then(|| i64::from(ground) + i64::from(view.eye_mm))
}

/// The ground of a cell whose blocking height is `blocking`, or `NO_HEIGHT`.
#[inline(always)]
pub(crate) fn ground_of(window: &Window, blocking: i32, cell: usize) -> i32 {
    match window.ground {
        Ground::Own(heights) => heights[cell],
        Ground::Objects(_) if blocking == NO_HEIGHT => NO_HEIGHT,
        // Wrapping, so that a window that nobody built cannot trap.
        Ground::Objects(objects) => blocking.wrapping_sub(OBJECT_MM * i32::from(objects[cell])),
    }
}

/// Answers for the cell of the observer, which no ray owns.
pub fn observer_cell(window: &Window, view: &View, put: &mut impl FnMut(usize, u32)) -> Counts {
    if view.inner > 0 {
        return Counts::default();
    }
    let Place { observer, .. } = window.place;
    let cell = window.place.cell(observer.0, observer.1);
    let rank = Ranks::new(window).at(observer.0, observer.1);
    let answer = match eye_of(window, view, cell) {
        Some(_) => texel(LOWEST_CM, 0, rank),
        None => texel(UNKNOWN_CM, 0, 0),
    };
    put(cell, answer);
    Counts {
        cells: 1,
        ..Counts::default()
    }
}

/// Walks the rays `from` to `end` of `octant` and gives `put` the place in the window and the texel of
/// each cell that they own.
pub fn walk_rays(
    window: &Window,
    view: &View,
    octant: u32,
    from: u32,
    end: u32,
    put: &mut impl FnMut(usize, u32),
) -> Counts {
    let ranks = Ranks::new(window);
    let plain = ranks.only.is_some() && view.limits.is_none();
    match (window.ground, plain) {
        (Ground::Objects(_), true) => walk::<false, true>(window, view, octant, from, end, put),
        (Ground::Objects(_), false) => walk::<false, false>(window, view, octant, from, end, put),
        (Ground::Own(_), true) => walk::<true, true>(window, view, octant, from, end, put),
        (Ground::Own(_), false) => walk::<true, false>(window, view, octant, from, end, put),
    }
}

#[inline(never)]
fn walk<const IS_HIGHEST: bool, const IS_PLAIN: bool>(
    window: &Window,
    view: &View,
    octant: u32,
    from: u32,
    end: u32,
    put: &mut impl FnMut(usize, u32),
) -> Counts {
    let Place {
        first,
        size,
        observer,
        ..
    } = window.place;
    let [along, across] = OCTANTS[octant as usize % 8];
    let r = view.radius as i32;
    let (r_wide, square, inner) = (i64::from(r), r * r, (view.inner * view.inner) as i32);
    // Cells between the observer and the edge of the window.
    let reach = |(x, y): (i32, i32)| match (x, y) {
        (1, _) => first.0 + size.0 - 1 - observer.0,
        (-1, _) => observer.0 - first.0,
        (_, 1) => first.1 + size.1 - 1 - observer.1,
        _ => observer.1 - first.1,
    };
    let (k_end, j_end) = (reach(along).min(r), reach(across));
    let step = |(x, y): (i32, i32)| y * size.0 + x;
    let (next, beside) = (step(along), step(across));
    let origin = window.place.cell(observer.0, observer.1);
    let eye = eye_of(window, view, origin);
    let above_eye = eye.unwrap_or(0) * r_wide;
    let ranks = Ranks::new(window);
    let frame_cell = |k: i32, j: i32| {
        (
            observer.0 + k * along.0 + j * across.0,
            observer.1 + k * along.1 + j * across.1,
        )
    };
    let rank_at = |k: i32, j: i32| {
        ranks.only.unwrap_or_else(|| {
            let (col, row) = frame_cell(k, j);
            ranks.at(col, row)
        })
    };
    let mut inverse = [0u32; MAX_RADIUS as usize + 1];
    for (k, entry) in inverse.iter_mut().enumerate().take(r as usize + 1).skip(1) {
        *entry = 65_536 / k as u32;
    }
    let mut counts = Counts::default();
    let mut samples = 0u32;
    // The cells of one ray. Whether a ray owns a cell is as good as random, so every sample makes a texel
    // and only the owned ones are kept, without a jump that the processor would guess wrong.
    let mut owned = [(0u32, 0u32); MAX_RADIUS as usize + 1];
    let (r, r_wide, square) = (n32(r), n64(r_wide), n32(square));
    let (next, beside, above_eye) = (n32(next), n32(beside), n64(above_eye));
    let eye_mm = n64(eye.unwrap_or(0));
    let (one, two) = (n32(1), n32(2));
    for p in from as i32..end as i32 {
        let p = n32(p);
        let mut kept = 0;
        let (mut acc, mut j, mut at) = (n32(0), n32(0), n32(origin as i32));
        // The steepest sample so far, times r, and its step; 0 for none.
        let (mut steep, mut steep_step) = (n64(0), n32(0));
        let mut line = Line::NONE;
        let mut is_known = eye.is_some();
        let mut rank = rank_at(0, 0);
        for k in 1..=k_end {
            let k = n32(k);
            line.step();
            acc += p;
            let carry = i32::from(acc >= r);
            acc -= n32(r.0 & -carry);
            j += n32(carry);
            at += next + n32(beside.0 & -carry);
            if k * k + j * j > square || j.0 > j_end {
                break;
            }
            samples = samples.wrapping_add(1);
            let has_high = acc.0 > 0 && j.0 < j_end;
            let low = window.blocking[at.0 as usize];
            let high = window.blocking[(at + n32(beside.0 & -i32::from(has_high))).0 as usize];

            let far = i32::from(two * acc >= r);
            let near = j + n32(far);
            let from_axis = two * near * r;
            let distance = k * k + near * near;
            let is_owned = ((two * p - one) * k <= from_axis)
                & (from_axis < (two * p + one) * k)
                & (distance <= square)
                & (distance.0 >= inner)
                & (near.0 <= j_end)
                & (IS_PLAIN
                    || view.limits.is_none_or(|limits| {
                        is_inside(
                            &limits,
                            k.0 * along.0 + near.0 * across.0,
                            k.0 * along.1 + near.0 * across.1,
                        )
                    }));
            // A far cell beyond the edge is not owned; the near one then stands for it.
            let cell = (at + n32(beside.0 & -(far & i32::from(near.0 <= j_end)))).0 as usize;
            let ground = ground_of(window, if far == 1 { high } else { low }, cell);
            let rank_here = if IS_PLAIN {
                rank
            } else {
                rank.max(rank_at(k.0, near.0.min(j_end)))
            };
            let answer = if !is_known || ground == NO_HEIGHT {
                texel(UNKNOWN_CM, 0, 0)
            } else if steep_step.0 == 0 {
                texel(LOWEST_CM, 0, rank_here)
            } else {
                let required = eye_mm + line.mm - n64(ground.into());
                let crit = crit(steep_step.0, inverse[k.0 as usize]);
                answer(required.0, crit, rank_here)
            };
            owned[kept] = (cell as u32, answer);
            kept += usize::from(is_owned);

            // What follows a height that is not known is not known either.
            is_known = is_known && low != NO_HEIGHT && high != NO_HEIGHT;
            let height = if IS_HIGHEST {
                n64(low.max(high).into()) * r_wide
            } else {
                n64(low.into()) * (r - acc).into() + n64(high.into()) * acc.into()
            };
            let above = height - above_eye;
            // Compared by multiplying across; both steps are above 0.
            let is_steeper = steep_step.0 == 0 || above * steep_step.into() > steep * k.into();
            if is_known && is_steeper {
                steep = above;
                steep_step = k;
                line = Line::over(above, k.into(), r_wide);
                counts.horizon_updates += 1;
            }
            if !IS_PLAIN {
                rank = rank.max(rank_at(k.0, j.0));
                if has_high {
                    rank = rank.max(rank_at(k.0, j.0 + 1));
                }
            }
        }
        counts.cells += kept as u32;
        for &(cell, answer) in &owned[..kept] {
            put(cell as usize, answer);
        }
    }
    counts.samples = samples;
    counts
}
