//! Native test crate of the kernels (M0 plan 2.3, 10.3). The tests are in `tests/`; the known-answer
//! vectors in `vectors/` are read by these tests and by Vitest (T08, T12): three implementations, one
//! answer (R4 WASM-24).
//!
//! Owns: test support only, nothing that ships: a small JSON reader for the vector files (no JSON
//! crate is admitted), a reader of kernel captures (`kcap.rs`) and a SHA-256 driver with padding around `sk_core::sha256::compress` (in the
//! product, padding is written once in TypeScript, M0 plan 4.1).
//! Third-party crates are dev-dependencies only, vendored in `vendor/cargo`; `tests/workspace.rs`
//! asserts it.
#![deny(unsafe_code)]

pub mod json;
pub mod kcap;
pub mod sha256;
