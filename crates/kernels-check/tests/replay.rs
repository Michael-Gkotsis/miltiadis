//! Replay of kernel captures on the native build (M2 plan 3.9, 10.4; IMP-04).
//!
//! The committed captures are the calls of the start-up self-test (`pnpm tools kernel:captures`). To step
//! through a call that failed on somebody's machine, name its file:
//! `KCAP_FILE=<file.kcap> cargo test -p kernels-check --test replay`.

use kernels_check::kcap::{self, Capture};
use std::path::{Path, PathBuf};
use tk_core::classify::classify;
use tk_core::exposure;
use tk_core::layout_gen::{PAGE_BASE, PAGE_SHIFT, PAGE_SOURCE_RANK, PAGE_TABLE};
use tk_core::los::{self, Pair, Rules, Sight};
use tk_core::pyramid::{self, Child, Reduced, Rule};
use tk_core::sample;
use tk_core::slope;
use tk_core::tile_cursor::{Cells, GroundTile, ObjectLayer, ObjectTile, TILE_AREA, TileCursor, Tiles};
use tk_core::upsample::{self, Place, Source};
use tk_core::viewshed_r2::{self as r2, View, Window};
use tk_core::viewshed_r3;
use tk_core::window;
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

/// The elevation tiles from `first` on that the capture has with cells of their own.
fn own_cells(call: &Capture, first: u32, count: u32) -> Vec<(u32, Box<[u16; TILE_AREA]>)> {
    let cells = |page: u32| {
        let four = call.input(PAGE_TABLE + 4 * page, 4)?;
        let word = u32::from_le_bytes([four[0], four[1], four[2], four[3]]);
        let Some(Ok(at)) = place_of(word) else {
            return None;
        };
        let cells = cells_of(call.input(at, 2 * TILE_AREA)?).into_boxed_slice();
        Some((page, cells.try_into().ok()?))
    };
    (first..first + count).filter_map(cells).collect()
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
    let rules = Rules {
        cell_mm: p[7],
        is_curved: flags & 1 != 0,
        stops_early: flags & 2 != 0,
        margins: margins_of(call, p[4]),
    };
    let tile_count = cols.div_ceil(512) * p[6].div_ceil(512);
    let cells = own_cells(call, p[8], tile_count);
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

/// The place of a window and what is asked for, from a `ViewshedParams`.
fn asked(p: &[u32]) -> (window::Place, View) {
    let pair = |at: usize| (p[at] as i32, p[at + 1] as i32);
    let place = window::Place {
        frame_cols: p[4],
        first: pair(17),
        size: pair(19),
        observer: pair(8),
        cell_mm: p[6],
        is_curved: p[7] & 1 != 0,
    };
    let view = View {
        eye_mm: p[10] as i32,
        radius: p[11],
        inner: p[12],
        limits: (p[7] & 2 != 0).then(|| [pair(13), pair(15)]),
    };
    (place, view)
}

fn little_endian(words: &[i32]) -> Vec<u8> {
    words.iter().flat_map(|word| word.to_le_bytes()).collect()
}

/// `tk_window_build` of a whole window.
fn build_window(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let (place, _) = asked(p);
    let (cols, rows, is_highest) = (p[19] as usize, p[20] as usize, p[7] & 4 != 0);
    assert_eq!((p[26], p[27]), (0, p[20]), "the capture has every row");
    let tile_cols = p[4].div_ceil(512);
    let tile_count = tile_cols * p[5].div_ceil(512);
    let cells = own_cells(call, p[0], tile_count);
    let tiles = Captured {
        call,
        ground: p[0],
        objects: [p[1], p[2]],
        cells: &cells,
    };
    let mean_cells = if is_highest {
        own_cells(call, p[3], tile_count)
    } else {
        Vec::new()
    };
    let (mut blocking, mut objects, mut own) = (vec![0; cols * rows], vec![0u8; cols * rows], Vec::new());
    own.resize(if is_highest { cols * rows } else { 0 }, 0i32);
    for row in 0..rows {
        let range = row * cols..(row + 1) * cols;
        let mut ground = if is_highest {
            let mean = Captured {
                call,
                ground: p[3],
                objects: [NO_PAGE; 2],
                cells: &mean_cells,
            };
            window::Ground::Own(&mut own[range.clone()], mean)
        } else {
            window::Ground::Objects(&mut objects[range.clone()])
        };
        window::build_row(
            &tiles,
            &place,
            (p[18] as usize + row) as i32,
            &mut blocking[range],
            &mut ground,
        )
        .expect("every tile of the call is in the capture");
    }
    let mut ranks = Vec::new();
    for y in p[18] / 512..=(p[18] + p[20] - 1) / 512 {
        for x in p[17] / 512..=(p[17] + p[19] - 1) / 512 {
            ranks.push(window::tile_rank(&tiles, y * tile_cols + x).expect("a tile"));
        }
    }
    let under = if is_highest { little_endian(&own) } else { objects };
    let empty = little_endian(&vec![r2::NOT_COMPUTED as i32; cols * rows]);
    vec![little_endian(&blocking), under, ranks, empty]
}

/// The window that a call finds built, given to `answer` with the place of its texels.
fn over_window(call: &Capture, p: &[u32], answer: impl FnOnce(&Window, &View, &mut [i32])) -> Vec<Vec<u8>> {
    let (place, view) = asked(p);
    let count = (p[19] * p[20]) as usize;
    let ints = |offset: u32| -> Vec<i32> {
        let bytes = call.input(offset, 4 * count).expect("a part of the window");
        let fours = bytes.as_chunks::<4>().0;
        fours.iter().map(|four| i32::from_le_bytes(*four)).collect()
    };
    let is_highest = p[7] & 4 != 0;
    let blocking = ints(p[21]);
    let own = if is_highest { ints(p[22]) } else { Vec::new() };
    let tiles = |first: u32, cells: u32| (first + cells - 1) / 512 - first / 512 + 1;
    let tile_count = tiles(p[17], p[19]) * tiles(p[18], p[20]);
    let window = Window {
        place,
        blocking: &blocking,
        ground: if is_highest {
            r2::Ground::Own(&own)
        } else {
            r2::Ground::Objects(call.input(p[22], count).expect("what stands there"))
        },
        ranks: call.input(p[23], tile_count as usize).expect("the ranks"),
    };
    let mut out = vec![r2::NOT_COMPUTED as i32; count];
    answer(&window, &view, &mut out);
    vec![little_endian(&out)]
}

/// `tk_viewshed_r2_sector`.
fn view_by_rays(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    over_window(call, p, |window, view, out| {
        let mut put = |cell: usize, texel: u32| out[cell] = texel as i32;
        if p[26] == 0 {
            r2::observer_cell(window, view, &mut put);
        }
        for sector in p[26]..p[27] {
            let (octant, from, end) = r2::octant_rays(sector, p[25], view.radius);
            r2::walk_rays(window, view, octant, from, end, &mut put);
        }
    })
}

/// The 16 margins at `offset`.
fn margins_of(call: &Capture, offset: u32) -> [u32; 16] {
    let words = call.input(offset, 64).expect("the margins").as_chunks::<4>().0;
    std::array::from_fn(|rank| u32::from_le_bytes(words[rank]))
}

/// `tk_viewshed_r3_rows`.
fn view_by_sights(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let target = (p[28] != u32::MAX).then_some(p[28] as i32);
    over_window(call, p, |window, view, out| {
        let mut put = |cell: usize, texel: u32| out[cell] = texel as i32;
        let rules = Rules {
            cell_mm: p[6],
            is_curved: p[7] & 1 != 0,
            stops_early: false,
            margins: target.map_or([0; 16], |_| margins_of(call, p[29])),
        };
        for row in p[26]..p[27] {
            viewshed_r3::answer_row(window, view, &rules, target, (p[18] + row) as i32, &mut put);
        }
    })
}

/// `tk_classify_clearance`.
fn classes(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let count = p[1] as usize;
    let bytes = call
        .input(p[0], 4 * count)
        .expect("the texels")
        .as_chunks::<4>()
        .0;
    let texels: Vec<u32> = bytes.iter().map(|four| u32::from_le_bytes(*four)).collect();
    let mut out = vec![0u8; count];
    let made = classify(&texels, p[4] as i32, &margins_of(call, p[5]), &mut out);
    let words = [
        made.seen,
        made.marginal,
        made.hidden,
        made.unknown,
        made.not_computed,
    ];
    vec![out, words.iter().flat_map(|word| word.to_le_bytes()).collect()]
}

/// `tk_exposure_accumulate`.
fn count_observers(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let words = |offset: u32, count: u32| -> Vec<u32> {
        let bytes = call.input(offset, 4 * count as usize).expect("words of the call");
        bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|four| u32::from_le_bytes(*four))
            .collect()
    };
    let (cols, first, end) = (p[3], p[5], p[6]);
    let mut out = vec![0u32; ((end - first) * cols) as usize];
    for view in words(p[0], 5 * p[1]).as_chunks::<5>().0 {
        let [texels, across, high, col, row] = *view;
        let (texels, row) = (words(texels, across * high), row as i32);
        for (to, at) in out.chunks_mut(cols as usize).zip(first as i32 - row..) {
            if (0..high as i32).contains(&at) {
                let west = at as usize * across as usize;
                let part = exposure::ViewRow {
                    texels: &texels[west..][..across as usize],
                    col: col as i32,
                };
                exposure::add_row(part, p[7] as i32, &margins_of(call, p[8]), to);
            }
        }
    }
    vec![out.iter().flat_map(|word| word.to_le_bytes()).collect()]
}

/// `tk_slope_band_tile`.
fn slope_bands(call: &Capture, p: &[u32]) -> Vec<Vec<u8>> {
    let tile_count = p[1].div_ceil(512) * p[2].div_ceil(512);
    let cells = own_cells(call, p[0], tile_count);
    let tiles = Captured {
        call,
        ground: p[0],
        objects: [NO_PAGE; 2],
        cells: &cells,
    };
    let place = slope::Place {
        frame: (p[1], p[2]),
        tile: (p[4], p[5]),
        cell_mm: p[3],
    };
    let mut out = vec![0u8; TILE_AREA];
    let bytes: &mut [u8; TILE_AREA] = out.as_mut_slice().try_into().expect("a tile");
    let made = slope::band_tile(&tiles, &place, bytes).expect("the tiles are in the capture");
    let record = little_endian(&[made.least.into(), made.most.into(), made.valid as i32]);
    vec![out, record]
}

/// `tk_profile` and `tk_sample_points`.
fn points(call: &Capture, p: &[u32], is_line: bool) -> Vec<Vec<u8>> {
    let count = p[1] as usize;
    let ends = if is_line { 2 } else { count };
    let bytes = call.input(p[0], 8 * ends).expect("the points").as_chunks::<4>().0;
    let words: Vec<i32> = bytes.iter().map(|four| i32::from_le_bytes(*four)).collect();
    let tile_count = p[6].div_ceil(512) * p[7].div_ceil(512);
    let cells = own_cells(call, p[3], tile_count);
    let tiles = Captured {
        call,
        ground: p[3],
        objects: [p[4], p[5]],
        cells: &cells,
    };
    let mut cursor = TileCursor::new(tiles, p[6]);
    let grid = sample::Grid {
        size: (p[6] as i32, p[7] as i32),
        cell_mm: p[8].into(),
    };
    let point = |i: usize| (words[2 * i], words[2 * i + 1]);
    let mut out = Vec::new();
    for i in 0..count {
        let at = if is_line {
            sample::station(point(0), point(1), i as u32, p[1])
        } else {
            (point(i).0.into(), point(i).1.into())
        };
        let found = sample::sample(&mut cursor, &grid, at);
        out.extend(little_endian(&[found.ground_mm, found.object_mm]));
        out.extend([found.flags, found.rank, 0, 0]);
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
        12 => build_window(&call, &p),
        13 => view_by_rays(&call, &p),
        14 => view_by_sights(&call, &p),
        15 => classes(&call, &p),
        16 => slope_bands(&call, &p),
        17 => points(&call, &p, true),
        18 => points(&call, &p, false),
        19 => count_observers(&call, &p),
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
    assert_eq!(files.len(), 14, "one capture for each kernel that works on tiles");
    files.iter().for_each(|file| replay(file));
}
