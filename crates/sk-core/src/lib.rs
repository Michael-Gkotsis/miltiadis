//! Sim kernels: integer-only routines shared by the WebAssembly module and the native tests.
//!
//! Owns: the simulation kernel algorithms. At M0 that is SHA-256 block compression, the payload of
//! the parity harness and the cross-runtime golden test (M0 plan 4.1). M8 adds the visibility service
//! and Threefry.
//! Does not own: padding and buffering (`createSha256` in `domain`, TypeScript, written once); memory
//! offsets, exports and `unsafe` (`kernels-wasm`).
//! Runs in: the kernel module (wasm32-unknown-unknown) and native tests. `#![no_std]`, no allocator,
//! no statics, no dependencies (shared decisions 3.4; R4 WASM-04, WASM-13, WASM-21).
#![no_std]
#![deny(unsafe_code)]

pub mod sha256;
