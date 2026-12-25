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

## What can be seen: rays against sight lines (M02-T12)

The fast method (R2) sends one ray to each cell of the rim and gives every cell between two rays an interpolated answer. The exact one (R3) works out a sight line to every cell. The comparison is `pnpm tools kernel:agreement <folder>` on the made-up terrain T-synth-20k (`pnpm tools pack synth-grid --seed 1 --cells 20480 --out <folder>`): the same 200 observers on every run, eye height 1.7 m, radius 800 cells of 1 m, one row in 32 answered by sight lines, and a made-up margin of 30 cm for every source. The first run is the baseline: a later drop of more than 0.5 points in the column "Same class" is a fault.

The classes are seen, seen within the margin, hidden within the margin, and hidden. "Same answer" asks only whether the cell is seen or hidden. 11,191,645 cells in each row.

| Blocks | Target | Same class | Same answer | The rays alone see it | The sight lines alone see it |
|---|---|---|---|---|---|
| The ground | 0.5 m | 99.595 % | 99.886 % | 0.056 % | 0.058 % |
| The ground | 1.7 m | 99.806 % | 99.940 % | 0.030 % | 0.030 % |
| The ground | 3 m | 99.849 % | 99.952 % | 0.024 % | 0.024 % |
| Everything on it | 0.5 m | 99.780 % | 99.930 % | 0.034 % | 0.035 % |
| Everything on it | 1.7 m | 99.865 % | 99.947 % | 0.026 % | 0.026 % |
| Everything on it | 3 m | 99.877 % | 99.950 % | 0.025 % | 0.025 % |
| Everything but trees | 0.5 m | 99.597 % | 99.877 % | 0.060 % | 0.063 % |
| Everything but trees | 1.7 m | 99.773 % | 99.918 % | 0.041 % | 0.041 % |
| Everything but trees | 3 m | 99.804 % | 99.924 % | 0.038 % | 0.038 % |

The two methods err equally often in both directions, so neither favours "seen". The height that a target needs differs by 1 cm or less in half of the cells and by 3 to 4 cm or less in 95 of 100. In 1 of 100 it differs by more than 5 cm (the ground), 7 cm (everything but trees) and 90 cm (everything), near the edges of what stands on the ground.

**Far away, in coarser bands** (`TER-BANDS-V1`, the property `bands-lean-hidden`): 20 observers at a radius of 5 km, 2,000 random cells in each band, everything on the ground blocks. Each cell is compared with a sight line at 1 m. Cells whose sight line crosses unknown ground are left out.

| Band | Cells | Shown but hidden at 1 m (0.5 / 1.7 / 3 m targets) | Hidden but seen at 1 m |
|---|---|---|---|
| 1 m, to 2 km | 30,830 | 0.010 / 0.006 / 0.019 % | 0.006 / 0.010 / 0.010 % |
| 2 m, to 4.1 km | 21,555 | 0.009 / 0.009 / 0.000 % | 0.292 / 0.269 / 0.264 % |
| 4 m, to 5 km | 16,041 | 0.025 / 0.019 / 0.037 % | 0.455 / 0.212 / 0.256 % |

The limit of the plan is 0.1 % shown but hidden, and every band is below it. As intended, a coarse band hides far more often than it shows too much.

T-synth-20k has made-up hills, woods and buildings. Real terrain is compared when the first real pack with heights is built.

## Detail follows the screen (M02-T30)

Measured on 25 December 2026 in the packaged application on the build machine: 4 cores and **no graphics processor**, so MapLibre draws in software at about 10 frames a second, and a read waits for the frames between its steps. The figures compare the two states with each other; those of the reference machine are open. Pack: 92 by 87 km, zoom 14, all layers, window 1,440 by 900. Each figure is the range of the runs (before: 5, after: 2, with the values that ship).

| Path | Figure | Before | After |
|---|---|---|---|
| Pan at 400 px/s, 10 s | Basemap tile from request to ready, median | 767 to 883 ms | 237 to 240 ms |
| | Frames in which a tile of the view was missing | 63 or 64 of 84 to 96 | 26 of 112 |
| Pan at 1,500 px/s, 8 s | Basemap tile, median | 756 to 843 ms | 531 to 623 ms |
| | Frames with a tile missing | 72 to 77 of 77 to 83 | 72 and 77 of 78 and 83 |
| The same way back | Frames with blank ground | 15 to 19 | 0 |
| Zoom 12 to 16 and back, 10 s | Contour tile, median | 710 to 920 ms | 652 to 802 ms |
| All four | Median between two frames | 82 to 124 ms | 81 to 114 ms |
| After the four | Memory of the window's process, after garbage collection | 402 and 405 MB | 442 and 447 MB |

- Two thirds of the wait for a tile was reading it, so its bytes are read before the map asks (at most 8 MiB, on the side of a movement, or all round and one zoom level up and down at rest). MapLibre still prepares it when it comes into view.
- The ground was blank where the coarse tiles that fill in had been given up first. Eight of them for each source are now given up last.
- **Memory is about 40 MB higher in this window.** Of that, 10 MB are the bytes that wait; the rest is what the process keeps for itself after the reads. In exchange the tiles out of view no longer grow with the window: 64 for each source, where MapLibre kept up to 120 at 2,560 by 1,440 and 270 at 3,840 by 2,160. In a run at 2,560 by 1,440 that was too short to reach the old limit, memory was 67 MB higher.
- 20 s after the window is hidden, the tiles out of view and the bytes are given back.
- Tried and left: keeping the bytes of every tile that was read (32 MiB; memory rose by about 100 MB before garbage collection), and 48 tiles for each source (memory was no lower, and the way back loaded twice as many tiles).

## The budgets of section 5.1 (M02-T23)

Measured on 25 December 2026 on the build machine (4 cores, no graphics processor). The budgets are judged on the reference machine, which has not run them yet: `pnpm bench m2`, or all of them with `pnpm bench --ref`. The service is measured with its worker threads in Node on made-up terrain of 10 by 10 km with cells of 1 m, buildings and trees; the first run makes it (about a minute) and keeps it under `node_modules/.cache/`.

| Budget | Limit | One worker (what the application starts on 4 threads) | Two workers (8 threads, as the reference machine has) | TypeScript kernels, one worker |
|---|---|---|---|---|
| `terrain.viewshed.r2-800m` | p95 100 ms | median 122 ms, p95 194 ms | 63 ms | 175 ms |
| `terrain.viewshed.r2-2km` | p95 400 ms | median 834 ms, p95 1,280 ms | **416 ms** | 1,067 ms |
| `terrain.viewshed.first-preview` | p95 100 ms | median 10 ms, p95 10 ms | not taken | 18 ms |
| `terrain.viewshed.r2-5km-bands` | none (the performance plan says 3 s) | 2.3 s | 1.1 s | 2.8 s |
| `terrain.pack.coarse-tier` | none | 60 to 75 ms | not taken | not taken |

The figures for two workers are single runs after two that warm up. **`terrain.viewshed.r2-2km` is at its limit here with two workers**, so the reference machine may miss it. The tuning of plan section 5.3 then starts with this one; a third worker is the first thing to try.

`terrain.profile.drag` (p95 16.7 ms) is 140 ms in the median here, of which 105 to 120 ms are the map's frame, drawn in software. From the question to the drawn chart it takes 3 to 9 ms. Only a machine with a graphics processor can say whether the budget is met.

`app.frame.viewshed-running` (p95 16.7 ms) is 135 ms here (five launches: 118 to 171 ms, 1,769 frames, 76 to 88 viewsheds finished in each launch). The map's drawing in software and the terrain worker share four cores, and other work ran beside a part of it, so the figure says only that the map goes on while every worker works.

The TypeScript kernels of the window and the viewshed were run 40 times with `--trace-deopt`: nothing was de-optimised after the first 20.

**What the measuring found**, all fixed, the first three with a test:

- In a pack with buildings or trees no viewshed was worked out: the quick answer and the far bands asked for coarse levels of layers that have none. On a coarse level the highest object of a cell now blocks, and trees count as objects also where the mode leaves them out.
- The coarse heights of the quick answer were loaded with the first question and not when the pack is opened.
- The same question asked again counted its cells again. It now costs no kernel call.
- With the smallest memory class a radius of 5 km at 1 m ran out of memory between two bands.
- The chart of the height profile was drawn twice for each movement.
