//! The module's exports: the ABI of M0 plan 7.3 (ABI version 1), listed in `../abi.json`.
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

use crate::mem::{self, Status};
use crate::selftest;

/// ABI version of the export list; the loader refuses a module whose version differs from
/// `abi.generated.ts` (M0 plan 4.4).
pub const ABI_VERSION: u32 = 1;

/// The layout hash of `abi.json` (M0 plan 3.8): the first four bytes, read little-endian, of the
/// SHA-256 of the layout's canonical text. `pnpm kernels:build` computes it from `abi.json` and
/// fails when this value differs, so a layout change cannot ship with a stale module.
pub const LAYOUT_HASH: u32 = 0x31E6_9EF7;

/// Most blocks per `sk_sha256_compress` call: 1,023 blocks and the 32-byte state fit one 64 KiB
/// scratch arena, (65,536 - 64) / 64 (plan 4.1).
pub const MAX_SHA256_BLOCKS: u32 = 1023;

/// Most words per `tk_checksum_u16` call: the 2 MiB of `u16` words in the test region (plan 10.3).
pub const MAX_CHECKSUM_WORDS: u32 = 1_048_576;

/// UNITS: counter slots of the context block (plan 3.8).
const COUNTER_SHA256_BLOCKS: u32 = 0;
/// Counter slot of the stack-probe reads.
const COUNTER_STACK_PROBE_READS: u32 = 1;
/// Counter slot of the checksum words.
const COUNTER_CHECKSUM_WORDS: u32 = 2;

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
    LAYOUT_HASH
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
    ctx.add_counter(COUNTER_SHA256_BLOCKS, n_blocks);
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
        // SAFETY: `mem::words_u16` checks range, floor and alignment. THREAD: the test region and
        // the worker's scratch arena are not written by another thread while a kernel reads them.
        let words = match unsafe { mem::words_u16(data, n_words) } {
            Ok(w) => w,
            Err(s) => {
                ctx.finish(s);
                return 0;
            }
        };
        tk_core::checksum_u16(words)
    };
    ctx.add_counter(COUNTER_CHECKSUM_WORDS, n_words);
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
    ctx.add_counter(COUNTER_STACK_PROBE_READS, depth * selftest::FRAME_WORDS as u32);
    ctx.finish(Status::Ok);
    mismatches
}
