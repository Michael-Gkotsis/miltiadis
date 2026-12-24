//! Pyramid kernel, native build: the shared vectors of `vectors/pyramid.json`, worked out in Python with
//! exact fractions (`gen/pyramid.py`; M2 plan 3.1, 4.12). Vitest reads the same file.

use kernels_check::json::{self, Value};
use tk_core::pyramid::{self, Child, Reduced, Rule};

const VECTORS: &str = include_str!("../vectors/pyramid.json");

fn int(value: &Value, key: &str) -> i64 {
    value.get(key).and_then(Value::as_int).expect("a number")
}

fn cells(value: &Value) -> Vec<u16> {
    let list = value.get("cells").and_then(Value::as_array).expect("cells");
    list.iter()
        .map(|q| u16::try_from(q.as_int().expect("a cell")).expect("16 bits"))
        .collect()
}

/// Guard: `hot:formats`. Every case gives the cells, base and shift that the fractions give.
#[test]
fn a_tile_made_from_four_equals_the_one_worked_out_with_fractions() {
    let doc = json::parse(VECTORS).expect("vectors/pyramid.json parses");
    let cases = doc.get("cases").and_then(Value::as_array).expect("cases");
    assert!(cases.len() >= 15, "the vector file has its cases");
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).expect("a name");
        let cols = usize::try_from(int(case, "cols")).expect("cols");
        let rule = match case.get("rule").and_then(Value::as_str) {
            Some("mean") => Rule::Mean,
            Some("max") => Rule::Max,
            other => panic!("{name}: unknown rule {other:?}"),
        };
        let children = case.get("children").and_then(Value::as_array).expect("children");
        let tiles: Vec<Option<(Vec<u16>, i32, u32)>> = children
            .iter()
            .map(|child| {
                child.get("cells").map(|_| {
                    let base = i32::try_from(int(child, "base")).expect("base");
                    let shift = u32::try_from(int(child, "shift")).expect("shift");
                    (cells(child), base, shift)
                })
            })
            .collect();
        let want = case.get("want").expect("want");
        let (made, out) = if int(case, "cellBytes") == 2 {
            let from: [Option<Child>; 4] = std::array::from_fn(|i| {
                tiles[i].as_ref().map(|(cells, base, shift)| Child {
                    cells,
                    base: *base,
                    shift: *shift,
                })
            });
            let mut out = vec![0u16; cols * cols];
            (pyramid::reduce_u16(&from, cols, rule, &mut out), out)
        } else {
            let bytes: Vec<Option<Vec<u8>>> = tiles
                .iter()
                .map(|tile| {
                    tile.as_ref()
                        .map(|(cells, ..)| cells.iter().map(|&q| q as u8).collect())
                })
                .collect();
            let from: [Option<&[u8]>; 4] = std::array::from_fn(|i| bytes[i].as_deref());
            let mut out = vec![0u8; cols * cols];
            let made = pyramid::reduce_max_u8(&from, cols, &mut out);
            (made, out.into_iter().map(u16::from).collect())
        };
        let size = |key| u32::try_from(int(want, key)).expect("a count");
        let expected = Reduced {
            base: i32::try_from(int(want, "base")).expect("base"),
            shift: size("shift"),
            min_q: size("minQ"),
            max_q: size("maxQ"),
            valid: size("valid"),
        };
        assert_eq!(made, expected, "{name}");
        assert_eq!(out, cells(want), "{name}");
    }
}
