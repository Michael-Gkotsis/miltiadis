# Format: known-answer vector files

Inputs and the answers that every implementation must give. One file is read by Vitest (the TypeScript and Wasm kernels) and by `cargo test` (the native build): three implementations, one answer (WASM-24 item 1).

| | |
|---|---|
| File | `crates/kernels-check/vectors/sha256.json` (the one file at M0) |
| `kind`, `schemaVersion` | `kat-sha256`, `1` |
| Plan | [M0 plan 3.9](../plans/M00-foundations.md) |
| Read by | `packages/domain/src/hash/sha256.test.ts` and `crates/kernels-check/tests/sha256.rs` |

## Shape

`{ "kind": "kat-sha256", "schemaVersion": 1, "cases": [...] }`. Each case has a `name`, `sha256Hex`, and exactly one of `inputHex` (the bytes in hexadecimal) or `generator`. A generator is `{ "pattern": "i*A+B", "bytes": n }`: byte `i` is `(i * A + B) mod 256`.

## Rules

- Golden values change only on a decision, never to make a test pass.
- The reader is written twice, once per language, and each side refuses a row it does not understand.
- There is no Zod schema: the vector file is data for the tests, not a file the application reads. The binary arena-image format for kernel calls arrives at M2 with the first real kernels.
