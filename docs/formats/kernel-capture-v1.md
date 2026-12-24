# Format: kernel capture (version 1)

One call of a kernel in a file, `<name>.kcap`: its parameters, every byte it read and every byte it should have written. A call that failed on one machine can be made again on another, with any build of the kernel.

| | |
|---|---|
| Magic, version | `KCP1`, 1 |
| Byte order | Little-endian |
| Code | `packages/terrain/src/kernels/capture.ts` (writes, reads, replays), `crates/kernels-check/src/kcap.rs` (reads) |
| Plan | [M2 plan 3.9](../plans/M02-terrain-analysis.md) |

A capture holds terrain data. The application writes one only when captures of kernel faults are switched on.

## Header, 64 bytes

| Offset | Type | Field |
|---|---|---|
| 0 | `u8[4]` | Magic `KCP1` |
| 4, 6 | `u16` x 2 | `version` = 1; `headerBytes` = 64 |
| 8, 12 | `u32` x 2 | ABI version; layout hash |
| 16 | `u8[32]` | SHA-256 of the kernel module; zeros when it is not known |
| 48, 50 | `u16` x 2 | Number of the export in `crates/kernels-wasm/abi.json`, from 0; `regionCount` |
| 52 | `u32[3]` | Offset of the parameters; two words that are 0 |

## Regions, 16 bytes each

| Offset | Type | Field |
|---|---|---|
| 0, 4 | `u32` x 2 | Offset in the shared memory; length |
| 8 | `u32` | Bytes stored in the file |
| 12 | `u16` | 0 stored as it is, 1 DEFLATE without a wrapper (RFC 1951) |
| 14 | `u16` | 0 read by the call, 1 written by it |

The first region is the record of parameters. A call that reads the terrain through the page table also has the parts of the page table and of its columns that it read, and every tile in the box round its cells. A call that was refused has no written region.

## Payloads and trailer

The payloads follow in the order of the regions. After them come the SHA-256 of the written regions, one after the other, and the CRC-32 of all bytes before it.

A reader refuses another version, ABI or layout, a length above 1 MiB, more than 1,024 regions, and a file whose sizes or checksums do not hold.

## Commands

- `pnpm tools kernel:replay <file.kcap>`: the call with the TypeScript kernels and with the module.
- `KCAP_FILE=<file.kcap> cargo test -p kernels-check --test replay`: the call on the native build, for a debugger.
- `pnpm tools kernel:captures`: writes the samples in `crates/kernels-check/vectors/captures/`, the calls of the start-up self-test. Needed after a change of the memory layout or of the ABI version.
