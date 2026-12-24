//! Viewshed kernels, native build: the shared vectors of `vectors/viewshed-r2.json`, worked out in Python
//! with exact fractions (`gen/viewshed-r2.py`; M2 plan 4.7 to 4.10). Vitest reads the same file.

mod frame;
mod view;

use frame::{frame_of, int, ints, list};
use kernels_check::json::{self, Value};
use tk_core::viewshed_r2::{self as r2, Counts, View, Window};
use tk_core::window;
use view::asked;

const VECTORS: &str = include_str!("../vectors/viewshed-r2.json");
/// The texels of a window by `per_octant` sectors in each octant, and what the walks did.
fn texels(window: &Window, view: &View, per_octant: u32) -> (Vec<u32>, Counts) {
    let mut out = vec![r2::NOT_COMPUTED; window.blocking.len()];
    let mut put = |cell: usize, texel: u32| {
        assert_eq!(out[cell], r2::NOT_COMPUTED, "cell {cell} is written once");
        out[cell] = texel;
    };
    let mut all = r2::observer_cell(window, view, &mut put);
    for sector in 0..8 * per_octant {
        let (octant, from, end) = r2::octant_rays(sector, per_octant, view.radius);
        let counts = r2::walk_rays(window, view, octant, from, end, &mut put);
        all.samples += counts.samples;
        all.cells += counts.cells;
        all.horizon_updates += counts.horizon_updates;
    }
    (out, all)
}

/// Guard: `determinism`. Every window and every texel is the one that the fractions give, however the
/// circle is cut.
#[test]
fn a_viewshed_equals_the_one_worked_out_with_fractions() {
    let doc = json::parse(VECTORS).expect("vectors/viewshed-r2.json parses");
    let cases = list(&doc, "cases");
    assert!(cases.len() >= 14, "the vector file has its cases");
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).expect("a name");
        let (frame, mean) = frame_of(case);
        let (place, view) = asked(case);

        let (width, height) = (place.size.0 as usize, place.size.1 as usize);
        let count = width * height;
        let (mut blocking, mut objects, mut own) = (vec![0; count], vec![0u8; count], vec![0i32; count]);
        for row in 0..height {
            let cells = row * width..(row + 1) * width;
            let mut ground = match &mean {
                None => window::Ground::Objects(&mut objects[cells.clone()]),
                Some(mean) => window::Ground::Own(&mut own[cells.clone()], mean),
            };
            let built = window::build_row(
                &&frame,
                &place,
                place.first.1 + row as i32,
                &mut blocking[cells],
                &mut ground,
            );
            assert!(built.is_some(), "{name}: the tile is there");
        }
        let want = case.get("want").expect("answers");
        assert_eq!(blocking, ints(want.get("blocking").expect("heights")), "{name}");
        let under = if mean.is_some() {
            own.clone()
        } else {
            objects.iter().map(|&n| n.into()).collect()
        };
        assert_eq!(under, ints(want.get("under").expect("ground")), "{name}: ground");

        let window = Window {
            place,
            blocking: &blocking,
            ground: if mean.is_some() {
                r2::Ground::Own(&own)
            } else {
                r2::Ground::Objects(&objects)
            },
            ranks: &[window::tile_rank(&&frame, 0).expect("a tile")],
        };
        let expected: Vec<u32> = list(want, "texels").iter().map(|n| int(n) as u32).collect();
        let (found, counts) = texels(&window, &view, 1);
        assert_eq!(found, expected, "{name}");
        assert_eq!(
            i64::from(counts.cells),
            int(want.get("cells").expect("cells")),
            "{name}"
        );
        // More sectors than rays leave some without any.
        assert_eq!(texels(&window, &view, 5), (found, counts), "{name}: cut finer");
    }
}
