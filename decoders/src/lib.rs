//! Decodes compressed source files of map packs: one tile of a JPEG 2000 picture, or a run of LAZ points.
//!
//! Owns: the way from compressed bytes to plain samples and plain point records.
//! Does not own: the layout of the files, which `packages/packs/src/decoders/` reads and cuts up, or what the
//! samples and points mean.
//! Runs in: a WebAssembly module with a memory of its own, in the utility process that builds packs.
//!
//! SECURITY: the bytes come from files that anybody may have made. The module can reach nothing but its own
//! memory and the one function that gives it bytes of the chosen file, so a fault in a decoder ends the
//! module and touches nothing else. Every size is given by the host, which limits it first.

#![deny(unsafe_code)]

mod points;
mod tile;

#[cfg(target_arch = "wasm32")]
#[allow(unsafe_code)]
mod exports;
