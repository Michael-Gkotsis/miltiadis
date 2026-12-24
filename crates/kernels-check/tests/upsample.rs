//! Upsampling kernel, native build: the shared vectors of `vectors/upsample.json`, worked out in Python
//! with exact fractions (`gen/upsample.py`; M2 plan 4.12). Vitest reads the same file.

use kernels_check::json::{self, Value};
use tk_core::upsample::{self, Place, Source};

const VECTORS: &str = include_str!("../vectors/upsample.json");

fn int(value: &Value, key: &str) -> i64 {
    value.get(key).and_then(Value::as_int).expect("a number")
}

fn cells(value: &Value) -> Vec<u16> {
    let list = value.get("cells").and_then(Value::as_array).expect("cells");
    list.iter()
        .map(|q| u16::try_from(q.as_int().expect("a cell")).expect("16 bits"))
        .collect()
}

fn source<'a, T>(json: &Value, cells: &'a [T]) -> Source<'a, T> {
    if json.get("cells").is_some() {
        Source::Cells(cells, int(json, "base") as i32, int(json, "shift") as u32)
    } else if json.get("constant").is_some() {
        Source::Constant(int(json, "constant") as i32)
    } else {
        Source::Empty
    }
}

/// Guard: `hot:formats`. Every case gives the cells, base and shift that the fractions give.
#[test]
fn a_tile_made_from_coarser_ones_equals_the_one_worked_out_with_fractions() {
    let doc = json::parse(VECTORS).expect("vectors/upsample.json parses");
    let cases = doc.get("cases").and_then(Value::as_array).expect("cases");
    assert!(cases.len() >= 11, "the vector file has its cases");
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).expect("a name");
        let at = case.get("place").expect("place");
        let size = |key| usize::try_from(int(at, key)).expect("a size");
        let place = Place {
            cols: size("cols"),
            steps: size("steps") as u32,
            col0: size("col0"),
            row0: size("row0"),
            last_col: size("lastCol"),
            last_row: size("lastRow"),
        };
        let sources = case.get("sources").and_then(Value::as_array).expect("sources");
        let words: Vec<Vec<u16>> = sources
            .iter()
            .map(|json| {
                if json.get("cells").is_some() {
                    cells(json)
                } else {
                    vec![]
                }
            })
            .collect();
        let want = case.get("want").expect("want");
        let count = place.cols * place.cols;
        let (made, out) = if int(case, "cellBytes") == 2 {
            let from = std::array::from_fn(|i| source(&sources[i], &words[i][..]));
            let mut out = vec![0u16; count];
            (upsample::heights(&from, &place, &mut out), out)
        } else {
            let bytes: Vec<Vec<u8>> = words
                .iter()
                .map(|tile| tile.iter().map(|&q| q as u8).collect())
                .collect();
            let from = std::array::from_fn(|i| source(&sources[i], &bytes[i][..]));
            let mut out = vec![0u8; count];
            let made = upsample::nearest_u8(&from, &place, &mut out);
            (made, out.into_iter().map(u16::from).collect())
        };
        let found = [
            i64::from(made.base),
            made.shift.into(),
            made.min_q.into(),
            made.max_q.into(),
            made.valid.into(),
        ];
        let expected = ["base", "shift", "minQ", "maxQ", "valid"].map(|key| int(want, key));
        assert_eq!(found, expected, "{name}");
        assert_eq!(out, cells(want), "{name}");
    }
}
