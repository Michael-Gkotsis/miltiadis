//! The terrain of a vector as tiles, for the native tests (`viewshed_r2.rs`, `viewshed_r3.rs`,
//! `surface.rs`).
//!
//! Owns: reading layers from the JSON; `Frame`, one tile of each layer.
//! Does not own: the expected answers.
//! Runs in: native tests.

use kernels_check::json::Value;
use tk_core::pyramid::{NO_DATA_U8, NO_DATA_U16};
use tk_core::tile_cursor::{Cells, GroundTile, ObjectLayer, ObjectTile, TILE_AREA, TILE_LOG2, Tiles};

/// Centimetres of the value 0 of a ground tile, below every height of the vectors.
const BASE: i32 = -30_000;

pub fn list<'a>(value: &'a Value, key: &str) -> &'a [Value] {
    value.get(key).and_then(Value::as_array).expect("a list")
}

pub fn int(value: &Value) -> i64 {
    value.as_int().expect("a number")
}

pub fn ints(value: &Value) -> Vec<i32> {
    let all = value.as_array().expect("numbers").iter();
    all.map(|n| int(n) as i32).collect()
}

/// The cells of a layer as one tile; `None` for a layer that is not there.
pub fn layer(case: &Value, key: &str, cols: usize, rows: usize) -> Option<Vec<Option<i32>>> {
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
pub struct Frame {
    ground: Box<[u16; TILE_AREA]>,
    shift: u32,
    objects: [Option<Box<[u8; TILE_AREA]>>; 2],
    ranks: [u8; 3],
}

impl Frame {
    pub fn new(ground: &[Option<i32>], objects: [Option<Vec<Option<i32>>>; 2], ranks: [u8; 3]) -> Self {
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

/// A number of the case.
pub fn size(case: &Value, key: &str) -> usize {
    int(case.get(key).expect("a size")) as usize
}

/// The frame of a case; its mean heights, when it has them, are a frame of their own.
pub fn frame_of(case: &Value) -> (Frame, Option<Frame>) {
    let of = |key: &str| layer(case, key, size(case, "cols"), size(case, "rows"));
    let ranks = ints(case.get("ranks").expect("ranks"));
    let ranks = std::array::from_fn(|i| ranks[i] as u8);
    let objects = [of("surface"), of("canopy")];
    let frame = Frame::new(&of("ground").expect("ground"), objects, ranks);
    let mean = of("mean").map(|cells| Frame::new(&cells, [None, None], ranks));
    (frame, mean)
}
