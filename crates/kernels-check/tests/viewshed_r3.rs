//! The viewshed by sight lines and the classes of its texels, native build: the shared vectors of
//! `vectors/viewshed-r3.json`, worked out in Python with exact fractions (`gen/viewshed-r3.py`; M2 plan 4.6,
//! 4.8). Vitest reads the same file.

mod frame;
mod view;

use frame::{frame_of, int, ints, list, size};
use kernels_check::json::{self, Value};
use tk_core::classify;
use tk_core::los::Rules;
use tk_core::viewshed_r2::{Ground, NOT_COMPUTED, Window};
use tk_core::viewshed_r3::{self as r3, Counts};
use tk_core::window::{self, Place};
use view::asked;

const VECTORS: &str = include_str!("../vectors/viewshed-r3.json");

/// Guard: `determinism`. Every texel, class and count is the one that the fractions give.
#[test]
fn a_viewshed_by_sight_lines_equals_the_one_worked_out_with_fractions() {
    let doc = json::parse(VECTORS).expect("vectors/viewshed-r3.json parses");
    let cases = list(&doc, "cases");
    assert!(cases.len() >= 11, "the vector file has its cases");
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).expect("a name");
        let (frame, _) = frame_of(case);
        let (place, view) = asked(case);
        let (width, height) = (place.size.0 as usize, place.size.1 as usize);
        let (mut blocking, mut objects) = (vec![0; width * height], vec![0u8; width * height]);
        // The sight lines add the curvature themselves.
        let flat = Place {
            is_curved: false,
            ..place
        };
        let rows = || place.first.1..place.first.1 + place.size.1;
        for (row, (heights, under)) in rows().zip(blocking.chunks_mut(width).zip(objects.chunks_mut(width))) {
            let mut ground = window::Ground::Objects(under);
            window::build_row(&&frame, &flat, row, heights, &mut ground).expect("the tile is there");
        }
        let window = Window {
            place: flat,
            blocking: &blocking,
            ground: Ground::Objects(&objects),
            ranks: &[window::tile_rank(&&frame, 0).expect("a tile")],
        };
        let margins = ints(case.get("margins").expect("margins"));
        let margins = std::array::from_fn(|rank| margins[rank] as u32);
        let rules = Rules {
            cell_mm: place.cell_mm,
            is_curved: place.is_curved,
            stops_early: false,
            margins,
        };
        let target = case.get("targetMm").and_then(Value::as_int).map(|mm| mm as i32);

        let mut found = vec![NOT_COMPUTED; blocking.len()];
        let mut counts = Counts::default();
        for row in rows() {
            let put = &mut |cell: usize, texel: u32| found[cell] = texel;
            let row = r3::answer_row(&window, &view, &rules, target, row, put);
            counts.rays += row.rays;
            counts.steps += row.steps;
        }
        let want = case.get("want").expect("answers");
        let expected: Vec<u32> = list(want, "texels").iter().map(|n| int(n) as u32).collect();
        assert_eq!(found, expected, "{name}");
        let taken = [counts.rays as usize, counts.steps as usize];
        assert_eq!(taken, [size(want, "rays"), size(want, "steps")], "{name}");

        for part in list(case, "classes") {
            let mut classes = vec![0u8; found.len()];
            let tally = classify::classify(&found, size(part, "targetMm") as i32, &margins, &mut classes);
            let expected: Vec<u8> = list(part, "want").iter().map(|n| int(n) as u8).collect();
            assert_eq!(classes, expected, "{name}");
            let of = |some: &[u8]| expected.iter().filter(|class| some.contains(class)).count() as u32;
            assert_eq!(
                [
                    tally.seen,
                    tally.marginal,
                    tally.hidden,
                    tally.unknown,
                    tally.not_computed
                ],
                [of(&[1]), of(&[2, 3]), of(&[4]), of(&[15]), of(&[0])],
                "{name}"
            );
        }
    }
}
