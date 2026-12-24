---
status: accepted
date: 2026-12-24
decision-makers: the M2 build, by the rule of the M2 plan, section 4.12 (IMP-26)
source: task M02-T09; the measurement in docs/performance/terrain-M2.md
---
# Keep DEFLATE for the tiles of the analysis grid

## Context and Problem Statement
The tiles of a grid file are compressed with DEFLATE and read by our own Rust inflater (`tk_tile_decode`). Zstandard often reads faster and packs smaller. Is it worth a second decoder in the kernel module? The M2 plan set the rule before the measurement: a pure-Rust Zstandard decoder is adopted only if it reads at least 1.3 times faster or packs at least 10 % smaller at equal speed, and if it builds without a global allocator and passes `cargo deny`. The host's inflate takes the place of ours if it is at least 1.3 times faster end to end.

## Considered Options
- (a) DEFLATE, read by our Rust inflater in every worker.
- (b) DEFLATE, read by the host's inflate, then our Rust predictor.
- (c) Zstandard, read by a pure-Rust decoder in the kernel module (`ruzstd` 0.9.2, the one looked at).

## Decision Outcome
Option (a) stays. Compressor id 2 of the grid file stays reserved.

- (c) fails the allocator condition: `ruzstd` needs `alloc`, and the kernel module has no allocator (WASM-04). It was read, not built or timed. The C library, which cannot go into the module either, shows the most that could be had: 1.2 to 1.8 times faster than the better of (a) and (b), and files 3 to 12 % smaller at level 19, which takes 4 to 15 times as long to pack.
- (b) is 1.15 to 1.6 times faster than (a) in Node, but the workers that read tiles run in the renderer. There the host's inflate (`DecompressionStream`) alone takes as long as (a) with its predictor, or longer, and it is asynchronous.

### Consequences
- Good, because one decoder serves the renderer, the tools and the tests, and gives the same bytes everywhere.
- Good, because no crate is added.
- Bad, because packs stay 3 to 12 % larger than they could be.
- To look at again if a Zstandard decoder without an allocator appears, or if reading tiles is what holds up a budget of the M2 plan, section 5.1.

### Confirmation
`docs/performance/terrain-M2.md` holds the figures and how they were taken. The reader refuses compressor id 2 (`docs/formats/grid-store-v1.md`).
