//! The kernel WebAssembly module: raw `extern "C"` exports over one shared memory (M0 plan 2.3, 7.3).
//!
//! Owns: the export list (`exports.rs`, listed in `abi.json`), the one module that turns an offset
//! into a reference (`mem.rs`), and the Rust-only self-test kernels (`selftest.rs`).
//! Does not own: the algorithms (`tk-core`, `sk-core`); the build flags (`.cargo/config.toml`) and
//! the module checks (`pnpm kernels:build`, `packages/tools/src/kernels/`); the loader (T12).
//! Runs in: wasm32-unknown-unknown, one instance per worker on a shared memory. No allocator, no
//! statics, no imports but the memory (shared decisions 3.4; R4 WASM-04, WASM-13).
//!
//! SAFETY: `unsafe` is denied in this crate root and allowed only in `mem.rs` and `exports.rs`, each
//! use with a `// SAFETY:` line (`clippy::undocumented_unsafe_blocks`; M0 plan 9.1).
// The module is `no_std`; a native build (only `cargo clippy` on the host) links std, because a host
// cdylib without std needs an unwinding runtime that stable Rust does not offer.
#![cfg_attr(target_arch = "wasm32", no_std)]
#![deny(unsafe_code)]

pub mod exports;
pub mod mem;
pub mod selftest;

/// Panics abort (R4 WASM-04): the handler reaches `unreachable`, which JavaScript sees as a
/// `WebAssembly.RuntimeError`; the worker then reports a kernel fault and uses the TypeScript kernels.
#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo<'_>) -> ! {
    core::arch::wasm32::unreachable()
}
