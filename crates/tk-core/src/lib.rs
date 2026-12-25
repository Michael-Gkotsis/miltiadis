//! Terrain kernels: integer-only routines over flat arrays, shared by the WebAssembly module and the
//! native tests.
//!
//! Owns: the terrain kernel algorithms: the checksum of the start-up self-test (M0 plan 4.2) and the
//! decoding of the tiles of a grid file (`inflate`, `predictor`, `crc32`; M2 plan 4.12), and sight lines
//! (`los`, on the tiles of `tile_cursor`), and viewsheds (`viewshed_r2`, over a `window`).
//! Does not own: memory offsets, exports or `unsafe` (`kernels-wasm`); the TypeScript reference
//! (`terrain/src/kernels/self-test.ts`, from T12).
//! Runs in: the kernel module (wasm32-unknown-unknown) and native tests. `#![no_std]`, no allocator,
//! no statics, no dependencies (shared decisions 3.4; R4 WASM-04, WASM-13, WASM-21).
//!
//! DETERMINISM: integer-only; every wrap is written as a wrapping operation, so the same words give
//! the same bytes in Rust (with overflow checks on) and in the TypeScript reference.
#![no_std]
#![deny(unsafe_code)]

pub mod classify;
pub mod crc32;
pub mod exposure;
pub mod inflate;
mod int;
pub mod layout_gen;
pub mod los;
pub mod predictor;
pub mod pyramid;
pub mod sample;
pub mod slope;
pub mod tile_cursor;
pub mod trig_gen;
pub mod upsample;
pub mod viewshed_r2;
pub mod viewshed_r3;
pub mod window;

/// FNV offset basis: the checksum of no words.
const CHECKSUM_SEED: u32 = 0x811C_9DC5;
/// Odd multiplier, the 32-bit golden ratio, so every input bit reaches the high bits.
const CHECKSUM_MULTIPLIER: u32 = 0x9E37_79B1;

/// Checksums `words` for the kernel self-test (M0 plan 4.2).
///
/// `h = 0x811C9DC5`; for each word `w`: `h = (h ^ w) * 0x9E3779B1 mod 2^32`, then `h ^= h >> 15`.
/// Not a hash for any other use: it only shows that the module reads a region as the reference does.
///
/// Cost: O(n), one multiply per word, no allocation.
/// Known answers (M0 plan 10.3): `[]` gives `0x811C9DC5`, `[1]` gives `0xA877E869`; the vectors
/// test in `kernels-check` checks every row.
#[must_use]
pub fn checksum_u16(words: &[u16]) -> u32 {
    let mut h = CHECKSUM_SEED;
    for &w in words {
        // DETERMINISM: the product is defined modulo 2^32, as `Math.imul` is in the reference.
        h = (h ^ u32::from(w)).wrapping_mul(CHECKSUM_MULTIPLIER);
        h ^= h >> 15;
    }
    h
}
