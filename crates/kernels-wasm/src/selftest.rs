//! Rust-only self-test kernels (M0 plan 4.2): the stack probe of the private-stack rule (R4 WASM-13).
//!
//! Owns: `stack_probe`, which fills real stack frames and reads them back.
//! Does not own: the checksum self-test kernel (`tk-core`); memory access (`mem.rs`); the export
//! (`exports.rs`). It has no TypeScript reference: it tests the module's stack, which TypeScript
//! does not have.
//! Runs in: the kernel module. No `unsafe`.
//!
//! The frames live in linear memory, on the stack that `__stack_pointer` names. Two workers that
//! share one stack overwrite each other's frames; the probe then counts mismatches (spike S-08, T12).

/// Words in one level's frame: 8 KiB of `u32` (plan 4.2).
pub const FRAME_WORDS: usize = 2048;

/// Deepest recursion an export accepts: 24 levels use 196,608 bytes of the 258,048 above the
/// canary of a private stack (plan 3.8, 4.2).
pub const MAX_DEPTH: u32 = 24;

/// Recurses `depth` levels; each fills an 8 KiB frame with `seed ^ level ^ worker`, calls the next
/// level, then re-reads its frame. Returns the number of words that changed (0 expected).
///
/// Cost: `depth` x 2,048 writes and reads; stack use about `depth` x 8 KiB. `depth` is at most
/// `MAX_DEPTH` (the export checks it).
#[must_use]
pub fn stack_probe(depth: u32, seed: u32, worker: u32) -> u32 {
    if depth == 0 { 0 } else { level(depth, seed, worker) }
}

/// One level; `inline(never)` and `black_box` keep each frame real and in linear memory.
#[inline(never)]
fn level(remaining: u32, seed: u32, worker: u32) -> u32 {
    let word = seed ^ remaining ^ worker;
    let mut frame = [0u32; FRAME_WORDS];
    frame.fill(word);
    // The frame's address escapes, so the compiler keeps it in memory across the call below.
    core::hint::black_box(&mut frame);
    let deeper = if remaining > 1 {
        level(remaining - 1, seed, worker)
    } else {
        0
    };
    let frame = core::hint::black_box(&frame);
    let mut mismatches = 0u32;
    for &slot in frame {
        if slot != word {
            mismatches += 1;
        }
    }
    mismatches + deeper
}
