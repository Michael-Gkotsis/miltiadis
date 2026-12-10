# Performance plan

Performance is planned as a budget that every milestone must meet, not as a pass at the end. This file gives the budgets, the arithmetic behind the hard cases, the architecture that meets them, and the gates that keep them met.

Every figure carries a label: **[F]** sourced fact with a link, **[A]** my arithmetic, shown, or **[E]** an estimate to be confirmed by benchmark. "Probe" marks an estimate taken from throwaway scripts. They ran on a 4-core cloud VM with Node 22.23, on a synthetic 4,096 x 4,096 grid. Probes are not measurements of this product or of the owner's hardware.

## 1. Budgets

Every number is a proposed target, to be confirmed on the owner's hardware at M0. The machine is unknown, so the working assumption is 8 cores, 16 GB RAM and a discrete GPU.

| Metric | Proposed target | Basis |
|---|---|---|
| Frame time, 1,000 entities, map panning | p95 16.7 ms, p99 33 ms | [A] 1,000 ms / 60 |
| Input latency, pointer or touch to visible response | p95 50 ms; drags track within one frame | [E] |
| Sim tick, 1,000 entities, typical | median 5 ms, p99 15 ms | [E] section 2.2 |
| Sim tick, 1,000 entities, dense worst case | 100 ms | [E] section 2.2 |
| Speed-up in real-time mode | 60x typical, 10x dense; ticks are never skipped | [A] 1,000 / 60 = 16.7 ms per tick; 1,000 / 10 = 100 ms |
| Point line of sight, 2 km at 1 m | p95 0.1 ms | [E] probe: 24 to 38 ns per sample x 2,000 = 48 to 76 microseconds |
| Viewshed at 1 m: 800 m, 2 km, 5 km radius | 100 ms; 400 ms on 4 workers; preview 100 ms and full 3 s | [E] probe, one thread: 55 ms at 800 m, 362 ms at 1.9 km |
| Route search | 2 km in 200 ms; 20 km in 2 s | [E] probe: 410 ns per node expansion |
| Scenario load to interactive | 2 s; 3 s for a 20 km pack at 1 m, detail streaming after | [E] |
| Replay scrub to any tick | 50 ms | [A] section 3 |
| Batch, platoon fixture | 500 runs of 9,000 ticks in 5 min on 6 workers | [A] 300 s x 6 / 4.5 million ticks = 0.4 ms per tick |
| Memory, app with a 20 km pack at 1 m | 4 GB resident; terrain cache capped at 2.5 GB | [A] section 2.1 |
| Cold start to first map frame | 3 s | [E] |

## 2. The hard cases, worked through

### 2.1 A 20 x 20 km grid at 1 m

One layer is 20,000 x 20,000 = 400 million cells: 1.6 GB as float32, 0.8 GB as int16, 0.4 GB as uint8 [A].

A naive layout does not fit. Take three float32 layers (bare earth, surface, slope) and five uint8 layers (land cover, obstacles, three cost surfaces). They total (3 x 4 + 5 x 1) x 0.4 = 6.8 GB [A].

The proposed layout holds the same information in 1.6 GB [A].

| Layer | Encoding | Size |
|---|---|---|
| Bare earth (DTM) | uint16 centimetres above a per-tile base; float32 fallback above 655 m of relief in one tile | 0.8 GB |
| Surface (DSM) | height above bare earth, uint8 in 0.25 m steps to 63.75 m | 0.4 GB |
| Land cover and obstacle class | one packed uint8 | 0.4 GB |
| Slope, cost surfaces | computed per tile from the above and a lookup table; cached, not stored | 0 |

A 1 cm step is 10 times finer than the 10 cm vertical error of good lidar [F: [USGS quality levels](https://www.usgs.gov/3d-elevation-program/topographic-data-quality-levels-qls)].

- **Tiles.** 512 x 512 cells; 40 x 40 = 1,600 tiles of about 1 MB each across the three layers [A].
- **Pyramid.** A mean pyramid adds one third (2.13 GB). A maximum pyramid for the two elevation layers adds 0.4 GB (2.53 GB) [A].
- **Load.** The whole area at 8 m is 2,500 x 2,500 cells, about 25 MB, and loads first. A 5 x 5 km working window is 100 tiles, about 100 MB [A]. Other tiles load on demand under a least-recently-used cap. Reading all 1.6 GB at an assumed 500 MB/s would take 3.2 s before decoding [A on E], so the pack is never read whole.
- **No copies.** Probe: copying 256 MB between threads took 416 ms; transferring it took 2.7 ms [E]. Tiles are decoded straight into shared memory.
- **Limits.** Chromium's allocator is reported to cap one allocation near 2 GiB [F: [browser memory limits](https://textslashplain.com/2020/09/15/browser-memory-limits/)]. A 32-bit WebAssembly memory holds at most 4 GB [F: [V8 blog](https://v8.dev/blog/4gb-wasm-memory)]. Arenas of 256 MB respect both. The real ceiling in Electron 45 is measured at M0.

At 5 m the same area is 16 million cells, 25 times fewer [A]. Only full-area 1 m is hard.

### 2.2 Pairwise visibility among 1,000 entities

Two sides of 500 give 250,000 opposing pairs per tick; all pairs would be 1,000 x 999 / 2 = 499,500 [A].

Probe: one 250 to 500 m check cost 2.8 microseconds with early exit and 8.9 without [E]. Checking every pair every tick therefore costs 0.7 to 2.2 s on one thread [A on E]. That is 140 to 440 times the 5 ms budget.

A maximum pyramid does not rescue this. Probe: block skipping gained only 1.4 times, because rays between people on the ground hug the terrain [E].

The gap closes by checking fewer pairs, in this order.

1. **Range cull.** A uniform grid of 128 m cells returns only pairs inside the largest sensor range in the tables.
2. **Group reject.** About 250 teams give 125 x 125 = 15,625 team pairs [A]. A coarse test on the maximum pyramid drops team pairs that are certainly masked. It never says "visible", so it changes no result.
3. **Reuse.** A pair result is kept while both entities stay in the same cells.
4. **One walk, both directions.** One pass over the terrain answers both A sees B and B sees A.
5. **Declared schedule.** Distant pairs are rechecked every k ticks. This changes results, so it is a named, versioned assumption (amendment PA-6).
6. **Parallel batches.** Remaining checks go to terrain workers in fixed chunks, with results in fixed slots.

The budget allows about 5 ms / 2.8 microseconds = 1,800 checks per tick on one thread [A on E]. Steps 1 to 4 may not reach that in a dense scenario, hence the 100 ms dense target.

### 2.3 Symbols for 1,000 units in MapLibre

The GPU cost is trivial; the risk is on the CPU side of MapLibre's symbol pipeline.

- 1,000 textured quads are one instanced draw call. The per-frame upload is 1,000 x 16 bytes = 16 KB [A].
- 256 distinct icons at 128 x 128 pixels fill one 2,048 x 2,048 atlas, 16.8 MB [A].
- The approved path updates a GeoJSON source, which re-tiles in a worker and re-runs symbol layout. MapLibre's guide calls symbol collision checks computationally intensive and advises allowing overlap [F: [large data guide](https://maplibre.org/maplibre-gl-js/docs/guides/large-data/)]. I found no published figure for 1,000 symbols moving every frame.

Both paths are benchmarked at M1 and one is chosen at M3. Path A, approved: GeoJSON source, `updateData` with feature ids, overlap allowed. Path B, amendment PA-7: a MapLibre custom layer drawing instanced quads from the entity buffer.

Decluttering is echelon aggregation by zoom in our own code, on either path. A platoon of 34 becomes one symbol below a set scale, so 1,000 entities draw as about 30 symbols [A]. Tactical graphics stay on GeoJSON; they change on edit, not every frame.

### 2.4 Log volume and batch time

Positions logged as events would cost 1,000 entities x 9,000 ticks x about 100 bytes = 900 MB per run [A]. A binary track at 12 bytes per entity per tick is 108 MB before compression [A] (amendment PA-4).

A batch at 1,000 entities is the slowest case in the product. Each run uses one thread, so a tick may cost 15 ms [E]. One run is then 135 s, and 500 runs on 6 workers take 500 x 135 / 6 = 11,250 s, about 3.1 hours [A].

## 3. Architecture that meets the budgets

| Topic | Choice | Reason or figure |
|---|---|---|
| Processes | Main: windows, `app://` protocol, files. Renderer: React, MapLibre. Batch: an Electron utility process | The utility process is a Node environment [F: [utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process)] and loads the same module as the command-line runner |
| Workers in the renderer | 1 sim worker, 1 symbology worker, terrain workers (cores minus 3, at least 2) | Keeps the main thread for input and drawing |
| Shared memory | `SharedArrayBuffer`, which needs a cross-origin isolated page: COOP `same-origin` and COEP `require-corp`, also on worker scripts [F: [web.dev](https://web.dev/articles/cross-origin-isolation-guide)] | A `file://` page cannot be isolated [F: [VS Code issue 116715](https://github.com/microsoft/vscode/issues/116715)], so the app loads from `app://` (PA-2). Node workers need no headers [F: [Node docs](https://nodejs.org/api/worker_threads.html)] |
| Terrain tile path | File stream in main, ranged `fetch` in a terrain worker, decompress into an arena slot | One write. Range support in `protocol.handle` is undocumented [F: [protocol docs](https://www.electronjs.org/docs/latest/api/protocol)]; fallback is one file per tile |
| Entity storage | Structure of arrays on one shared buffer. Position as int32 millimetres from the pack origin; heading as a uint16 binary angle | 48 bytes x 1,000 = 48 KB, inside a CPU cache [A]. Integers hash the same everywhere |
| Movement | Advance a distance along the route leg, not x and y sums | Rounding cannot drift |
| Positions to the map | Sim writes a back buffer and flips an index with `Atomics`; renderer interpolates between the last two ticks | No message per tick, no copy |
| Spatial index | Uniform 128 m grid rebuilt each tick by counting sort | Linear in entities; order fixed by entity id |
| Point line of sight | One-cell steps, bilinear samples, slope comparison | No trigonometry in the loop. Returns visible, smallest clearance, first blocking distance |
| Interactive viewshed | R2: a ray to each perimeter cell, split into sectors across workers | 8 x 800 x 800 = 5.1 million samples at 800 m [A]. R2 approximates R3 [F: [algorithm comparison](https://ar5iv.labs.arxiv.org/html/1810.01946)] |
| Reference viewshed | R3: a ray to every cell. Test oracle and source for printed products | Probe: 181 ms at 300 m; by the cube of radius, about 3.4 s at 800 m [E] |
| Preview and cache | Draw the 8 m tier first, marked as preview. Cache by observer cell, heights, range, terrain hash, overlay revision. Derived slope and cost tiles rebuild only where an edit touches them | 64 times fewer cells [A] |
| Route search | A* with a typed-array heap: a coarse tier first, then full resolution inside a corridor. 16 neighbours | Full resolution over 20 km needs 3.6 GB of working arrays [A]. Worst lengthening 1 / cos(13.28 degrees) = 2.75 %, against 8.24 % for 8 neighbours [A] |
| Rendering | MapLibre on WebGL2, which v6 requires [F: [migration guide](https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/)]. Analysis overlays as textures per tile | Start with `--force_high_performance_gpu` [F: [switches](https://www.electronjs.org/docs/latest/api/command-line-switches)]. React never re-renders per tick |
| Event log | Append to a memory chunk; transfer chunks to main for writing | Never blocks a tick. Probe: 1 million events per second serialised; gzip at 190 MB/s [E] |
| Snapshots | Entity arrays, per-side tracks, scheduled-effects queue | About 200 KB at 1,000 entities [E]. Counter-based random streams have no state to save |
| Replay scrub | Read the track file: a keyframe every 64 ticks, int16 deltas between | One seek plus at most 63 x 1,000 additions [A]. Old runs stay viewable after a model changes |
| Batch | One run per worker, workers = physical cores minus 1; summaries only, any run regenerated from its seed | A shared buffer cannot cross processes, so the batch process holds its own terrain cache |

## 4. WebAssembly and WebGPU

**WebAssembly.** DR-14 stands: TypeScript first. This procedure makes "if profiling shows the need" exact.

1. From M2, allocate terrain and entity arenas so a shared `WebAssembly.Memory` can back them (PA-8). A later kernel then reads them without copying.
2. At M2 (line of sight, viewshed) and M8 (tick), tune the TypeScript kernel first.
3. Trigger: the tuned kernel misses its budget by more than 20 % on the reference machine. At least 60 % of the time must be in the kernel loop.
4. Prototype that kernel. Adopt it only if it is 1.5 times faster and bit-identical to the TypeScript version, which stays as the test oracle.
5. Add SIMD only if the adopted kernel still misses.

Threads shipped in Chrome 74 and SIMD in Chrome 91; both are in Node since 16.4 [F: [feature table](https://webassembly.org/features/)]. Electron 45 ships Chromium 156 [F: [Electron releases](https://releases.electronjs.org/)]. Relaxed SIMD is excluded because it allows hardware-dependent results. Memory64 is excluded: it costs 10 % to over 100 % in speed [F: [SpiderMonkey blog](https://spidermonkey.dev/blog/2025/01/15/is-memory64-actually-worth-using.html)]. The language is chosen at step 4.

**WebGPU.** It is not used on any path that produces a result; DR-5 already rejects GPU analysis. Support is uneven. It is on by default on Windows since Chromium 113. On Linux it covers only Intel Gen12+ from 144 and NVIDIA on Wayland from 147 [F: [implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)]. It may be considered only for a display-only preview that misses 100 ms after step 5. It would be feature-detected, labelled, and replaced by the CPU result.

## 5. Determinism under parallelism, WebAssembly and GPU

DR-3 holds if these rules hold.

- **Read old, write new.** A tick reads the previous state and writes the next.
- **Fixed slots.** Parallel work writes by index; reductions run in index order on one thread.
- **No shared random stream.** A draw is a pure function of seed, model, entity id, tick and draw index.
- **Knobs change no result.** Worker count, chunk size and cache size are tested for identical digests.
- **WebAssembly:** no fused multiply-add, no imported `Math`, no NaN in hashed state.
- **Digest over uncompressed canonical bytes.** Compressed bytes can differ between zlib builds.
- **GPU output never enters state.**

The digest matrix runs from M8 on Windows and Linux: Node 24, Node 26, the Electron renderer worker and the utility process. Node 24.24 has V8 13.6 and Node 26.15 has V8 14.6 [F: [Node release index](https://nodejs.org/dist/index.json)]; Electron 45 carries Chromium 156's newer V8. The matrix therefore spans three engine versions.

## 6. Benchmark harness and gates

The harness lives in `tools/bench` from M0 and writes one JSON result per run.

| Fixture | Content | From |
|---|---|---|
| T-analytic | flat plane, cone, ridge, wall | M2 |
| T-synth-20k | 20 x 20 km at 1 m, generated from an integer seed at bench time | M2 |
| R-1000 | 1,000 moving points, no simulation | M1 |
| F-platoon, F-company | 50 entities; one aggregate company | M3 |
| F-1000-typical, F-1000-dense | 1,000 entities; dense puts every pair in range | M3 render, M8 sim |
| S-9000 | a recorded 9,000-tick run | M12 |

- Kernels are timed with tinybench 6.2.5 through Vitest's `bench` [F: [Vitest](https://vitest.dev/guide/features.html)]. App numbers come from Playwright driving the packaged app.
- Absolute budgets are checked on one reference machine of the owner's hardware class, at every milestone.
- On shared CI runners each result is divided by a calibration loop from the same job. A pull request fails on a regression above 15 %.
- Each milestone's gate is listed in `01-milestones.md`. Baselines are committed per milestone.

## 7. Profiling method

1. Reproduce the miss on a fixture.
2. Record a CPU profile: `node --cpu-prof` for engines, the DevTools Performance panel for the app.
3. For a kernel, check de-optimisations and garbage collection (`--trace-deopt`, `--trace-gc`). Usual causes are allocation in the loop and mixed array types.
4. For frames, record a Chromium trace and split script, MapLibre and GPU time.
5. For memory, use heap snapshots and `performance.measureUserAgentSpecificMemory()`, which isolation enables [F: [web.dev](https://web.dev/articles/cross-origin-isolation-guide)].
6. Change one thing, rerun, and put both numbers in the pull request.

## 8. Risk register

Highest likelihood times impact first.

| # | Risk | Likelihood | Impact | Response |
|---|---|---|---|---|
| 1 | Dense 1,000-entity visibility misses the tick budget | High | High | Section 2.2; PA-6 |
| 2 | Batch at 1,000 entities takes hours | High | Medium | Owner sets size and time; aggregates (DR-13); sequential stopping |
| 3 | Target hardware weaker than assumed | Medium | High | Hardware probe at M0; budgets restated |
| 4 | Isolation or ranged reads fail under `app://` | Medium | High | M0 spike; one file per tile |
| 5 | GeoJSON symbol path too slow | Medium | Medium | Measure at M1; PA-7 |
| 6 | Full-area 1 m pack exceeds memory | Medium | Medium | Cache cap; the 8 m tier is always resident |
| 7 | Engine or Electron upgrade shifts digests or timings | Medium | Low | Digest matrix; pinned versions |
| 8 | WebAssembly adds a toolchain for little gain | Medium | Low | The 1.5 times rule |
| 9 | Own math functions slow a hot loop | Low | Medium | Kernels use only arithmetic and square root |
