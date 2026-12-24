//! Sight line kernel, native build: the shared vectors of `vectors/los.json`, worked out in Python with
//! exact fractions (`gen/los.py`; M2 plan 4.3 to 4.6). Vitest reads the same file.

use kernels_check::json::{self, Value};
use tk_core::los::{self, Pair, Rules, Sight};
use tk_core::tile_cursor::Heights;

const VECTORS: &str = include_str!("../vectors/los.json");

fn list<'a>(value: &'a Value, key: &str) -> &'a [Value] {
    value.get(key).and_then(Value::as_array).expect("a list")
}

fn int(value: &Value) -> i64 {
    value.as_int().expect("a number")
}

fn is_true(value: &Value, key: &str) -> bool {
    matches!(value.get(key), Some(Value::Bool(true)))
}

/// A layer of the frame, cell by cell; `None` where nothing is known.
fn layer(case: &Value, key: &str, cols: usize, rows: usize) -> Option<Vec<Option<i32>>> {
    let json = case.get(key)?;
    let height = |value: &Value| value.as_int().map(|q| q as i32);
    if let Some(cells) = json.get("cells").and_then(Value::as_array) {
        return Some(cells.iter().map(height).collect());
    }
    let mut cells = vec![height(json.get("fill")?); cols * rows];
    for spot in list(json, "spots") {
        let spot = spot.as_array().expect("a spot");
        let [west, south, east, north] = [0, 1, 2, 3].map(|i| int(&spot[i]) as usize);
        for row in south..=north {
            cells[row * cols + west..=row * cols + east].fill(height(&spot[4]));
        }
    }
    Some(cells)
}

/// The heights of a case, read cell by cell without tiles.
struct Frame {
    cols: usize,
    ground: Vec<Option<i32>>,
    surface: Option<Vec<Option<i32>>>,
    canopy: Option<Vec<Option<i32>>>,
    rank: u8,
}

impl Frame {
    fn cell(&self, col: i32, row: i32) -> usize {
        assert!((0..self.cols as i32).contains(&col), "column {col} is outside");
        row as usize * self.cols + col as usize
    }
}

impl Heights for Frame {
    fn ground_mm(&mut self, _lane: usize, col: i32, row: i32) -> Option<i32> {
        self.ground[self.cell(col, row)].map(|cm| 10 * cm)
    }

    fn blocking_mm(&mut self, lane: usize, col: i32, row: i32) -> Option<i32> {
        let ground = self.ground_mm(lane, col, row)?;
        let cell = self.cell(col, row);
        let Some(surface) = &self.surface else {
            return Some(ground);
        };
        let above = surface[cell]?;
        let trees = self.canopy.as_ref().map_or(Some(0), |canopy| canopy[cell])?;
        Some(if trees == 0 { ground + 250 * above } else { ground })
    }

    fn take_rank(&mut self) -> u8 {
        self.rank
    }
}

fn numbers(sight: &Sight) -> Vec<i64> {
    vec![
        sight.min_clear.into(),
        sight.required.into(),
        sight.crit_step.into(),
        sight.first_block.into(),
        sight.flags.into(),
        sight.rank.into(),
        sight.steps.into(),
    ]
}

fn ints(value: &Value) -> Vec<i64> {
    value.as_array().expect("numbers").iter().map(int).collect()
}

/// Guard: `determinism`. Every sight line and profile has the numbers that the fractions give.
#[test]
fn a_sight_line_equals_the_one_worked_out_with_fractions() {
    let doc = json::parse(VECTORS).expect("vectors/los.json parses");
    let cases = list(&doc, "cases");
    assert!(cases.len() >= 23, "the vector file has its cases");
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).expect("a name");
        let size = |key: &str| int(case.get(key).expect("a size")) as usize;
        let (cols, rows) = (size("cols"), size("rows"));
        let ranks = ints(case.get("ranks").expect("ranks"));
        let mut frame = Frame {
            cols,
            ground: layer(case, "ground", cols, rows).expect("ground"),
            surface: layer(case, "surface", cols, rows),
            canopy: layer(case, "canopy", cols, rows),
            rank: 0,
        };
        let named = [true, frame.surface.is_some(), frame.canopy.is_some()];
        let used = ranks.iter().zip(named).filter(|(_, is_used)| *is_used);
        frame.rank = used.map(|(&rank, _)| rank as u8).max().expect("a rank");
        let margins = ints(case.get("margins").expect("margins"));
        let rules = Rules {
            cell_mm: size("cellMm") as u32,
            is_curved: is_true(case, "curved"),
            stops_early: is_true(case, "stopsEarly"),
            margins: std::array::from_fn(|rank| margins[rank] as u32),
        };
        let pairs: Vec<Pair> = list(case, "pairs")
            .iter()
            .map(|pair| {
                let p: Vec<i32> = ints(pair).iter().map(|&n| n as i32).collect();
                Pair {
                    a: (p[0], p[1]),
                    b: (p[2], p[3]),
                    eye_a: p[4],
                    tgt_b: p[5],
                    eye_b: p[6],
                    tgt_a: p[7],
                }
            })
            .collect();
        for (pair, want) in pairs.iter().zip(list(case, "want")) {
            assert!(los::check(pair, &rules), "{name}: {pair:?}");
            let (from_a, from_b) = los::sight(&mut frame, pair, &rules);
            let want = want.as_array().expect("two ends");
            // An answer that is not known names no source.
            assert_eq!(numbers(&from_a), ints(&want[0]), "{name}: {pair:?} from A");
            let back = want[1].as_array().map(|_| ints(&want[1]));
            assert_eq!(from_b.as_ref().map(numbers), back, "{name}: {pair:?} from B");
        }
        if let Some(Value::Array(_)) = case.get("profile") {
            let mut found = Vec::new();
            los::profile(&mut frame, &pairs[0], &rules, |step, block, line| {
                assert_eq!(step as usize * 2, found.len(), "{name}: steps in order");
                found.extend([i64::from(block), i64::from(line)]);
            });
            assert_eq!(found.len() as u32, 2 * los::profile_len(&pairs[0]), "{name}");
            assert_eq!(
                found,
                ints(case.get("profile").expect("profile")),
                "{name}: profile"
            );
        }
    }
}
