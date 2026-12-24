//! Integers for the inner loops whose bounds are proven by hand.
//!
//! Owns: `Bounded`, `n32`, `n64`.
//! Does not own: the bounds of the values, which each kernel states in its header.
//! Runs in: the kernel module and native tests.

use core::ops::{Add, AddAssign, Mul, Sub, SubAssign};

/// An integer whose sums and products the caller's bounds keep inside its type.
///
/// PERF: WebAssembly has no overflow flag, so each checked operation costs several more, and a checked
/// product of two `i64` is a call to a routine of 128 bits; together a third of the walk. Debug builds,
/// which the native tests are, check every operation.
/// Bench: terrain.viewshed.r2-800m.one-thread
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) struct Bounded<T>(pub T);

/// A bounded integer of 32 bits.
#[inline(always)]
pub(crate) const fn n32(value: i32) -> Bounded<i32> {
    Bounded(value)
}

/// A bounded integer of 64 bits.
#[inline(always)]
pub(crate) const fn n64(value: i64) -> Bounded<i64> {
    Bounded(value)
}

impl From<Bounded<i32>> for Bounded<i64> {
    #[inline(always)]
    fn from(value: Bounded<i32>) -> Self {
        Self(value.0.into())
    }
}

macro_rules! operation {
    ($type:ty, $trait:ident, $name:ident, $checked:ident, $wrapping:ident) => {
        impl $trait for Bounded<$type> {
            type Output = Self;

            #[inline(always)]
            fn $name(self, other: Self) -> Self {
                debug_assert!(
                    self.0.$checked(other.0).is_some(),
                    concat!(stringify!($name), " of {} and {} fits"),
                    self.0,
                    other.0
                );
                Self(self.0.$wrapping(other.0))
            }
        }
    };
}

operation!(i32, Add, add, checked_add, wrapping_add);
operation!(i32, Sub, sub, checked_sub, wrapping_sub);
operation!(i32, Mul, mul, checked_mul, wrapping_mul);
operation!(i64, Add, add, checked_add, wrapping_add);
operation!(i64, Sub, sub, checked_sub, wrapping_sub);
operation!(i64, Mul, mul, checked_mul, wrapping_mul);

impl<T> AddAssign for Bounded<T>
where
    Self: Add<Output = Self> + Copy,
{
    #[inline(always)]
    fn add_assign(&mut self, other: Self) {
        *self = *self + other;
    }
}

impl<T> SubAssign for Bounded<T>
where
    Self: Sub<Output = Self> + Copy,
{
    #[inline(always)]
    fn sub_assign(&mut self, other: Self) {
        *self = *self - other;
    }
}
