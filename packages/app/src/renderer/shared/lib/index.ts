/**
 * Small pure helpers of the renderer (M0 plan 2.1, 8).
 *
 * @remarks
 * Owns: the public API of the `lib` segment of `shared`: the number formatters (STD-I18N-05) and
 * the target-size measuring that canary S-11 and the journeys share.
 * Does not own: messages (`shared/i18n`). Engines never format.
 * Runs in: Electron renderer.
 */
export { formatCount, formatMeasure } from './format-number.ts';
export { measureTargets } from './measure-targets.ts';
