# Terrain analysis: measurements of M2

The figures behind the decisions of M2. Each section says where it was measured. Later tasks add the kernels and the budgets of the reference machine.

## Zstandard against DEFLATE for grid tiles (M02-T09)

The decision is ADR-0059. Measured on 24 December 2026 on the build machine (a cloud container, 4 cores), not on the reference machine: compare the columns, not the absolute times.

**Tiles.** 100 tiles of 512 by 512 cells from each of three public lidar height models of the USGS (3DEP, 1 m, public domain): the mountains at Cameron Peak, the foothills and the plains of eastern Colorado. The fourth set is 200 of the 1,600 finest tiles of the made-up terrain T-synth-20k. The lidar data is not in the repository.

**Size**, in MB; DEFLATE at level 6 as the pack builder writes it, and in brackets how much smaller Zstandard is:

| Tiles | Not compressed | DEFLATE 6 | Zstandard 9 | Zstandard 19 |
|---|---|---|---|---|
| Mountains | 52.4 | 15.59 | 15.27 (2 %) | 15.09 (3 %) |
| Foothills | 52.4 | 14.66 | 14.28 (3 %) | 13.72 (6 %) |
| Plains | 52.4 | 7.25 | 7.24 (0 %) | 6.39 (12 %) |
| T-synth-20k | 104.9 | 31.58 | 30.53 (3 %) | 30.36 (4 %) |

**Time to read a tile**, in microseconds, with the predictor undone except in the last column:

| Tiles | (a) our Rust inflater in WebAssembly | (b) Node's inflate and our predictor | Zstandard 19: the C library in Node, and our predictor | Chromium's `DecompressionStream`, inflate alone |
|---|---|---|---|---|
| Mountains | 1,834 | 1,338 | 1,076 | 2,245 |
| Foothills | 2,168 | 1,383 | 782 | 2,176 |
| Plains | 976 | 848 | 706 | 1,553 |
| T-synth-20k | 1,875 | 1,520 | 880 | 2,090 |

The Zstandard column is the C library, as the best case. A pure-Rust decoder in WebAssembly was not timed: the one looked at needs an allocator, which the kernel module does not have.
