/**
 * Simulation engine entry point.
 *
 * @remarks
 * Owns: the Wasm-backed `Hasher` adapter and the kernel probe loops (filled in by later M0 tasks).
 * Does not own: terrain analysis (`terrain`); anything that formats for people.
 * Runs in: Web Worker, Node, utility process. No DOM.
 *
 * INVARIANT: imports `domain` and `terrain` only.
 *
 * @see docs/plans/M00-foundations.md section 2.2
 *
 * @packageDocumentation
 */

export {};
