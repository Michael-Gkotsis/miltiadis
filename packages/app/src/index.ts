/**
 * Application package marker (skeleton at M0).
 *
 * @remarks
 * Owns: the Electron shell: main, preload, renderer, workers and the utility process. Each becomes its own
 * project when its task adds it.
 * Does not own: the engines (`domain`, `terrain`, `sim`) or the symbol library (`symbology`); it uses them
 * through their entry points.
 * Runs in: Electron main, preload, renderer, workers, utility process.
 *
 * INVARIANT: engine run-time code is imported only in `workers/` and `main/probe/`; types may be imported anywhere.
 *
 * @see docs/plans/M00-foundations.md sections 2.4 and 2.5
 *
 * @packageDocumentation
 */

export {};
