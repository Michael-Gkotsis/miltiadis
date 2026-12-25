//! The module's exports: the ABI of M2 plan 7.3 (ABI version 3), listed in `../abi.json`.
//!
//! Owns: the export functions, their argument checks and their counters. Each export is thin: it
//! checks offsets and counts through `mem.rs`, calls the kernel in `tk-core`, `sk-core` or
//! `selftest.rs`, and returns an integer.
//! Does not own: the algorithms; turning offsets into references (`mem.rs`); the export list's
//! check, which `pnpm kernels:build` runs on the built module against `abi.json` (R4 WASM-22).
//!
//! All arguments are byte offsets or counts. Every export that takes `ctx` writes its status to the
//! context block's `lastError` (0 when it did its work) and returns the status or the result.
//! SAFETY: `#[unsafe(no_mangle)]` is the only unsafe attribute here; the export names are unique in
//! the module, and `pnpm kernels:build` fails on any other export or import.
#![allow(unsafe_code)] // SAFETY: export attributes and calls into `mem.rs`; each has its own SAFETY line.

use crate::mem::{self, Ctx, NO_PAGE, PinnedTiles, SharedWords, Status};
use crate::selftest;
use tk_core::layout_gen::{
    self, ClassifyParams, ClassifyResult, ExposureParams, ExposureView, LosOut, LosPair, LosParams,
    PyramidParams, PyramidResult, SampleOut, SampleParams, SlopeParams, SlopeResult, TileCodecParams,
    UpsampleParams, ViewshedParams,
};
use tk_core::tile_cursor::{TILE_AREA, TILE_LOG2, TileCursor};
use tk_core::upsample::{self, Source};
use tk_core::{
    classify, crc32, exposure, inflate, los, predictor, pyramid, sample, slope, viewshed_r2, viewshed_r3,
    window,
};

/// ABI version of the export list; the loader refuses a module whose version differs from
/// `abi.generated.ts` (M0 plan 4.4).
pub const ABI_VERSION: u32 = 3;

/// Most blocks per `sk_sha256_compress` call: 1,023 blocks and the 32-byte state are 64 KiB (M0 plan 4.1).
pub const MAX_SHA256_BLOCKS: u32 = 1023;

/// Most words per `tk_checksum_u16` call: 2 MiB of `u16` words (M0 plan 10.3).
pub const MAX_CHECKSUM_WORDS: u32 = 1_048_576;

/// Most bytes of a tile: a block of the pool.
pub const MAX_TILE_BYTES: u32 = layout_gen::POOL_BLOCK_BYTES;

/// Bytes that a payload may be longer than its tile (M2 plan 3.2).
pub const MAX_PAYLOAD_EXCESS: u32 = 1024;

/// Most bytes per `tk_crc32` call: a tile index of the largest pack and any tile.
pub const MAX_CRC_BYTES: u32 = 4 * 1024 * 1024;

/// Returns the ABI version of this module.
// SAFETY: no other item of the module or its imports is named `abi_version`.
#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    ABI_VERSION
}

/// Returns the layout hash this module was built for; the loader compares it with the header.
// SAFETY: no other item of the module or its imports is named `layout_hash`.
#[unsafe(no_mangle)]
pub extern "C" fn layout_hash() -> u32 {
    layout_gen::LAYOUT_HASH
}

/// Compresses `n_blocks` 64-byte blocks at `data` into the SHA-256 state at `state` (plan 4.1).
///
/// `state` is 32 bytes, 4-byte aligned; the two ranges and the context block must not overlap.
/// Returns a status (0 ok, 1 range, 2 misaligned, 3 count above 1,023) and adds `n_blocks` to
/// counter 0.
// SAFETY: no other item of the module or its imports is named `sk_sha256_compress`.
#[unsafe(no_mangle)]
pub extern "C" fn sk_sha256_compress(ctx: u32, state: u32, data: u32, n_blocks: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    if n_blocks > MAX_SHA256_BLOCKS {
        return ctx.finish(Status::CountAboveLimit);
    }
    let data_len = n_blocks * 64;
    let ctx_len = u64::from(mem::CTX_BYTES);
    if mem::overlap(state, 32, data, u64::from(data_len))
        || mem::overlap(state, 32, ctx.offset(), ctx_len)
        || mem::overlap(data, u64::from(data_len), ctx.offset(), ctx_len)
    {
        return ctx.finish(Status::Range);
    }
    {
        // SAFETY: `mem::bytes` and `mem::state_mut` check range, floor and alignment. The ranges do
        // not overlap each other or the context block (checked above), so the mutable state is the
        // only reference to its bytes. THREAD: the caller passes offsets inside its own scratch
        // arena, so no other thread writes them during the call.
        let blocks = match unsafe { mem::bytes(data, data_len) } {
            Ok(b) => b,
            Err(s) => return ctx.finish(s),
        };
        // SAFETY: as above.
        let st = match unsafe { mem::state_mut(state) } {
            Ok(s) => s,
            Err(s) => return ctx.finish(s),
        };
        // DETERMINISM: integer-only; additions wrap because SHA-256 is defined modulo 2^32.
        sk_core::sha256::compress(st, blocks);
    }
    ctx.add_counter(layout_gen::COUNTER_SHA256_BLOCKS, n_blocks);
    ctx.finish(Status::Ok)
}

/// Checksums `n_words` `u16` words at `data` (plan 4.2) and adds `n_words` to counter 2.
///
/// `data` is 2-byte aligned. Returns the checksum; on a bad argument it returns 0 and the status is
/// in `lastError` (a checksum can be 0, so the caller reads `lastError`).
// SAFETY: no other item of the module or its imports is named `tk_checksum_u16`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_checksum_u16(ctx: u32, data: u32, n_words: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else { return 0 };
    if n_words > MAX_CHECKSUM_WORDS {
        ctx.finish(Status::CountAboveLimit);
        return 0;
    }
    let sum = {
        // SAFETY: `mem::words_u16` checks range, floor and alignment. THREAD: the caller passes a range
        // that no other thread writes while the kernel reads it.
        let words = match unsafe { mem::words_u16(data, n_words) } {
            Ok(w) => w,
            Err(s) => {
                ctx.finish(s);
                return 0;
            }
        };
        tk_core::checksum_u16(words)
    };
    ctx.add_counter(layout_gen::COUNTER_CHECKSUM_WORDS, n_words);
    ctx.finish(Status::Ok);
    sum
}

/// Runs the stack probe of plan 4.2 at `depth` levels (at most 24) with `seed` and the worker
/// index from the context block. Returns the mismatch count (0 expected) and adds the words read,
/// `depth` x 2,048, to counter 1. On a bad argument it returns 0 with the status in `lastError`.
// SAFETY: no other item of the module or its imports is named `tk_stack_probe`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_stack_probe(ctx: u32, depth: u32, seed: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else { return 0 };
    if depth > selftest::MAX_DEPTH {
        ctx.finish(Status::CountAboveLimit);
        return 0;
    }
    let mismatches = selftest::stack_probe(depth, seed, ctx.worker_index());
    ctx.add_counter(
        layout_gen::COUNTER_STACK_PROBE_READS,
        depth * selftest::FRAME_WORDS as u32,
    );
    ctx.finish(Status::Ok);
    mismatches
}

/// The shift that says a source tile has no value.
const NO_VALUE_SHIFT: u32 = 255;

/// Whether a square tile fits a slot. The width is looked at first, because the square of any `u32` times
/// two leaves `u64`.
fn fits_slot(cols: u32, cell_bytes: u32) -> bool {
    cols <= MAX_TILE_BYTES
        && u64::from(cols) * u64::from(cols) * u64::from(cell_bytes) <= MAX_TILE_BYTES.into()
}

/// Refuses ranges, each an offset and a length, of which two share a byte.
fn apart(ranges: &[(u32, u32)]) -> Result<(), Status> {
    for (i, &(a, a_len)) in ranges.iter().enumerate() {
        for &(b, b_len) in &ranges[i + 1..] {
            if a_len > 0 && b_len > 0 && mem::overlap(a, a_len.into(), b, b_len.into()) {
                return Err(Status::Range);
            }
        }
    }
    Ok(())
}

/// Reads and checks the parameters at `params`: the sizes fit a tile, and no two ranges overlap.
/// `decodes` says whether `staging` counts.
fn codec_params(ctx: Ctx, params: u32, decodes: bool) -> Result<TileCodecParams, Status> {
    let p: TileCodecParams = mem::params(params)?;
    let row = u64::from(p.cols) * u64::from(p.cell_bytes);
    if p.src_bytes > MAX_TILE_BYTES + MAX_PAYLOAD_EXCESS || p.dst_bytes > MAX_TILE_BYTES {
        return Err(Status::CountAboveLimit);
    }
    let predictor = p.codec & 15;
    let is_known = predictor <= 2 && p.codec >> 4 <= 1 && !(predictor == 2 && p.cell_bytes != 2);
    let is_whole = row > 0 && u64::from(p.dst_bytes) % row == 0;
    if !matches!(p.cell_bytes, 1 | 2) || !is_known || !is_whole {
        return Err(Status::BadParams);
    }
    let bytes = [
        p.src_bytes,
        p.dst_bytes,
        if decodes && predictor == 2 { p.dst_bytes } else { 0 },
    ];
    apart(&[
        (p.src, bytes[0]),
        (p.dst, bytes[1]),
        (p.staging, bytes[2]),
        (params, size_of::<TileCodecParams>() as u32),
        (ctx.offset(), mem::CTX_BYTES),
    ])?;
    Ok(p)
}

/// Unpacks the payload at `src` into `out`, which it must fill.
fn unpack(p: &TileCodecParams, out: u32) -> Result<(), Status> {
    // SAFETY: `codec_params` found that no two ranges of the call overlap, so the writable one is the
    // only reference to its bytes. THREAD: `src` and `staging` are the worker's scratch, and `dst` is a
    // slot that the worker claimed and that no other thread reads before it is marked as loaded.
    let (src, out) = unsafe { (mem::bytes(p.src, p.src_bytes)?, mem::bytes_mut(out, p.dst_bytes)?) };
    if p.codec >> 4 == 1 {
        return inflate::inflate(src, out).map_err(|_| Status::Corrupt);
    }
    if src.len() != out.len() {
        return Err(Status::Corrupt);
    }
    out.copy_from_slice(src);
    Ok(())
}

fn decode_tile(p: &TileCodecParams) -> Result<(), Status> {
    let cols = p.cols as usize;
    match (p.codec & 15, p.cell_bytes) {
        (0, _) => unpack(p, p.dst)?,
        (1, 1) => {
            unpack(p, p.dst)?;
            // SAFETY: as in `unpack`, whose references are gone.
            predictor::ungradient_u8(unsafe { mem::bytes_mut(p.dst, p.dst_bytes)? }, cols);
        }
        (1, _) => {
            unpack(p, p.dst)?;
            // SAFETY: as in `unpack`, whose references are gone.
            predictor::ungradient_u16(unsafe { mem::words_u16_mut(p.dst, p.dst_bytes / 2)? }, cols);
        }
        _ => {
            unpack(p, p.staging)?;
            // SAFETY: as in `unpack`, whose references are gone; `staging` and `dst` do not overlap.
            let (planes, cells) = unsafe {
                (
                    mem::bytes(p.staging, p.dst_bytes)?,
                    mem::words_u16_mut(p.dst, p.dst_bytes / 2)?,
                )
            };
            predictor::join_planes(planes, cells);
            predictor::ungradient_u16(cells, cols);
        }
    }
    if p.check_crc == 1 {
        // SAFETY: as in `unpack`; no writable reference is alive any more.
        let found = crc32::crc32(unsafe { mem::bytes(p.dst, p.dst_bytes)? });
        if found != p.crc {
            return Err(Status::Corrupt);
        }
    }
    Ok(())
}

/// Decodes one tile of a grid file (M2 plan 4.12): unpacks the payload, undoes the predictor and, when
/// asked, compares the CRC. `params` is a `TileCodecParams`.
///
/// Returns a status; after `Corrupt` the tile's bytes are not defined, and nothing outside it is
/// written. Adds to the counters `tilesDecoded`, `decodeBytesIn` and `decodeBytesOut`.
// SAFETY: no other item of the module or its imports is named `tk_tile_decode`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_tile_decode(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    let p = match codec_params(ctx, params, true) {
        Ok(p) => p,
        Err(s) => return ctx.finish(s),
    };
    if let Err(s) = decode_tile(&p) {
        return ctx.finish(s);
    }
    ctx.add_counter(layout_gen::COUNTER_TILES_DECODED, 1);
    ctx.add_counter(layout_gen::COUNTER_DECODE_BYTES_IN, p.src_bytes);
    ctx.add_counter(layout_gen::COUNTER_DECODE_BYTES_OUT, p.dst_bytes);
    ctx.finish(Status::Ok)
}

fn filter_tile(p: &TileCodecParams) -> Result<(), Status> {
    if p.src_bytes != p.dst_bytes || p.codec >> 4 != 0 {
        return Err(Status::BadParams);
    }
    let cols = p.cols as usize;
    // SAFETY: `codec_params` found that no two ranges of the call overlap. THREAD: `src` is a tile that
    // the worker holds, and `dst` its scratch.
    unsafe {
        let out = mem::bytes_mut(p.dst, p.dst_bytes)?;
        match (p.codec, p.cell_bytes) {
            (0, _) => out.copy_from_slice(mem::bytes(p.src, p.src_bytes)?),
            (_, 1) => predictor::gradient_u8(mem::bytes(p.src, p.src_bytes)?, cols, out),
            _ => {
                let cells = mem::words_u16(p.src, p.src_bytes / 2)?;
                predictor::gradient_u16(cells, cols, p.codec == 2, out);
            }
        }
    }
    Ok(())
}

/// Applies the predictor `codec` to the tile at `src`, ready to compress (M2 plan 4.12). `params` is a
/// `TileCodecParams` whose two sizes are equal. Returns a status.
// SAFETY: no other item of the module or its imports is named `tk_tile_filter`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_tile_filter(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match codec_params(ctx, params, false).and_then(|p| filter_tile(&p)) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// The CRC-32 of `length` bytes at `offset`; on a bad argument it returns 0 with the status in
/// `lastError`.
// SAFETY: no other item of the module or its imports is named `tk_crc32`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_crc32(ctx: u32, offset: u32, length: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else { return 0 };
    if length > MAX_CRC_BYTES {
        ctx.finish(Status::CountAboveLimit);
        return 0;
    }
    // SAFETY: `mem::bytes` checks the range. THREAD: the caller passes a range that no other thread
    // writes while the kernel reads it.
    let crc = match unsafe { mem::bytes(offset, length) } {
        Ok(bytes) => crc32::crc32(bytes),
        Err(s) => {
            ctx.finish(s);
            return 0;
        }
    };
    ctx.finish(Status::Ok);
    crc
}

/// Makes a tile by the `PyramidParams` at `params`; returns the number of its cells.
fn reduce_tile(ctx: Ctx, params: u32) -> Result<u32, Status> {
    let p: PyramidParams = mem::params(params)?;
    let is_rule = p.rule == 1 || (p.rule == 0 && p.cell_bytes == 2);
    if !matches!(p.cell_bytes, 1 | 2) || !is_rule || p.cols == 0 || !p.cols.is_multiple_of(2) {
        return Err(Status::BadParams);
    }
    if !fits_slot(p.cols, p.cell_bytes) {
        return Err(Status::CountAboveLimit);
    }
    let cells = p.cols * p.cols;
    let bytes = cells * p.cell_bytes;
    let children = [
        (p.sw_src, p.sw_base, p.sw_shift),
        (p.se_src, p.se_base, p.se_shift),
        (p.nw_src, p.nw_base, p.nw_shift),
        (p.ne_src, p.ne_base, p.ne_shift),
    ];
    for (src, base, shift) in children {
        // Heights in this range cannot leave `i32`, whatever the cells hold.
        let is_height = (pyramid::MIN_BASE..=pyramid::MAX_BASE).contains(&base);
        if src != 0 && (!is_height || shift > pyramid::MAX_SHIFT) {
            return Err(Status::BadParams);
        }
        apart(&[
            (src, if src == 0 { 0 } else { bytes }),
            (p.dst, bytes),
            (p.result, size_of::<PyramidResult>() as u32),
            (params, size_of::<PyramidParams>() as u32),
            (ctx.offset(), mem::CTX_BYTES),
        ])?;
    }
    let cols = p.cols as usize;
    // SAFETY: every child is apart from the new tile and the result (checked above); children may be the
    // same tile, which is only read. THREAD: the caller holds the children and owns `dst` and `result`.
    let made = unsafe {
        if p.cell_bytes == 2 {
            let child = |i: usize| -> Result<Option<pyramid::Child>, Status> {
                let (src, base, shift) = children[i];
                if src == 0 {
                    return Ok(None);
                }
                let cells = mem::words_u16(src, cells)?;
                Ok(Some(pyramid::Child { cells, base, shift }))
            };
            let from = [child(0)?, child(1)?, child(2)?, child(3)?];
            let rule = if p.rule == 1 {
                pyramid::Rule::Max
            } else {
                pyramid::Rule::Mean
            };
            pyramid::reduce_u16(&from, cols, rule, mem::words_u16_mut(p.dst, cells)?)
        } else {
            let child = |i: usize| -> Result<Option<&[u8]>, Status> {
                let src = children[i].0;
                if src == 0 {
                    Ok(None)
                } else {
                    mem::bytes(src, bytes).map(Some)
                }
            };
            let from = [child(0)?, child(1)?, child(2)?, child(3)?];
            pyramid::reduce_max_u8(&from, cols, mem::bytes_mut(p.dst, bytes)?)
        }
    };
    let result = PyramidResult {
        base: made.base,
        shift: made.shift,
        min_q: made.min_q,
        max_q: made.max_q,
        valid: made.valid,
    };
    // SAFETY: the range of the result is apart from every other (checked above).
    unsafe { mem::write_record(p.result, result)? };
    Ok(cells)
}

/// Makes one tile of a coarser level from the four below it (M2 plan 4.12). `params` is a
/// `PyramidParams`. Returns a status, writes a `PyramidResult` and adds the cells of the new tile to the
/// counter `pyramidCells`.
// SAFETY: no other item of the module or its imports is named `tk_pyramid_reduce`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_pyramid_reduce(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match reduce_tile(ctx, params) {
        Ok(cells) => {
            ctx.add_counter(layout_gen::COUNTER_PYRAMID_CELLS, cells);
            ctx.finish(Status::Ok)
        }
        Err(s) => ctx.finish(s),
    }
}

/// Makes a tile by the `UpsampleParams` at `params`.
fn upsample_tile(ctx: Ctx, params: u32) -> Result<(), Status> {
    let p: UpsampleParams = mem::params(params)?;
    if !matches!(p.cell_bytes, 1 | 2) || p.cols == 0 || !(1..=upsample::MAX_STEPS).contains(&p.steps) {
        return Err(Status::BadParams);
    }
    if !fits_slot(p.cols, p.cell_bytes) {
        return Err(Status::CountAboveLimit);
    }
    let cells = p.cols * p.cols;
    let bytes = cells * p.cell_bytes;
    // The four sources hold every coarse cell that the kernel reads: it stops at `last_col`, `last_row`.
    if p.last_col.max(p.last_row) >= 2 * p.cols || p.col0.max(p.row0) > (2 * p.cols) << p.steps {
        return Err(Status::BadParams);
    }
    let sources = [
        (p.sw_src, p.sw_base, p.sw_shift),
        (p.se_src, p.se_base, p.se_shift),
        (p.nw_src, p.nw_base, p.nw_shift),
        (p.ne_src, p.ne_base, p.ne_shift),
    ];
    for (src, base, shift) in sources {
        let is_height = (pyramid::MIN_BASE..=pyramid::MAX_BASE).contains(&base);
        let is_empty = src == 0 && shift == NO_VALUE_SHIFT;
        let is_byte = p.cell_bytes == 1 && (0..=255).contains(&base) && shift == 0;
        if !(is_empty || is_byte || p.cell_bytes == 2 && is_height && shift <= pyramid::MAX_SHIFT) {
            return Err(Status::BadParams);
        }
        apart(&[
            (src, if src == 0 { 0 } else { bytes }),
            (p.dst, bytes),
            (p.result, size_of::<PyramidResult>() as u32),
            (params, size_of::<UpsampleParams>() as u32),
            (ctx.offset(), mem::CTX_BYTES),
        ])?;
    }
    let place = upsample::Place {
        cols: p.cols as usize,
        steps: p.steps,
        col0: p.col0 as usize,
        row0: p.row0 as usize,
        last_col: p.last_col as usize,
        last_row: p.last_row as usize,
    };
    // SAFETY: every source is apart from the new tile and the result (checked above); sources may be the
    // same tile, which is only read. THREAD: the caller holds the sources and owns `dst` and `result`.
    let made = unsafe {
        if p.cell_bytes == 2 {
            let source = |i: usize| -> Result<Source<u16>, Status> {
                Ok(match sources[i] {
                    (0, _, NO_VALUE_SHIFT) => Source::Empty,
                    (0, base, _) => Source::Constant(base),
                    (src, base, shift) => Source::Cells(mem::words_u16(src, cells)?, base, shift),
                })
            };
            let from = [source(0)?, source(1)?, source(2)?, source(3)?];
            upsample::heights(&from, &place, mem::words_u16_mut(p.dst, cells)?)
        } else {
            let source = |i: usize| -> Result<Source<u8>, Status> {
                Ok(match sources[i] {
                    (0, _, NO_VALUE_SHIFT) => Source::Empty,
                    (0, base, _) => Source::Constant(base),
                    (src, ..) => Source::Cells(mem::bytes(src, bytes)?, 0, 0),
                })
            };
            let from = [source(0)?, source(1)?, source(2)?, source(3)?];
            upsample::nearest_u8(&from, &place, mem::bytes_mut(p.dst, bytes)?)
        }
    };
    let result = PyramidResult {
        base: made.base,
        shift: made.shift,
        min_q: made.min_q,
        max_q: made.max_q,
        valid: made.valid,
    };
    // SAFETY: the range of the result is apart from every other (checked above).
    unsafe { mem::write_record(p.result, result) }
}

/// Makes one tile of a finer level from the coarser ones under it (M2 plan 4.12). `params` is an
/// `UpsampleParams`. Returns a status, writes a `PyramidResult` and adds 1 to the counter
/// `virtualTiles`.
// SAFETY: no other item of the module or its imports is named `tk_tile_upsample`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_tile_upsample(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match upsample_tile(ctx, params) {
        Ok(()) => {
            ctx.add_counter(layout_gen::COUNTER_VIRTUAL_TILES, 1);
            ctx.finish(Status::Ok)
        }
        Err(s) => ctx.finish(s),
    }
}

/// Most pairs of a `tk_los_batch` call: they and their answers fit the scratch of a worker.
pub const MAX_LOS_PAIRS: u32 = 16_384;

/// Widest frame of a level, in cells.
const MAX_FRAME_CELLS: u32 = 65_536;

/// The checked parameters of a sight line call.
struct LosCall {
    params: LosParams,
    rules: los::Rules,
    tiles: PinnedTiles,
}

/// Reads and checks the parameters at `offset`. The tiles are checked when a ray enters them.
fn los_call(ctx: Ctx, offset: u32) -> Result<LosCall, Status> {
    let params: LosParams = mem::params(offset)?;
    let p = &params;
    if p.count > MAX_LOS_PAIRS || p.out_bytes > layout_gen::POOL_BLOCK_BYTES {
        return Err(Status::CountAboveLimit);
    }
    let is_frame = |cells: u32| (1..=MAX_FRAME_CELLS).contains(&cells);
    let is_cell = (1..=los::MAX_CELL_MM).contains(&p.cell_mm);
    if !is_frame(p.cols) || !is_frame(p.rows) || !is_cell || p.flags > 3 {
        return Err(Status::BadParams);
    }
    let pair_bytes = p.count * size_of::<LosPair>() as u32;
    let out = (p.out, p.out_bytes);
    apart(&[(p.pairs, pair_bytes), out])?;
    apart(&[(p.margins, size_of::<[u32; 16]>() as u32), out])?;
    apart(&[(offset, size_of::<LosParams>() as u32), out])?;
    apart(&[(ctx.offset(), mem::CTX_BYTES), out])?;
    let tables = (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES);
    apart(&[tables, out])?;
    mem::words_range(p.pairs, pair_bytes)?;
    mem::words_range(p.out, p.out_bytes)?;
    let margins = margins_at(p.margins)?;
    let tiles_along = |cells: u32| cells.div_ceil(1 << TILE_LOG2);
    let tiles = PinnedTiles::new(
        p.ground_page,
        [p.surface_page, p.canopy_page],
        tiles_along(p.cols) * tiles_along(p.rows),
        [out, (0, 0), (0, 0), (0, 0)],
    )?;
    let rules = los::Rules {
        cell_mm: p.cell_mm,
        is_curved: p.flags & 1 != 0,
        stops_early: p.flags & 2 != 0,
        margins,
    };
    Ok(LosCall { params, rules, tiles })
}

impl LosCall {
    /// The checked pair `i`.
    fn pair(&self, i: u32) -> Result<los::Pair, Status> {
        let p: LosPair = mem::params(self.params.pairs + i * size_of::<LosPair>() as u32)?;
        let is_inside = |x: i32, y: i32| {
            (0..self.params.cols as i32).contains(&x) && (0..self.params.rows as i32).contains(&y)
        };
        let pair = los::Pair {
            a: (p.ax, p.ay),
            b: (p.bx, p.by),
            eye_a: p.eye_a_mm,
            tgt_b: p.tgt_b_mm,
            eye_b: p.eye_b_mm,
            tgt_a: p.tgt_a_mm,
        };
        if !is_inside(p.ax, p.ay) || !is_inside(p.bx, p.by) || !los::check(&pair, &self.rules) {
            return Err(Status::BadParams);
        }
        Ok(pair)
    }
}

fn los_batch(ctx: Ctx, params: u32) -> Result<(), Status> {
    const STRIDE: u32 = 2 * size_of::<LosOut>() as u32;
    let call = los_call(ctx, params)?;
    let p = &call.params;
    if p.out_bytes != p.count * STRIDE {
        return Err(Status::BadParams);
    }
    let mut cursor = TileCursor::new(call.tiles, p.cols);
    let (mut steps, mut early_exits, mut unknown_rays) = (0u32, 0, 0);
    for i in 0..p.count {
        let (from_a, from_b) = los::sight(&mut cursor, &call.pair(i)?, &call.rules);
        if cursor.is_missing {
            return Err(Status::BadParams);
        }
        let is_unknown = from_a.flags & los::UNKNOWN != 0;
        let is_stopped = from_a.flags & los::STOPPED != 0;
        // The step at a target is not sampled.
        steps = steps.wrapping_add(u32::from(from_a.steps) - u32::from(!is_unknown && !is_stopped));
        early_exits += u32::from(is_stopped);
        unknown_rays += u32::from(is_unknown);
        for (end, sight) in [(0, from_a), (1, from_b.unwrap_or_default())] {
            let record = LosOut {
                min_clear_mm: sight.min_clear,
                required_mm: sight.required,
                crit_step: sight.crit_step,
                first_block_step: sight.first_block,
                flags: sight.flags,
                rank: sight.rank,
                steps: sight.steps,
            };
            // SAFETY: `los_call` found that the output touches nothing that the call reads, and the tiles
            // check it as they are found. THREAD: the caller owns the range.
            unsafe { mem::write_record(p.out + i * STRIDE + end * (STRIDE / 2), record)? };
        }
    }
    ctx.add_counter(layout_gen::COUNTER_LOS_RAYS, p.count);
    ctx.add_counter(layout_gen::COUNTER_LOS_STEPS, steps);
    ctx.add_counter(layout_gen::COUNTER_LOS_EARLY_EXITS, early_exits);
    ctx.add_counter(layout_gen::COUNTER_UNKNOWN_RAYS, unknown_rays);
    ctx.add_counter(layout_gen::COUNTER_CURSOR_TILE_SWITCHES, cursor.switches);
    Ok(())
}

/// Answers for each `LosPair` of a batch what its ends see of each other (M2 plan 4.5, 4.6). `params` is a
/// `LosParams`; every tile that a ray enters is pinned, or the call is refused.
///
/// Returns a status. Adds to the counters `losRays`, `losSteps`, `losEarlyExits`, `unknownRays` and
/// `cursorTileSwitches`.
// SAFETY: no other item of the module or its imports is named `tk_los_batch`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_los_batch(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match los_batch(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

fn los_profile(ctx: Ctx, params: u32) -> Result<(), Status> {
    const STRIDE: u32 = size_of::<[i32; 2]>() as u32;
    let call = los_call(ctx, params)?;
    let p = &call.params;
    if p.count != 1 {
        return Err(Status::BadParams);
    }
    let pair = call.pair(0)?;
    let len = los::profile_len(&pair);
    if p.out_bytes != len * STRIDE {
        return Err(Status::BadParams);
    }
    let mut cursor = TileCursor::new(call.tiles, p.cols);
    let mut written = Ok(());
    los::profile(&mut cursor, &pair, &call.rules, |k, block, line| {
        // SAFETY: as in `los_batch`.
        written = written.and(unsafe { mem::write_record(p.out + k * STRIDE, [block, line]) });
    });
    written?;
    if cursor.is_missing {
        return Err(Status::BadParams);
    }
    ctx.add_counter(layout_gen::COUNTER_LOS_RAYS, 1);
    ctx.add_counter(layout_gen::COUNTER_LOS_STEPS, len - 2);
    ctx.add_counter(layout_gen::COUNTER_CURSOR_TILE_SWITCHES, cursor.switches);
    Ok(())
}

/// Writes for each step of the one `LosPair` the height of what blocks and that of the line, as two `i32`
/// (M2 plan 4.5). `params` is a `LosParams` as for `tk_los_batch`.
///
/// Returns a status. Adds to the counters `losRays`, `losSteps` and `cursorTileSwitches`.
// SAFETY: no other item of the module or its imports is named `tk_los_profile`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_los_profile(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match los_profile(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// Most parts of an eighth of the circle.
const MAX_SECTORS: u32 = 64;

/// The bits of `ViewshedParams::flags`.
const CURVED: u32 = 1;
const LIMITED: u32 = 2;
const HIGHEST: u32 = 4;

/// Whether two vectors to limits are ones that the kernel can turn between.
fn are_limits(limits: &[(i32, i32); 2]) -> bool {
    let part = -viewshed_r2::MAX_LIMIT..=viewshed_r2::MAX_LIMIT;
    let is_limit = |v: &(i32, i32)| *v != (0, 0) && part.contains(&v.0) && part.contains(&v.1);
    limits.iter().all(is_limit)
}

/// The checked parameters of a viewshed call.
struct ViewCall {
    params: ViewshedParams,
    place: window::Place,
    view: viewshed_r2::View,
    /// Cells of the window, and tiles that it touches.
    cells: u32,
    tiles: u32,
    /// The blocking heights, what is under them, the ranks and the texels, as offsets and lengths.
    parts: [(u32, u32); 4],
}

/// Reads and checks the parameters at `offset`; the chunk is checked by the caller.
fn view_call(ctx: Ctx, offset: u32) -> Result<ViewCall, Status> {
    let params: ViewshedParams = mem::params(offset)?;
    let p = &params;
    let is_frame = |cells: u32| (1..=MAX_FRAME_CELLS).contains(&cells);
    let is_circle = (1..=viewshed_r2::MAX_RADIUS).contains(&p.radius_cells)
        && (1..=los::MAX_CELL_MM).contains(&p.cell_mm)
        && i64::from(p.radius_cells) * i64::from(p.cell_mm) <= los::MAX_LENGTH_MM
        && p.inner_radius_cells <= p.radius_cells
        && (1..=MAX_SECTORS).contains(&p.sectors_per_octant)
        && p.eye_mm <= los::MAX_ABOVE_MM as u32;
    // The window lies on the frame, holds the observer and leaves out what is beyond the radius.
    let is_span = |first: u32, count: u32, observer: u32, frame: u32| {
        first <= observer
            && first < frame
            && count <= frame - first
            && observer - first < count
            && observer - first <= p.radius_cells
            && count - 1 - (observer - first) <= p.radius_cells
    };
    let limits = [(p.lim_lx, p.lim_ly), (p.lim_rx, p.lim_ry)];
    if !is_frame(p.cols)
        || !is_frame(p.rows)
        || p.flags > CURVED + LIMITED + HIGHEST
        || !is_circle
        || !is_span(p.win_col, p.win_cols, p.obs_col, p.cols)
        || !is_span(p.win_row, p.win_rows, p.obs_row, p.rows)
        || p.flags & LIMITED != 0 && !are_limits(&limits)
    {
        return Err(Status::BadParams);
    }
    let cells = p.win_cols * p.win_rows;
    let tiles_along = |first: u32, count: u32| ((first + count - 1) >> TILE_LOG2) - (first >> TILE_LOG2) + 1;
    let tiles = tiles_along(p.win_col, p.win_cols) * tiles_along(p.win_row, p.win_rows);
    let under = if p.flags & HIGHEST != 0 { 4 * cells } else { cells };
    let parts = [
        (p.blk, 4 * cells),
        (p.obj, under),
        (p.ranks, tiles),
        (p.out, 4 * cells),
    ];
    let [blk, obj, ranks, out] = parts;
    let record = (offset, size_of::<ViewshedParams>() as u32);
    let tables = (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES);
    apart(&[
        blk,
        obj,
        ranks,
        out,
        record,
        (ctx.offset(), mem::CTX_BYTES),
        tables,
    ])?;
    let under_align = if p.flags & HIGHEST != 0 { 4 } else { 1 };
    for ((at, len), align) in parts.into_iter().zip([4, under_align, 1, 4]) {
        mem::range(at, len, align)?;
    }
    let place = window::Place {
        frame_cols: p.cols,
        first: (p.win_col as i32, p.win_row as i32),
        size: (p.win_cols as i32, p.win_rows as i32),
        observer: (p.obs_col as i32, p.obs_row as i32),
        cell_mm: p.cell_mm,
        is_curved: p.flags & CURVED != 0,
    };
    let view = viewshed_r2::View {
        eye_mm: p.eye_mm as i32,
        radius: p.radius_cells,
        inner: p.inner_radius_cells,
        limits: (p.flags & LIMITED != 0).then_some(limits),
    };
    Ok(ViewCall {
        params,
        place,
        view,
        cells,
        tiles,
        parts,
    })
}

fn window_build(ctx: Ctx, params: u32) -> Result<(), Status> {
    let call = view_call(ctx, params)?;
    let p = &call.params;
    if p.first > p.end || p.end > p.win_rows {
        return Err(Status::BadParams);
    }
    let frame_tiles = p.cols.div_ceil(1 << TILE_LOG2) * p.rows.div_ceil(1 << TILE_LOG2);
    let pinned = |page, objects| PinnedTiles::new(page, objects, frame_tiles, call.parts);
    let tiles = pinned(p.ground_page, [p.surface_page, p.canopy_page])?;
    let is_highest = p.flags & HIGHEST != 0;
    let mean = if is_highest {
        Some(pinned(p.mean_page, [NO_PAGE; 2])?)
    } else {
        None
    };
    let cols = p.win_cols;
    for row in p.first..p.end {
        let at = row * cols;
        // SAFETY: `view_call` found the parts of the window apart from each other and from all that is read,
        // and a tile that lies in one is refused. THREAD: each row belongs to one chunk, which one worker does.
        let (blocking, mut ground) = unsafe {
            let ground = match mean {
                Some(mean) => window::Ground::Own(mem::words_i32_mut(p.obj + 4 * at, cols)?, mean),
                None => window::Ground::Objects(mem::bytes_mut(p.obj + at, cols)?),
            };
            mem::words_i32_mut(p.out + 4 * at, cols)?.fill(viewshed_r2::NOT_COMPUTED as i32);
            (mem::words_i32_mut(p.blk + 4 * at, cols)?, ground)
        };
        let frame_row = p.win_row + row;
        window::build_row(&tiles, &call.place, frame_row as i32, blocking, &mut ground)
            .ok_or(Status::BadParams)?;
        // The first row in a row of tiles writes their ranks.
        if row == 0 || frame_row.is_multiple_of(1 << TILE_LOG2) {
            let west = p.win_col >> TILE_LOG2;
            let count = ((p.win_col + cols - 1) >> TILE_LOG2) - west + 1;
            let tile_row = frame_row >> TILE_LOG2;
            let first = tile_row * p.cols.div_ceil(1 << TILE_LOG2) + west;
            let to = p.ranks + (tile_row - (p.win_row >> TILE_LOG2)) * count;
            // SAFETY: as above.
            for (rank, index) in unsafe { mem::bytes_mut(to, count)? }.iter_mut().zip(first..) {
                *rank = window::tile_rank(&tiles, index).ok_or(Status::BadParams)?;
            }
        }
    }
    ctx.add_counter(layout_gen::COUNTER_WINDOW_CELLS, (p.end - p.first) * cols);
    Ok(())
}

/// Copies the rows `first` to `end` of the window of a viewshed from pinned tiles, and marks their texels as
/// not computed (M2 plan 4.10). `params` is a `ViewshedParams`; the rows of a window may be shared out.
///
/// Returns a status. Adds to the counter `windowCells`.
// SAFETY: no other item of the module or its imports is named `tk_window_build`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_window_build(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match window_build(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// The window of a call with what is in it, and the place of its texels.
fn built_window(call: &ViewCall) -> Result<(viewshed_r2::Window<'_>, SharedWords), Status> {
    let p = &call.params;
    // SAFETY: the parts are apart from each other (`view_call`). THREAD: the window is built before any
    // cell is answered, and nobody writes it any more; each texel is written by the one chunk that owns it.
    unsafe {
        let window = viewshed_r2::Window {
            place: call.place,
            blocking: mem::words_i32(p.blk, call.cells)?,
            ground: if p.flags & HIGHEST != 0 {
                viewshed_r2::Ground::Own(mem::words_i32(p.obj, call.cells)?)
            } else {
                viewshed_r2::Ground::Objects(mem::bytes(p.obj, call.cells)?)
            },
            ranks: mem::bytes(p.ranks, call.tiles)?,
        };
        Ok((window, SharedWords::new(p.out, call.cells)?))
    }
}

fn viewshed_r2_sectors(ctx: Ctx, params: u32) -> Result<(), Status> {
    let call = view_call(ctx, params)?;
    let p = &call.params;
    if p.first > p.end || p.end > 8 * p.sectors_per_octant {
        return Err(Status::BadParams);
    }
    let (window, out) = built_window(&call)?;
    let mut put = |cell: usize, texel: u32| out.put(cell, texel);
    let add = |counts: viewshed_r2::Counts| {
        ctx.add_counter(layout_gen::COUNTER_R2_SAMPLES, counts.samples);
        ctx.add_counter(layout_gen::COUNTER_R2_CELLS, counts.cells);
        ctx.add_counter(layout_gen::COUNTER_R2_HORIZON_UPDATES, counts.horizon_updates);
    };
    if p.first == 0 && p.end > 0 {
        add(viewshed_r2::observer_cell(&window, &call.view, &mut put));
    }
    for sector in p.first..p.end {
        let (octant, from, end) = viewshed_r2::octant_rays(sector, p.sectors_per_octant, p.radius_cells);
        add(viewshed_r2::walk_rays(
            &window, &call.view, octant, from, end, &mut put,
        ));
    }
    Ok(())
}

/// Answers for the cells that the sectors `first` to `end` own from which height a target is seen (M2 plan
/// 4.7). `params` is a `ViewshedParams` whose window is built; sectors may run at the same time.
///
/// Returns a status. Adds to the counters `r2Samples`, `r2Cells` and `r2HorizonUpdates`.
// SAFETY: no other item of the module or its imports is named `tk_viewshed_r2_sector`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_viewshed_r2_sector(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match viewshed_r2_sectors(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// The checked margins at `offset`.
fn margins_at(offset: u32) -> Result<[u32; 16], Status> {
    let margins: [u32; 16] = mem::params(offset)?;
    if margins.iter().any(|&mm| mm > los::MAX_MARGIN_MM) {
        return Err(Status::BadParams);
    }
    Ok(margins)
}

const MARGIN_BYTES: u32 = size_of::<[u32; 16]>() as u32;
const NO_TARGET: u32 = u32::MAX;

fn viewshed_r3_rows(ctx: Ctx, params: u32) -> Result<(), Status> {
    let call = view_call(ctx, params)?;
    let p = &call.params;
    let has_target = p.target_mm != NO_TARGET;
    // A sight line goes between the cells of one plane.
    if p.first > p.end
        || p.end > p.win_rows
        || p.flags & HIGHEST != 0
        || has_target && p.target_mm > los::MAX_ABOVE_MM as u32
    {
        return Err(Status::BadParams);
    }
    let margins = if has_target {
        apart(&[(p.margins, MARGIN_BYTES), (p.out, 4 * call.cells)])?;
        margins_at(p.margins)?
    } else {
        [0; 16]
    };
    let rules = los::Rules {
        cell_mm: p.cell_mm,
        is_curved: call.place.is_curved,
        stops_early: false,
        margins,
    };
    let (window, out) = built_window(&call)?;
    let target = has_target.then_some(p.target_mm as i32);
    let mut put = |cell: usize, texel: u32| out.put(cell, texel);
    for row in p.first..p.end {
        let row = (p.win_row + row) as i32;
        let counts = viewshed_r3::answer_row(&window, &call.view, &rules, target, row, &mut put);
        ctx.add_counter(layout_gen::COUNTER_R3_RAYS, counts.rays);
        ctx.add_counter(layout_gen::COUNTER_R3_STEPS, counts.steps);
    }
    Ok(())
}

/// Answers for the cells of the rows `first` to `end` of the window, each by a sight line of its own (M2 plan
/// 4.8). `params` is a `ViewshedParams` whose window is built without curvature: with flag bit 0 the sight
/// lines add it. Rows may run at the same time.
///
/// Returns a status. Adds to the counters `r3Rays` and `r3Steps`.
// SAFETY: no other item of the module or its imports is named `tk_viewshed_r3_rows`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_viewshed_r3_rows(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match viewshed_r3_rows(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// Most texels of a `tk_classify_clearance` call: those of the largest window.
const MAX_TEXELS: u32 = (2 * viewshed_r2::MAX_RADIUS + 1).pow(2);

fn classify_clearance(ctx: Ctx, params: u32) -> Result<(), Status> {
    let p: ClassifyParams = mem::params(params)?;
    if p.count > MAX_TEXELS {
        return Err(Status::CountAboveLimit);
    }
    if p.target_mm > los::MAX_ABOVE_MM as u32 {
        return Err(Status::BadParams);
    }
    let (out, result) = ((p.out, p.count), (p.result, size_of::<ClassifyResult>() as u32));
    apart(&[out, result])?;
    let read = [
        (p.texels, 4 * p.count),
        (p.margins, MARGIN_BYTES),
        (params, size_of::<ClassifyParams>() as u32),
        (ctx.offset(), mem::CTX_BYTES),
        (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES),
    ];
    for part in read {
        apart(&[part, out])?;
        apart(&[part, result])?;
    }
    let margins = margins_at(p.margins)?;
    mem::words_range(p.result, result.1)?;
    // SAFETY: what is written touches nothing that is read, as checked above. THREAD: the caller owns the
    // output, and nobody writes the texels any more.
    unsafe {
        let texels = mem::words_u32(p.texels, p.count)?;
        let tally = classify::classify(
            texels,
            p.target_mm as i32,
            &margins,
            mem::bytes_mut(p.out, p.count)?,
        );
        let record = ClassifyResult {
            seen: tally.seen,
            marginal: tally.marginal,
            hidden: tally.hidden,
            unknown: tally.unknown,
            not_computed: tally.not_computed,
        };
        mem::write_record(p.result, record)
    }
}

/// Writes the class of each texel of a viewshed for a target of one height, and how many cells each class
/// has (M2 plan 4.6). `params` is a `ClassifyParams`.
///
/// Returns a status.
// SAFETY: no other item of the module or its imports is named `tk_classify_clearance`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_classify_clearance(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match classify_clearance(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// Whether a level of a frame is one that the kernels work on.
fn is_level(cols: u32, rows: u32, cell_mm: u32) -> bool {
    let cells = 1..=MAX_FRAME_CELLS;
    cells.contains(&cols) && cells.contains(&rows) && (1..=los::MAX_CELL_MM).contains(&cell_mm)
}

fn slope_band_tile(ctx: Ctx, params: u32) -> Result<(), Status> {
    let p: SlopeParams = mem::params(params)?;
    let along = |cells: u32| cells.div_ceil(1 << TILE_LOG2);
    if !is_level(p.cols, p.rows, p.cell_mm) || p.tile_col >= along(p.cols) || p.tile_row >= along(p.rows) {
        return Err(Status::BadParams);
    }
    let out = (p.dst, TILE_AREA as u32);
    let result = (p.result, size_of::<SlopeResult>() as u32);
    apart(&[out, result])?;
    for part in [
        (params, size_of::<SlopeParams>() as u32),
        (ctx.offset(), mem::CTX_BYTES),
        (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES),
    ] {
        apart(&[part, out])?;
        apart(&[part, result])?;
    }
    mem::words_range(p.result, result.1)?;
    let tiles = PinnedTiles::new(
        p.ground_page,
        [NO_PAGE; 2],
        along(p.cols) * along(p.rows),
        [out, result, (0, 0), (0, 0)],
    )?;
    let place = slope::Place {
        frame: (p.cols, p.rows),
        tile: (p.tile_col, p.tile_row),
        cell_mm: p.cell_mm,
    };
    // SAFETY: the output touches nothing that the call reads: checked above, and for the tiles as they are
    // found. THREAD: the caller owns the output and holds the tiles.
    let bands = unsafe {
        let cells = mem::bytes_mut(out.0, out.1)?;
        let cells: &mut [u8; TILE_AREA] = cells.try_into().map_err(|_| Status::Range)?;
        slope::band_tile(&tiles, &place, cells).ok_or(Status::BadParams)?
    };
    let record = SlopeResult {
        least: bands.least.into(),
        most: bands.most.into(),
        valid: bands.valid,
    };
    // SAFETY: as above.
    unsafe { mem::write_record(p.result, record)? };
    let within = |tile: u32, cells: u32| (cells - (tile << TILE_LOG2)).min(1 << TILE_LOG2);
    let cells = within(p.tile_col, p.cols) * within(p.tile_row, p.rows);
    ctx.add_counter(layout_gen::COUNTER_SLOPE_CELLS, cells);
    Ok(())
}

/// Writes the slope band of each cell of a tile, from its heights and those of the tiles around it (M2 plan
/// 4.11), and a `SlopeResult`. `params` is a `SlopeParams`; the tiles are pinned, or the call is refused.
///
/// Returns a status. Adds to the counter `slopeCells`.
// SAFETY: no other item of the module or its imports is named `tk_slope_band_tile`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_slope_band_tile(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match slope_band_tile(ctx, params) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// Most points of a call: they and their answers fit the scratch of a worker.
const MAX_POINTS: u32 = 16_384;
/// Most stations of a profile.
const MAX_STATIONS: u32 = 2048;

/// Answers the points of a call; `is_line` takes the two points as the ends of a profile.
fn sample_points(ctx: Ctx, params: u32, is_line: bool) -> Result<(), Status> {
    let p: SampleParams = mem::params(params)?;
    if p.count > if is_line { MAX_STATIONS } else { MAX_POINTS } {
        return Err(Status::CountAboveLimit);
    }
    if !is_level(p.cols, p.rows, p.cell_mm) || is_line && p.count < 2 {
        return Err(Status::BadParams);
    }
    const POINT: u32 = size_of::<[i32; 2]>() as u32;
    const STRIDE: u32 = size_of::<SampleOut>() as u32;
    let points = (p.points, POINT * if is_line { 2 } else { p.count });
    let out = (p.out, STRIDE * p.count);
    let tables = (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES);
    for part in [
        points,
        (params, size_of::<SampleParams>() as u32),
        (ctx.offset(), mem::CTX_BYTES),
        tables,
    ] {
        apart(&[part, out])?;
    }
    mem::words_range(points.0, points.1)?;
    mem::words_range(out.0, out.1)?;
    let along = |cells: u32| cells.div_ceil(1 << TILE_LOG2);
    let tiles = PinnedTiles::new(
        p.ground_page,
        [p.surface_page, p.canopy_page],
        along(p.cols) * along(p.rows),
        [out, (0, 0), (0, 0), (0, 0)],
    )?;
    let grid = sample::Grid {
        size: (p.cols as i32, p.rows as i32),
        cell_mm: p.cell_mm.into(),
    };
    let point = |i: u32| -> Result<(i32, i32), Status> {
        let [x, y]: [i32; 2] = mem::params(p.points + POINT * i)?;
        let is_on =
            |mm: i32, cells: u32| (0..=i64::from(cells) * i64::from(p.cell_mm)).contains(&i64::from(mm));
        if is_on(x, p.cols) && is_on(y, p.rows) {
            Ok((x, y))
        } else {
            Err(Status::BadParams)
        }
    };
    let ends = if is_line {
        Some((point(0)?, point(1)?))
    } else {
        None
    };
    let mut cursor = TileCursor::new(tiles, p.cols);
    for i in 0..p.count {
        let at = match ends {
            Some((a, b)) => sample::station(a, b, i, p.count),
            None => {
                let (x, y) = point(i)?;
                (x.into(), y.into())
            }
        };
        let found = sample::sample(&mut cursor, &grid, at);
        if cursor.is_missing {
            return Err(Status::BadParams);
        }
        let record = SampleOut {
            ground_mm: found.ground_mm,
            object_mm: found.object_mm,
            flags: found.flags,
            rank: found.rank,
            reserved: 0,
        };
        // SAFETY: the output touches nothing that the call reads: checked above, and for the tiles as they are
        // found. THREAD: the caller owns the range.
        unsafe { mem::write_record(p.out + STRIDE * i, record)? };
    }
    ctx.add_counter(layout_gen::COUNTER_CURSOR_TILE_SWITCHES, cursor.switches);
    Ok(())
}

/// Writes the ground and what stands on it for `count` points at equal distances along a line (M2 plan 4.13).
/// `params` is a `SampleParams` whose two points are the ends; every tile that a cell beside the line lies in
/// is pinned, or the call is refused.
///
/// Returns a status. Adds to the counter `cursorTileSwitches`.
// SAFETY: no other item of the module or its imports is named `tk_profile`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_profile(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match sample_points(ctx, params, true) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// The same for each of `count` points anywhere on the frame (M2 plan 4.13).
///
/// Returns a status. Adds to the counter `cursorTileSwitches`.
// SAFETY: no other item of the module or its imports is named `tk_sample_points`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_sample_points(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match sample_points(ctx, params, false) {
        Ok(()) => ctx.finish(Status::Ok),
        Err(s) => ctx.finish(s),
    }
}

/// Furthest that a viewshed may lie from the area in which it is counted.
const MAX_AWAY: u32 = 65_536;

/// The viewsheds of a count, each checked: its texels lie in the memory and touch nothing that is written.
fn exposure_views(
    p: &ExposureParams,
    out: (u32, u32),
) -> Result<[Option<ExposureView>; exposure::MAX_VIEWS], Status> {
    mem::words_range(p.views, p.view_count * size_of::<ExposureView>() as u32)?;
    let mut views = [const { None }; exposure::MAX_VIEWS];
    for (i, to) in views.iter_mut().take(p.view_count as usize).enumerate() {
        let view: ExposureView = mem::params(p.views + i as u32 * size_of::<ExposureView>() as u32)?;
        let side = 1..=2 * viewshed_r2::MAX_RADIUS + 1;
        if !side.contains(&view.cols) || !side.contains(&view.rows) {
            return Err(Status::CountAboveLimit);
        }
        if view.col.unsigned_abs() > MAX_AWAY || view.row.unsigned_abs() > MAX_AWAY {
            return Err(Status::BadParams);
        }
        let texels = (view.texels, 4 * view.cols * view.rows);
        apart(&[texels, out])?;
        mem::words_range(texels.0, texels.1)?;
        *to = Some(view);
    }
    Ok(views)
}

fn exposure_accumulate(ctx: Ctx, params: u32) -> Result<u32, Status> {
    let p: ExposureParams = mem::params(params)?;
    if p.view_count > exposure::MAX_VIEWS as u32 || u64::from(p.cols) * u64::from(p.rows) > MAX_TEXELS.into()
    {
        return Err(Status::CountAboveLimit);
    }
    if p.first > p.end || p.end > p.rows || p.target_mm > los::MAX_ABOVE_MM as u32 {
        return Err(Status::BadParams);
    }
    // All of the area, although this call writes only its own rows: other workers write the rest.
    let out = (p.out, 4 * p.cols * p.rows);
    for part in [
        (p.views, p.view_count * size_of::<ExposureView>() as u32),
        (p.margins, MARGIN_BYTES),
        (params, size_of::<ExposureParams>() as u32),
        (ctx.offset(), mem::CTX_BYTES),
        (layout_gen::REGION_TABLES, layout_gen::REGION_TABLES_BYTES),
    ] {
        apart(&[part, out])?;
    }
    let margins = margins_at(p.margins)?;
    mem::words_range(out.0, out.1)?;
    let views = exposure_views(&p, out)?;
    let mut read = 0;
    for row in p.first..p.end {
        // SAFETY: the area touches nothing that is read, as checked above. THREAD: the caller gives each row to
        // one call only.
        let to = unsafe { mem::words_u32_mut(p.out + 4 * row * p.cols, p.cols)? };
        to.fill(0);
        for view in views.iter().flatten() {
            let within = i64::from(row) - i64::from(view.row);
            let Some(at) = u32::try_from(within).ok().filter(|&at| at < view.rows) else {
                continue;
            };
            // SAFETY: the texels lie in the memory, and nobody writes them any more.
            let texels = unsafe { mem::words_u32(view.texels + 4 * at * view.cols, view.cols)? };
            let part = exposure::ViewRow {
                texels,
                col: view.col,
            };
            read += exposure::add_row(part, p.target_mm as i32, &margins, to) as u32;
        }
    }
    Ok(read)
}

/// Counts for each cell of an area by how many observers it is seen, from their viewsheds (M5 plan 4.8).
/// `params` is an `ExposureParams`; the call writes the rows `first` to `end` alone.
///
/// Returns a status. Adds to the counter `exposureCells`.
// SAFETY: no other item of the module or its imports is named `tk_exposure_accumulate`.
#[unsafe(no_mangle)]
pub extern "C" fn tk_exposure_accumulate(ctx: u32, params: u32) -> u32 {
    let Ok(ctx) = mem::ctx(ctx) else {
        return Status::Range as u32;
    };
    match exposure_accumulate(ctx, params) {
        Ok(cells) => {
            ctx.add_counter(layout_gen::COUNTER_EXPOSURE_CELLS, cells);
            ctx.finish(Status::Ok)
        }
        Err(s) => ctx.finish(s),
    }
}
