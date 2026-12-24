//! What a viewshed vector asks for, for the native tests (`viewshed_r2.rs`, `viewshed_r3.rs`).
//!
//! Owns: `asked`: the window and the view of a case.
//! Does not own: its terrain (`frame/`); the expected answers.
//! Runs in: native tests.

use crate::frame::{ints, size};
use kernels_check::json::Value;
use tk_core::viewshed_r2::View;
use tk_core::window::Place;

/// The window of a case and what is asked for.
pub fn asked(case: &Value) -> (Place, View) {
    let [observer, limits] = ["observer", "limits"].map(|key| case.get(key).expect("a key"));
    let observer = ints(observer);
    let at = ints(case.get("window").expect("a window"));
    let place = Place {
        frame_cols: size(case, "cols") as u32,
        first: (at[0], at[1]),
        size: (at[2], at[3]),
        observer: (observer[0], observer[1]),
        cell_mm: size(case, "cellMm") as u32,
        is_curved: matches!(case.get("curved"), Some(Value::Bool(true))),
    };
    let vector = |value: &Value| {
        let v = ints(value);
        (v[0], v[1])
    };
    let view = View {
        eye_mm: size(case, "eyeMm") as i32,
        radius: size(case, "radius") as u32,
        inner: size(case, "inner") as u32,
        limits: limits.as_array().map(|two| [vector(&two[0]), vector(&two[1])]),
    };
    (place, view)
}
