/**
 * Terrain engine entry point.
 *
 * @remarks
 * Owns: nothing yet at M0. The kernel module loader, the spike memory layout and the kernel self-test
 * are the sub-path `@miltiadis/terrain/kernels` (`src/kernels/index.ts`); terrain analysis arrives here
 * from M2.
 * Does not own: the Rust kernels themselves (`crates/`); anything that formats for people.
 * Runs in: Web Worker, Node, utility process. No DOM.
 *
 * INVARIANT: imports `domain` only.
 *
 * @see docs/plans/M00-foundations.md section 2.2
 *
 * @packageDocumentation
 */

export {};
