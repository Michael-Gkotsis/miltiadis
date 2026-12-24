//! The module's exports: the ABI of M2 plan 7.3 (ABI version 2), listed in `../abi.json`.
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

use crate::mem::{self, Ctx, Status};
use crate::selftest;
use tk_core::layout_gen::{self, PyramidParams, PyramidResult, TileCodecParams, UpsampleParams};
use tk_core::upsample::{self, Source};
use tk_core::{crc32, inflate, predictor, pyramid};

/// ABI version of the export list; the loader refuses a module whose version differs from
/// `abi.generated.ts` (M0 plan 4.4).
pub const ABI_VERSION: u32 = 2;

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
