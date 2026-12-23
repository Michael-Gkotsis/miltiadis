<!-- GENERATED: by `pnpm tools api-report` (packages/tools/src/docs/api-report.ts) from the built declarations. Do not edit. -->

# API report: `@miltiadis/sim`

Every name that `@miltiadis/sim` exports, with its declaration (STD-CMT-18). A change here is a change of the public interface.

## `@miltiadis/sim`

```ts
export interface GoldenResult {
    readonly ts: boolean;
    readonly wasm: boolean;
}
export declare function createWasmHasherFactory(k: KernelInstance): HasherFactory;
export declare function goldenHolds(k: KernelInstance): GoldenResult;
```

## `@miltiadis/sim/probe-loops`

```ts
export declare const CALIBRATION_LOOPS: Readonly<Record<CalibrationLoopId, () => ProbeLoop>>;
export type CalibrationLoopId = 'arithmetic' | 'memoryWalk';
export declare const PROBE_LOOPS: Readonly<Record<ProbeLoopId, () => ProbeLoop>>;
export interface ProbeLoop {
    readonly opsPerRun: number;
    readonly expected: number;
    readonly run: () => number;
}
export type ProbeLoopId = 'sightLine' | 'astar' | 'threefry' | 'recordEncode';
export declare const SUSTAINED_ROUND: Readonly<Record<ProbeLoopId, number>>;
export declare function keySchedule(key: readonly [
    number,
    number,
    number,
    number
]): Uint32Array;
export declare function threefry4x32(c0: number, c1: number, c2: number, c3: number, schedule: Uint32Array, out: Uint32Array, at: number): void;
```
