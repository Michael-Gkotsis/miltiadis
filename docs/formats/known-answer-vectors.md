# Format: known-answer vector files

Inputs and the answers that every implementation must give. One file is read by Vitest (the TypeScript and Wasm kernels) and by `cargo test` (the native build): three implementations, one answer (WASM-24 item 1).

| | |
|---|---|
| Folder | `crates/kernels-check/vectors/` |
| Plan | [M0 plan 3.9](../plans/M00-foundations.md) |

| File | `kind`, `schemaVersion` | Read by |
|---|---|---|
| `sha256.json` | `kat-sha256`, `1` | `packages/domain/src/hash/sha256.test.ts` and `crates/kernels-check/tests/sha256.rs` |
| `tile-codec.json` | `kat-tile-codec`, `1` | `packages/terrain/src/kernels/ts/tile-codec.parity.test.ts` and `crates/kernels-check/tests/tile_codec.rs` |
| `pyramid.json` | `kat-pyramid`, `1` | `packages/terrain/src/kernels/ts/pyramid.parity.test.ts` and `crates/kernels-check/tests/pyramid.rs` |
| `upsample.json` | `kat-upsample`, `1` | `packages/terrain/src/kernels/ts/upsample.parity.test.ts` and `crates/kernels-check/tests/upsample.rs` |
| `captures/*.kcap` | [kernel capture](kernel-capture-v1.md), 1 | `packages/tools/src/kernels/captures.test.ts` and `crates/kernels-check/tests/replay.rs` |

## Shape of `sha256.json`

`{ "kind": "kat-sha256", "schemaVersion": 1, "cases": [...] }`. Each case has a `name`, `sha256Hex`, and exactly one of `inputHex` (the bytes in hexadecimal) or `generator`. A generator is `{ "pattern": "i*A+B", "bytes": n }`: byte `i` is `(i * A + B) mod 256`.

## Shape of `tile-codec.json`

Written by `crates/kernels-check/gen/tile_codec.py` with Python's zlib, which neither implementation shares. Each of `cases` holds a payload (`payloadHex`), its `codec`, `cellBytes` and `cols`, and the size and CRC-32 of the tile (`tileBytes`, `tileCrc`). Each of `refused` is a damaged DEFLATE stream that must not be read.

## Shape of `pyramid.json`

Written by `crates/kernels-check/gen/pyramid.py` with exact fractions. Each of `cases` holds four tiles (`children`: south-west, south-east, north-west, north-east; null for one without a value), the `rule`, and the tile that must come out with its `base`, `shift`, `minQ`, `maxQ` and `valid` (`want`).

## Shape of `upsample.json`

Written by `crates/kernels-check/gen/upsample.py` with exact fractions. Each of `cases` holds four coarse tiles (`sources`: south-west, south-east, north-west, north-east; `constant` for one height or value in every cell, null without any), the `place` of the new tile over them, and the tile that must come out (`want`), as above.

## Rules

- Golden values change only on a decision, never to make a test pass.
- The reader is written twice, once per language, and each side refuses a row it does not understand.
- There is no Zod schema: the vector file is data for the tests, not a file the application reads. Whole kernel calls are [captures](kernel-capture-v1.md).
