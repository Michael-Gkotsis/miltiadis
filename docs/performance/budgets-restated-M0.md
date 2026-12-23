# Budgets restated for the measured machine (M0)

Written by `pnpm tools probe:report`; not edited by hand. Profile `30c76f0bd0fd`, captured 2026-12-23, application 0.0.0 (8d0a67b593dd42d2bb0a21d6b93d75047deec7b4, release), Electron 45.8.2.

## Restated budgets (M0 plan 5.2)

Estimates until the M2 and M8 measurements exist. "(changed)" marks a figure of this machine that differs from the 4-core column; the owner signs a changed table (PA-1).

| Quantity | Rule | 4 cores, 8 GB | 6 cores, 8 GB | This machine |
| --- | --- | --- | --- | --- |
| Terrain workers | `clamp(physicalCores - 3, 1, 4)`, capped by `knee - 2`, at least 1 | 1 | 3 | 1 |
| Batch workers | physical cores - 1 (knee - 1 where unknown) | 3 | 5 | 3 |
| Batch time per tick | `300 s x batch workers / 4,500,000 ticks` | 0.20 ms | 0.33 ms | 0.20 ms |
| Terrain cache cap | `min(1.2 GiB, 0.15 x total memory, 0.5 x maxWasmSharedPages x 64 KiB)` | 1.2 GiB | 1.2 GiB | 1.2 GiB |
| App resident target | the 8 GB table of R2 section 0 | 3.3 GB | 3.3 GB | 3.3 GB |

Measured: 4 physical cores, knee 4, 13.6 GiB of memory, largest shared Wasm memory 4 GiB.

## Derating factor (M0 plan 4.9)

Derating factor: **2.32**.
It is the sustained time per round of the four loops in minutes 4 to 5 of the 3-worker run, over the time of one round on the cloud VM. A round stands in for the geometric mean of the four loops, which weigh about a quarter of it each.

- Cloud runs in the median: 5.
- Sustain loss alone (against this machine's short loop times): 1.34.
- Single-thread baseline, one worker after the 3-worker run: 19.7 rounds per second.

| Loop | This machine, short run | Cloud VM, median |
| --- | --- | --- |
| Sight line, per step | 16.7 ns | 4.7 ns |
| A* expansion, per node | 413 ns | 355 ns |
| Threefry, per block | 52.3 ns | 37.1 ns |
| Record encode, per record | 5.59 ns | 3.3 ns |

Research figures for the same loop shapes (4-core cloud VM, Node 22):

| Loop | Figure |
| --- | --- |
| Sight-line walk | about 3 ns per step in Wasm (M8 5.2, from R4 section 4) |
| A* expansion, 8 neighbours | 300 ns in Wasm (R4 section 4); 410 ns in TypeScript (R2 PERF-TER-10) |
| Threefry-4x32-20 block | 103 to 112 ns in TypeScript, not unrolled (R4 section 4) |
| Record encode | no research figure |

## Probe-based figures of later plans, derated

For the review at stop A. Restating a plan is decided there and at M8 stop A; nothing here changes a budget.

| Figure | Source | Plan's figure | On this machine | Budget |
| --- | --- | --- | --- | --- |
| Route search, per expansion | M5 5.2 | 330 ns | 766 ns | none |
| Route leg of 2 km, worst | M5 5.2 | 190 ms | 441 ms | 200 ms (M5 5.1) |
| Route leg of 20 km, two passes, worst | M5 5.2 | 1.9 s | 4.41 s | 2 s (M5 5.1) |
| Sight-line walk of 250 to 500 cells | M8 5.2 | 1.2 us | 2.79 us | none |
| Tick, F-1000-typical | M8 5.2 | 3.2 ms | 7.43 ms | 5 ms (M8 5.1) |
| Tick, F-1000-dense, two walk helpers | M8 5.2 | 55 ms | 128 ms | 100 ms (M8 5.1) |
| Batch-mode tick, F-platoon, log only | M8 5.2 | 0.15 ms | 0.348 ms | 0.20 ms on 4 cores (M8 5.1) |
| Sim worker per tick, F-1000-typical | M9 5.2 | 3.7 ms | 8.59 ms | none |
| Sim worker tick, F-1000-dense, one helper | M9 5.2 | 75 ms | 174 ms | 100 ms at 10x (M9 5.2) |
| Batch tick with modules and measures | M13 5.2 | 0.22 ms | 0.511 ms | 0.16 ms (M13 5.2) |
| 500 runs on 3 workers | M13 5.2 | 413 s | 959 s | 300 s (M13 5.1) |
