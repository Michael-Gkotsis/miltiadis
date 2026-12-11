/**
 * Domain core shared by every runtime.
 *
 * @remarks
 * Owns: brands, `Result`, errors, byte helpers, the `Hasher` port, the exact-`Math` module and the schemas of the persisted files (filled in by later M0 tasks).
 * Does not own: anything that touches a database, the DOM or Node; formatting for people.
 * Runs in: every runtime (Web Worker, Node, utility process, renderer, main).
 *
 * INVARIANT: this package imports no other workspace package; Zod is its only run-time dependency (from M00-T09).
 *
 * @see docs/plans/M00-foundations.md section 2.2
 *
 * @packageDocumentation
 */

export {};
