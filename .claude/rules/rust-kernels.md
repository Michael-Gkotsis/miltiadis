---
paths:
  - "crates/**"
  - "rust-toolchain.toml"
---
- `unsafe` only in `crates/kernels-wasm/src/mem.rs` and `exports.rs`, each block with a `// SAFETY:` line.
- No allocator, no statics, no `HashMap`/`HashSet`, no `mul_add`, no relaxed SIMD; recorded paths are integer-only.
- Byte-for-byte parity with the TypeScript reference is the contract; run the parity suite after any change.
- A new crate or toolchain change needs the owner.
