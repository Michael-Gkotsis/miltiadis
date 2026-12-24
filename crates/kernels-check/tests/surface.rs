//! Slope bands and heights at points, native build: the shared vectors of `vectors/slope.json` and
//! `vectors/sample.json`, worked out in Python (`gen/slope.py`, `gen/sample.py`; M2 plan 4.11, 4.13). Vitest
//! reads the same files.

mod frame;

use frame::{frame_of, int, ints, list, size};
use kernels_check::json::{self, Value};
use tk_core::sample::{self, Grid, Sample};
use tk_core::slope::{self, NO_BAND};
use tk_core::tile_cursor::{TILE_AREA, TILE_LOG2, TileCursor};

const SLOPES: &str = include_str!("../vectors/slope.json");
const SAMPLES: &str = include_str!("../vectors/sample.json");

fn name(case: &Value) -> &str {
    case.get("name").and_then(Value::as_str).expect("a name")
}

/// Guard: `determinism`. Every band is the one that whole numbers of any size give.
#[test]
fn slope_bands_equal_the_ones_worked_out_in_python() {
    let doc = json::parse(SLOPES).expect("vectors/slope.json parses");
    let cases = list(&doc, "cases");
    assert!(cases.len() >= 10, "the vector file has its cases");
    for case in cases {
        let (cols, rows) = (size(case, "cols"), size(case, "rows"));
        let (frame, _) = frame_of(case);
        let place = slope::Place {
            frame: (cols as u32, rows as u32),
            tile: (0, 0),
            cell_mm: size(case, "cellMm") as u32,
        };
        let mut out: Box<[u8; TILE_AREA]> = vec![0; TILE_AREA].try_into().expect("a tile");
        let made = slope::band_tile(&&frame, &place, &mut out).expect("the tile is there");
        let want: Vec<u8> = list(case, "want").iter().map(|band| int(band) as u8).collect();
        for (i, &band) in out.iter().enumerate() {
            let (col, row) = (i % (1 << TILE_LOG2), i >> TILE_LOG2);
            let is_inside = col < cols && row < rows;
            let expected = if is_inside {
                want[row * cols + col]
            } else {
                NO_BAND
            };
            assert_eq!(band, expected, "{}: {col}, {row}", name(case));
        }
        let known = || want.iter().copied().filter(|&band| band != NO_BAND);
        let least = known().min().unwrap_or(NO_BAND);
        let most = known().max().unwrap_or(NO_BAND);
        let expected = (least, most, known().count() as u32);
        assert_eq!((made.least, made.most, made.valid), expected, "{}", name(case));
    }
}

/// Guard: `determinism`. Every height is the one that the fractions give.
#[test]
fn heights_at_points_equal_the_ones_worked_out_with_fractions() {
    let doc = json::parse(SAMPLES).expect("vectors/sample.json parses");
    let cases = list(&doc, "cases");
    assert!(cases.len() >= 8, "the vector file has its cases");
    for case in cases {
        let (frame, _) = frame_of(case);
        let grid = Grid {
            size: (size(case, "cols") as i32, size(case, "rows") as i32),
            cell_mm: size(case, "cellMm") as i64,
        };
        let mut cursor = TileCursor::new(&frame, grid.size.0 as u32);
        let mut check = |at: (i64, i64), want: &Value| {
            let want = ints(want);
            let expected = Sample {
                ground_mm: want[0],
                object_mm: want[1],
                flags: want[2] as u8,
                rank: want[3] as u8,
            };
            let found = sample::sample(&mut cursor, &grid, at);
            assert_eq!(found, expected, "{}: {at:?}", name(case));
        };
        for (point, want) in list(case, "points").iter().zip(list(case, "want")) {
            let point = ints(point);
            check((point[0].into(), point[1].into()), want);
        }
        let Some(line) = case.get("line").filter(|line| line.as_array().is_some()) else {
            continue;
        };
        let (line, count) = (ints(line), size(case, "count") as u32);
        for (i, want) in list(case, "wantLine").iter().enumerate() {
            let at = sample::station((line[0], line[1]), (line[2], line[3]), i as u32, count);
            check(at, want);
        }
    }
}
