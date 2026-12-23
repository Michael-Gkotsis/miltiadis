// @path packages/sim/src/digest/good.ts
/**
 * Hashes a block list into a digest.
 *
 * @remarks
 * Owns: the digest loop.
 * Does not own: padding (`domain`).
 * Runs in: Web Worker, Node, utility process.
 */
export const good = 1;

// @path packages/sim/src/index.ts
/**
 * The sim engine.
 *
 * @remarks
 * Owns: the engine.
 * Does not own: the app.
 * Runs in: Web Worker.
 *
 * @packageDocumentation
 */
export {};

// @path packages/sim/src/generated.ts
// GENERATED: gen-abi.ts from abi.json
export const generated = 1;

// @path packages/sim/src/digest/no-header.ts
// @fails local/module-header noHeader
export const a = 1;

// @path packages/sim/src/digest/header-after-code.ts
// @fails local/module-header noHeader
export const b = 1;
/**
 * A header after the first statement is no header.
 *
 * @remarks
 * Owns: nothing.
 * Does not own: anything.
 * Runs in: nowhere.
 */

// @path packages/sim/src/digest/line-comment.ts
// @fails local/module-header notTsdoc
// Owns: a line comment is not a TSDoc header.
export const c = 1;

// @path packages/sim/src/digest/block-comment.ts
// @fails local/module-header notTsdoc
/* Owns: a plain block comment is not a TSDoc header either. */
export const d = 1;

// @path packages/sim/src/digest/no-purpose.ts
// @fails local/module-header noPurpose
/**
 * @remarks
 * Owns: the loop.
 * Does not own: padding.
 * Runs in: Web Worker.
 */
export const e = 1;

// @path packages/sim/src/digest/no-owns.ts
// @fails local/module-header missingOwns
/**
 * Hashes a block list.
 *
 * @remarks
 * Does not own: padding.
 * Runs in: Web Worker.
 */
export const f = 1;

// @path packages/sim/src/digest/empty-owns.ts
// @fails local/module-header missingOwns
/**
 * Hashes a block list.
 *
 * @remarks
 * Owns:
 * Does not own: padding.
 * Runs in: Web Worker.
 */
export const g = 1;

// @path packages/sim/src/digest/no-does-not-own.ts
// @fails local/module-header missingDoesNotOwn
/**
 * Hashes a block list.
 *
 * @remarks
 * Owns: the loop.
 * Runs in: Web Worker.
 */
export const h = 1;

// @path packages/sim/src/digest/no-runs-in.ts
// @fails local/module-header missingRunsIn
/**
 * Hashes a block list.
 *
 * @remarks
 * Owns: the loop.
 * Does not own: padding.
 */
export const i = 1;

// @path packages/terrain/src/index.ts
// @fails local/module-header missingPackageDoc
/**
 * The terrain engine.
 *
 * @remarks
 * Owns: the engine.
 * Does not own: the app.
 * Runs in: Web Worker.
 */
export {};

// @path packages/app/src/renderer/widgets/map-canvas/index.ts
// @fails local/module-header noHeader
export { MapCanvas } from './map-canvas.ts';

// @path packages/app/src/renderer/widgets/map-canvas/map-canvas.ts
export const mapCanvas = 1;

// @path packages/sim/src/digest/sample.test.ts
export const aTestFileNeedsNoHeader = 1;
