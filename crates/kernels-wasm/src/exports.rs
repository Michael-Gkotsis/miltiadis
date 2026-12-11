//! The module's exports: the ABI of M0 plan 7.3 (ABI version 1).
//!
//! T10 holds the version export only; T11 adds the kernel exports with `mem.rs`, `abi.json` and the
//! module checks that compare the export list with it (R4 WASM-22).
#![allow(unsafe_code)] // SAFETY: `#[unsafe(no_mangle)]` is the only unsafe item; see each export.

/// ABI version of the export list; the loader refuses a module whose version differs from
/// `abi.generated.ts` (M0 plan 4.4).
pub const ABI_VERSION: u32 = 1;

/// Returns the ABI version of this module.
// SAFETY: no other item of the module or its imports is named `abi_version`.
#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    ABI_VERSION
}
