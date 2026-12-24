//! Replay of kernel captures on the native build (M2 plan 3.9, 10.4; IMP-04).
//!
//! The committed captures are the calls of the start-up self-test (`pnpm tools kernel:captures`). To step
//! through a call that failed on somebody's machine, name its file:
//! `KCAP_FILE=<file.kcap> cargo test -p kernels-check --test replay`.

use kernels_check::kcap::{self, Capture};
use std::path::{Path, PathBuf};
use tk_core::layout_gen::{PAGE_BASE, PAGE_SHIFT, PAGE_SOURCE_RANK, PAGE_TABLE};
use tk_core::los::{self, Pair, Rules, Sight};
use tk_core::pyramid::{self, Child, Reduced, Rule};
use tk_core::tile_cursor::{Cells, GroundTile, ObjectLayer, ObjectTile, TILE_AREA, TileCursor, Tiles};
use tk_core::upsample::{self, Place, Source};
use tk_core::{crc32::crc32, inflate::inflate, predictor};

fn cells_of(bytes: &[u8]) -> Vec<u16> {
    let pairs = bytes.as_chunks::<2>().0;
    pairs.iter().map(|pair| u16::from_le_bytes(*pair)).collect()
}

fn bytes_of(cells: &[u16]) -> Vec<u8> {
    cells.iter().flat_map(|cell| cell.to_le_bytes()).collect()
}

/// The fields of a `PyramidResult`, as the call writes them.
fn record_of(made: &Reduced) -> Vec<u8> {
    let words = [made.base as u32, made.shift, made.min_q, made.max_q, made.valid];
    words.iter().flat_map(|word| word.to_le_bytes()).collect()
}

/// `tk_tile_decode`: the tile, or nothing when the payload is refused.
fn decode(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let (size, cols, cell_bytes, codec) = (p[3] as usize, p[5] as usize, p[6], p[7]);
    let src = call.input(p[0], p[1] as usize).expect("the payload");
    let mut bytes = vec![0u8; size];
    if codec >> 4 == 1 {
        if inflate(src, &mut bytes).is_err() {
            return Vec::new();
        }
    } else {
        bytes.copy_from_slice(src);
    }
    match (codec & 15, cell_bytes) {
        (0, _) => {}
        (_, 1) => predictor::ungradient_u8(&mut bytes, cols),
        (split, _) => {
            let mut cells = cells_of(&bytes);
            if split == 2 {
                predictor::join_planes(&bytes, &mut cells);
            }
            predictor::ungradient_u16(&mut cells, cols);
            bytes = bytes_of(&cells);
        }
    }
    if p[8] == 1 && crc32(&bytes) != p[9] {
        return Vec::new();
    }
    vec![bytes]
}

/// `tk_tile_filter`.
fn filter(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let (size, cols, cell_bytes, codec) = (p[3] as usize, p[5] as usize, p[6], p[7]);
    let src = call.input(p[0], size).expect("the tile");
    let mut out = vec![0u8; size];
    match (codec, cell_bytes) {
        (0, _) => out.copy_from_slice(src),
        (_, 1) => predictor::gradient_u8(src, cols, &mut out),
        _ => predictor::gradient_u16(&cells_of(src), cols, codec == 2, &mut out),
    }
    vec![out]
}

/// The four sources of a record, from the word `at`: offset, base, shift.
fn four(p: &[u32], at: usize) -> [(u32, i32, u32); 4] {
    [0, 3, 6, 9].map(|i| (p[at + i], p[at + i + 1] as i32, p[at + i + 2]))
}

/// `tk_pyramid_reduce`.
fn reduce(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let (cols, cell_bytes) = (p[2] as usize, p[3] as usize);
    let count = cols * cols;
    let tiles = four(p, 5);
    let bytes =
        tiles.map(|(src, ..)| (src != 0).then(|| call.input(src, count * cell_bytes).expect("a child tile")));
    if cell_bytes == 1 {
        let mut out = vec![0u8; count];
        let made = pyramid::reduce_max_u8(&bytes, cols, &mut out);
        return vec![out, record_of(&made)];
    }
    let cells = bytes.map(|tile| tile.map(cells_of));
    let child = |i: usize| {
        let (_, base, shift) = tiles[i];
        let cells = cells[i].as_deref()?;
        Some(Child { cells, base, shift })
    };
    let rule = if p[4] == 1 { Rule::Max } else { Rule::Mean };
    let mut out = vec![0u16; count];
    let made = pyramid::reduce_u16(&[child(0), child(1), child(2), child(3)], cols, rule, &mut out);
    vec![bytes_of(&out), record_of(&made)]
}

/// `tk_tile_upsample`.
fn upsample(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let (cols, cell_bytes) = (p[2] as usize, p[3] as usize);
    let count = cols * cols;
    let place = Place {
        cols,
        steps: p[4],
        col0: p[5] as usize,
        row0: p[6] as usize,
        last_col: p[7] as usize,
        last_row: p[8] as usize,
    };
    let tiles = four(p, 9);
    let bytes = tiles
        .map(|(src, ..)| (src != 0).then(|| call.input(src, count * cell_bytes).expect("a source tile")));
    if cell_bytes == 1 {
        let source = |i: usize| match (bytes[i], tiles[i]) {
            (Some(cells), _) => Source::Cells(cells, 0, 0),
            (None, (_, _, 255)) => Source::Empty,
            (None, (_, base, _)) => Source::Constant(base),
        };
        let mut out = vec![0u8; count];
        let made = upsample::nearest_u8(&[0, 1, 2, 3].map(source), &place, &mut out);
        return vec![out, record_of(&made)];
    }
    let cells = bytes.map(|tile| tile.map(cells_of));
    let source = |i: usize| match (&cells[i], tiles[i]) {
        (Some(cells), (_, base, shift)) => Source::Cells(cells, base, shift),
        (None, (_, _, 255)) => Source::Empty,
        (None, (_, base, _)) => Source::Constant(base),
    };
    let mut out = vec![0u16; count];
    let made = upsample::heights(&[0, 1, 2, 3].map(source), &place, &mut out);
    vec![bytes_of(&out), record_of(&made)]
}

/// The pinned tiles that a call for sight lines read.
struct Captured<'a> {
    call: &'a Capture,
    ground: u32,
    /// By `ObjectLayer`.
    objects: [u32; 2],
    /// The elevation tiles with cells of their own, by page.
    cells: &'a [(u32, Box<[u16; TILE_AREA]>)],
}

const NO_PAGE: u32 = u32::MAX;
const POOL: u32 = 0x200_0000;

impl Captured<'_> {
    fn word(&self, offset: u32) -> u32 {
        let four = self.call.input(offset, 4).expect("a word of the tables");
        u32::from_le_bytes([four[0], four[1], four[2], four[3]])
    }

    fn rank(&self, page: u32) -> u8 {
        self.call.input(PAGE_SOURCE_RANK + page, 1).expect("a rank")[0].min(15)
    }
}

/// Where the cells of a tile lie, or the value of all of them.
fn place_of(word: u32) -> Option<Result<u32, u32>> {
    let payload = word & 0x1fff_ffff;
    match word >> 29 {
        0b100 => Some(Ok(POOL + payload * 0x4_0000)),
        0b010 => Some(Err(payload)),
        _ => None,
    }
}

impl<'a> Tiles<'a> for Captured<'a> {
    fn ground(&self, index: u32) -> Option<GroundTile<'a>> {
        let page = self.ground + index;
        let cells = match place_of(self.word(PAGE_TABLE + 4 * page))? {
            Ok(_) => Cells::Each(&self.cells.iter().find(|(at, _)| *at == page)?.1),
            Err(value) => Cells::All(value as u16),
        };
        Some(GroundTile {
            cells,
            base: self.word(PAGE_BASE + 4 * page) as i32,
            shift: self.call.input(PAGE_SHIFT + page, 1).expect("a shift")[0].into(),
            rank: self.rank(page),
        })
    }

    fn objects(&self, layer: ObjectLayer, index: u32) -> Option<ObjectTile<'a>> {
        let page = self.objects[layer as usize] + index;
        let cells = match place_of(self.word(PAGE_TABLE + 4 * page))? {
            Ok(at) => Cells::Each(self.call.input(at, TILE_AREA)?.try_into().ok()?),
            Err(value) => Cells::All(value as u8),
        };
        let rank = self.rank(page);
        Some(ObjectTile { cells, rank })
    }

    fn has(&self, layer: ObjectLayer) -> bool {
        self.objects[layer as usize] != NO_PAGE
    }
}

/// The bytes of a `LosOut`; of one that nobody asked for, zeros.
fn end_of(sight: Option<Sight>) -> Vec<u8> {
    let sight = sight.unwrap_or_default();
    let mut bytes = Vec::with_capacity(16);
    bytes.extend(sight.min_clear.to_le_bytes());
    bytes.extend(sight.required.to_le_bytes());
    bytes.extend(sight.crit_step.to_le_bytes());
    bytes.extend(sight.first_block.to_le_bytes());
    bytes.extend([sight.flags, sight.rank]);
    bytes.extend(sight.steps.to_le_bytes());
    bytes
}

/// `tk_los_batch` and `tk_los_profile`.
fn sight_lines(call: &Capture, p: &[u32], is_profile: bool) -> Vec<Vec<u8>> {
    let words = |offset: u32, count: usize| -> Vec<u32> {
        let bytes = call.input(offset, 4 * count).expect("a list of the call");
        let fours = bytes.as_chunks::<4>().0;
        fours.iter().map(|four| u32::from_le_bytes(*four)).collect()
    };
    let (count, cols, flags) = (p[1] as usize, p[5], p[11]);
    let margins = words(p[4], 16);
    let rules = Rules {
        cell_mm: p[7],
        is_curved: flags & 1 != 0,
        stops_early: flags & 2 != 0,
        margins: std::array::from_fn(|rank| margins[rank]),
    };
    let tile_count = cols.div_ceil(512) * p[6].div_ceil(512);
    // Tiles that the call did not read may not be in the capture.
    let cells: Vec<(u32, Box<[u16; TILE_AREA]>)> = (p[8]..p[8] + tile_count)
        .filter_map(|page| {
            let four = call.input(PAGE_TABLE + 4 * page, 4)?;
            let word = u32::from_le_bytes([four[0], four[1], four[2], four[3]]);
            let Some(Ok(at)) = place_of(word) else {
                return None;
            };
            let cells = cells_of(call.input(at, 2 * TILE_AREA)?).into_boxed_slice();
            Some((page, cells.try_into().ok()?))
        })
        .collect();
    let tiles = Captured {
        call,
        ground: p[8],
        objects: [p[9], p[10]],
        cells: &cells,
    };
    let mut cursor = TileCursor::new(tiles, cols);
    let mut out = Vec::new();
    for pair in words(p[0], 8 * count).as_chunks::<8>().0 {
        let [ax, ay, bx, by, eye_a, tgt_b, eye_b, tgt_a] = pair.map(|word| word as i32);
        let pair = Pair {
            a: (ax, ay),
            b: (bx, by),
            eye_a,
            tgt_b,
            eye_b,
            tgt_a,
        };
        if is_profile {
            los::profile(&mut cursor, &pair, &rules, |_, block, line| {
                out.extend(block.to_le_bytes());
                out.extend(line.to_le_bytes());
            });
        } else {
            let (from_a, from_b) = los::sight(&mut cursor, &pair, &rules);
            out.extend(end_of(Some(from_a)));
            out.extend(end_of(from_b));
        }
    }
    assert!(!cursor.is_missing, "every tile of the call is in the capture");
    vec![out]
}

/// Makes the call again and compares what it writes; the number is the export's place in `abi.json`.
fn replay(file: &Path) {
    let name = file.display();
    let bytes = std::fs::read(file).unwrap_or_else(|why| panic!("{name}: {why}"));
    let call = kcap::parse(&bytes).unwrap_or_else(|| panic!("{name}: no capture"));
    let p = call.words();
    let written = match call.export_id {
        5 => decode(&call, &p),
        6 => filter(&call, &p),
        8 => reduce(&call, &p),
        9 => upsample(&call, &p),
        10 => sight_lines(&call, &p, false),
        11 => sight_lines(&call, &p, true),
        other => panic!("{name}: export {other} has no native replay"),
    };
    let expected: Vec<&[u8]> = call.outputs.iter().map(|region| &region.data[..]).collect();
    assert_eq!(written, expected, "{name}");
}

/// Guard: `determinism`. The native kernels write the bytes of every committed capture.
#[test]
fn captured_calls_replay_to_the_same_bytes() {
    if let Some(file) = std::env::var_os("KCAP_FILE") {
        return replay(Path::new(&file));
    }
    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("vectors/captures");
    let files: Vec<PathBuf> = std::fs::read_dir(folder)
        .expect("vectors/captures")
        .map(|entry| entry.expect("a file").path())
        .collect();
    assert_eq!(files.len(), 6, "one capture for each kernel that works on tiles");
    files.iter().for_each(|file| replay(file));
}
