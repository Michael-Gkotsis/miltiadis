/**
 * Terrain engine entry point.
 *
 * @remarks
 * Owns: the kernel module loader, the spike memory layout and the kernel self-test (filled in by later M0 tasks).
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
