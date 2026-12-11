# Format: spike memory layout (binary)

The layout of the one shared `WebAssembly.Memory` that the M0 spikes use: a fixed 8 MiB (128 pages of 64 KiB), with a control header, eight private worker blocks and a test region. It is the forerunner of the kernel arena; M2 replaces this hand-written layout with a generated one (IMP-03).

| | |
|---|---|
| Lives in | Memory, never in a file |
| Magic | The bytes "TKM0" (`0x304D4B54` as a little-endian `u32`) at `0x100000` |
| Plan | [M0 plan 3.8](../plans/M00-foundations.md) |
| Code | `packages/terrain/src/kernels/memory-plan.ts` (M00-T12) |

The offsets and fields are listed in the plan section above until the code exists, and this page then follows it.

## Rules known now

- All fields are little-endian; the application asserts a little-endian host at start (SIM-DET-08).
- The header keeps its first 16 bytes (`magic`, `layoutVersion`, `layoutHash`, `abiVersion`) so an old reader refuses a new layout. A thread that finds a different value in any of them refuses to attach (PERF-MEM-01; WASM-11).
- Each worker writes only its own block.
