/**
 * Simulation engine entry point.
 *
 * @remarks
 * Owns: the Wasm-backed `Hasher` adapter (`createWasmHasherFactory`, M00-T12), the golden digest check of
 * the runtimes that no unit test reaches (`goldenHolds`, M00-T21) and, from M00-T22, the
 * kernel probe loops.
 * Does not own: terrain analysis and the kernel loader (`terrain`); anything that formats for people.
 * Runs in: Web Worker, Node, utility process. No DOM.
 *
 * INVARIANT: imports `domain` and `terrain` only.
 *
 * @see docs/plans/M00-foundations.md sections 2.2 and 7.2
 *
 * @packageDocumentation
 */

export { goldenHolds, type GoldenResult } from './digest/golden.ts';
export { createWasmHasherFactory } from './digest/sha256-wasm.ts';
