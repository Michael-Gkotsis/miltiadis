//! Viewshed kernels, native build: the shared vectors of `vectors/viewshed-r2.json`, worked out in Python
//! with exact fractions (`gen/viewshed-r2.py`; M2 plan 4.7 to 4.10). Vitest reads the same file.

use kernels_check::json::{self, Value};
use tk_core::pyramid::{NO_DATA_U8, NO_DATA_U16};
use tk_core::tile_cursor::{Cells, GroundTile, ObjectLayer, ObjectTile, TILE_AREA, TILE_LOG2, Tiles};
use tk_core::viewshed_r2::{self as r2, Counts, View, Window};
use tk_core::window::{self, Place};

const VECTORS: &str = include_str!("../vectors/viewshed-r2.json");
/// Centimetres of the value 0 of a ground tile, below every height of the vectors.
const BASE: i32 = -30_000;

fn list<'a>(value: &'a Value, key: &str) -> &'a [Value] {
    value.get(key).and_then(Value::as_array).expect("a list")
}

fn int(value: &Value) -> i64 {
    value.as_int().expect("a number")
}

fn ints(value: &Value) -> Vec<i32> {
    let all = value.as_array().expect("numbers").iter();
    all.map(|n| int(n) as i32).collect()
}

/// The cells of a layer as one tile; `None` for a layer that is not there.
fn layer(case: &Value, key: &str, cols: usize, rows: usize) -> Option<Vec<Option<i32>>> {
    let json = case.get(key)?;
    let height = |value: &Value| value.as_int().map(|q| q as i32);
    let mut tile = vec![None; TILE_AREA];
    let at = |col: usize, row: usize| (row << TILE_LOG2) + col;
    if let Some(cells) = json.get("cells").and_then(Value::as_array) {
        for (i, cell) in cells.iter().enumerate() {
            tile[at(i % cols, i / cols)] = height(cell);
        }
        return Some(tile);
    }
    let fill = height(json.get("fill")?);
    for row in 0..rows {
        tile[at(0, row)..at(cols, row)].fill(fill);
    }
    for spot in list(json, "spots") {
        let spot = spot.as_array().expect("a spot");
        let [west, south, east, north] = [0, 1, 2, 3].map(|i| int(&spot[i]) as usize);
        for row in south..=north {
            tile[at(west, row)..=at(east, row)].fill(height(&spot[4]));
        }
    }
    Some(tile)
}

/// A frame of one tile.
struct Frame {
    ground: Box<[u16; TILE_AREA]>,
    shift: u32,
    objects: [Option<Box<[u8; TILE_AREA]>>; 2],
    ranks: [u8; 3],
}

impl Frame {
    fn new(ground: &[Option<i32>], objects: [Option<Vec<Option<i32>>>; 2], ranks: [u8; 3]) -> Self {
        // One vector reaches 9 km, in steps of 16 cm; the others need 1 cm.
        let highest = ground.iter().flatten().max().expect("a height");
        let shift = if highest - BASE > 65_534 { 4 } else { 0 };
        let q = |cm: &Option<i32>| {
            cm.map_or(NO_DATA_U16, |cm| {
                assert_eq!((cm - BASE) % (1 << shift), 0, "{cm} cm is a step");
                ((cm - BASE) >> shift) as u16
            })
        };
        let above = |cells: Vec<Option<i32>>| {
            let bytes: Vec<u8> = cells.iter().map(|n| n.map_or(NO_DATA_U8, |n| n as u8)).collect();
            bytes.into_boxed_slice().try_into().expect("a tile")
        };
        let ground: Vec<u16> = ground.iter().map(q).collect();
        Self {
            ground: ground.into_boxed_slice().try_into().expect("a tile"),
            shift,
            objects: objects.map(|layer| layer.map(above)),
            ranks,
        }
    }
}

impl<'a> Tiles<'a> for &'a Frame {
    fn ground(&self, index: u32) -> Option<GroundTile<'a>> {
        assert_eq!(index, 0, "the frame has one tile");
        Some(GroundTile {
            cells: Cells::Each(&self.ground),
            base: BASE,
            shift: self.shift,
            rank: self.ranks[0],
        })
    }

    fn objects(&self, layer: ObjectLayer, index: u32) -> Option<ObjectTile<'a>> {
        assert_eq!(index, 0, "the frame has one tile");
        let cells = Cells::Each(self.objects[layer as usize].as_deref()?);
        let rank = self.ranks[1 + layer as usize];
        Some(ObjectTile { cells, rank })
    }

    fn has(&self, layer: ObjectLayer) -> bool {
        self.objects[layer as usize].is_some()
    }
}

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
        let size = |key: &str| int(case.get(key).expect("a size")) as usize;
        let (cols, rows) = (size("cols"), size("rows"));
        let of = |key: &str| layer(case, key, cols, rows);
        let ranks = ints(case.get("ranks").expect("ranks"));
        let ranks = std::array::from_fn(|i| ranks[i] as u8);
        let frame = Frame::new(
            &of("ground").expect("ground"),
            [of("surface"), of("canopy")],
            ranks,
        );
        let mean = of("mean").map(|cells| Frame::new(&cells, [None, None], ranks));
        let [observer, limits] = ["observer", "limits"].map(|key| case.get(key).expect("a key"));
        let observer = ints(observer);
        let at = ints(case.get("window").expect("a window"));
        let place = Place {
            frame_cols: cols as u32,
            first: (at[0], at[1]),
            size: (at[2], at[3]),
            observer: (observer[0], observer[1]),
            cell_mm: size("cellMm") as u32,
            is_curved: matches!(case.get("curved"), Some(Value::Bool(true))),
        };

        let width = at[2] as usize;
        let count = width * at[3] as usize;
        let (mut blocking, mut objects, mut own) = (vec![0; count], vec![0u8; count], vec![0i32; count]);
        for row in 0..at[3] as usize {
            let cells = row * width..(row + 1) * width;
            let mut ground = match &mean {
                None => window::Ground::Objects(&mut objects[cells.clone()]),
                Some(mean) => window::Ground::Own(&mut own[cells.clone()], mean),
            };
            let built = window::build_row(
                &&frame,
                &place,
                at[1] + row as i32,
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
        let vector = |value: &Value| {
            let v = ints(value);
            (v[0], v[1])
        };
        let view = View {
            eye_mm: size("eyeMm") as i32,
            radius: size("radius") as u32,
            inner: size("inner") as u32,
            limits: limits.as_array().map(|two| [vector(&two[0]), vector(&two[1])]),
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
