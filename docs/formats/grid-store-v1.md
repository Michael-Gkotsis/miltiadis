# Format: grid file (version 1)

One layer of the analysis grid of a terrain pack, or of a patch: `grid/<layer>.tgs`. Every calculation on heights, surface, canopy and land cover reads these files, never the display tiles.

| | |
|---|---|
| Magic, version | `TGS1`, 1 |
| Byte order | Little-endian |
| Code | `packages/terrain/src/gridstore/` (header, index, hash), `crates/tk-core` and `packages/terrain/src/kernels/ts/` (payloads) |
| Named by | `analysisGrid` of the [manifest](terrain-pack-manifest-v2.md), and a [patch](terrain-patch-v1.md) |
| Plan | [M2 plan 3.1, 3.2 and 3.4](../plans/M02-terrain-analysis.md) |

A file is the header, the index, then the payloads, with nothing between and nothing after. Levels are sparse and a patch is partial, so a file holds any number of tiles from one to all of its frame.

## Header, 160 bytes

| Offset | Type | Field |
|---|---|---|
| 0 | `u8[4]` | Magic `TGS1` |
| 4 | `u16` | `formatVersion` = 1 |
| 6 | `u16` | `headerBytes` = 160 |
| 8 | `u8` | `layerKind`: 0 elevation, 1 surface, 2 canopy, 3 landcover |
| 9 | `u8` | `cellBytes`: 2 or 1 |
| 10 | `u8` | `planeMask`: bit 0 value, bit 1 max (bit 2 min, reserved for M8) |
| 11 | `u8` | `levelCount` of the frame |
| 12 | `u16` | `tileSize` = 512 |
| 14 | `u16` | UTM zone 1 to 60; bit 15 set for the southern hemisphere |
| 16 | `u32` | `cellMm` of level 0 |
| 20, 24 | `u32` × 2 | `cols`, `rows` at level 0 |
| 28 | `u32` | `valueUnitUm`: 10,000 (elevation), 250,000 (surface, canopy), 0 (codes) |
| 32, 40 | `i64` × 2 | `originEastingMm`, `originNorthingMm` (below 2^53) |
| 48 | `u32` | `noData` |
| 52 | `u32` | `tileCount` |
| 56 | `u64` | `indexOffset` (= 160) |
| 64, 72 | `u64` × 2 | `dataOffset`, `dataBytes` |
| 80 | `u8[32]` | `contentHash` (below) |
| 112 | `u8[32]` | `frameHash`: SHA-256 of header bytes 11 to 27 and 32 to 47 (the frame fields). Equal in every file of a pack and of its patches |
| 144 | `u32` | CRC-32 of bytes 0 to 143 |
| 148 | 12 bytes | Reserved, zero |

## Index entry, 32 bytes

The entries follow the header, in strictly ascending order of `key`.

| Offset | Type | Field |
|---|---|---|
| 0 | `u32` | `key` = `plane << 28 \| level << 24 \| (ty × tilesX(level) + tx)` |
| 4 | `u8` | `flags`: bit 0 constant, bit 1 has no-data, bit 2 mixed sources, bit 3 partly filled from base (patch tiles) |
| 5 | `u8` | `codec`: low nibble predictor, high nibble compressor |
| 6 | `u8` | `shift` |
| 7 | `u8` | `sourceIx`: index into the manifest's sources; for a mixed tile, the source with the largest vertical error |
| 8 | `u64` | `payloadOffset`, relative to `dataOffset` |
| 16 | `u32` | `payloadBytes`; 0 for a constant tile |
| 20 | `i32` | `base` |
| 24, 26 | `u16` × 2 | `minQ`, `maxQ` over valid cells (a constant tile holds its value in both) |
| 28 | `u32` | CRC-32 of the decoded tile bytes |

## Payload

The decoded tile is exactly the pool slot: `512 × 512 × cellBytes` bytes, row-major, row 0 south. Encoding is predictor, then compressor.

| Id | Predictor | Id | Compressor |
|---|---|---|---|
| 0 | None | 0 | Stored |
| 1 | Gradient: residual `q − (left + up − upLeft)` modulo the cell width, missing neighbours 0, then zigzag | 1 | Raw DEFLATE (RFC 1951), one stream |
| 2 | Predictor 1, then all low bytes followed by all high bytes (16-bit only) | 2 | Reserved: Zstandard |

A tile whose cells all have one value, or that is all no-data, is **constant**: the flag, the value in `minQ` and `maxQ`, no payload. The writer stores a tile plain when DEFLATE does not shrink it.

A height is `base + q * 2^shift` centimetres, a surface or canopy height is `q` steps of 0.25 m, and a land cover cell is a code.

## Content hash

SHA-256 over the ASCII bytes `TGS1-content` and a line feed, then header bytes 8 to 55, then for each entry in ascending order of `key`: `key`, `flags & 0x0F`, `shift`, `sourceIx`, `base`, and the constant value (`u16`) or the decoded tile. Predictor, compressor and offsets are outside the hash, so two builds with different zlib versions give the same one.

## What a reader refuses

The two parsers of `reader.ts` check a file before any tile is read, and give the field at fault:

- a header whose CRC, sizes, layer facts, frame or frame hash do not fit each other, or whose sizes do not add up to the size of the file;
- a tile that is out of order, of a plane that the header does not name, or outside the frame;
- an unknown codec, a shift above 4, a base outside -1,000 m to 9,000 m, or a source above 63;
- a payload outside the file, or more than 1,024 bytes longer than its decoded tile.

The kernel that decodes a tile (`tk_tile_decode`) refuses a payload that does not give exactly the tile's bytes or whose CRC differs. It never writes outside the tile's slot.

A file of a later version gives `grid.newer-schema`.
