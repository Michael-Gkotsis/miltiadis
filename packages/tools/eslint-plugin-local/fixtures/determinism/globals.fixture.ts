// @path packages/sim/src/globals.ts
// Fixture of the determinism block (SIM-DET-02): banned globals in an engine.
// @fails no-restricted-globals Date
export const a = Date.now();
// @fails no-restricted-globals Intl
export const b = new Intl.NumberFormat();
// @fails no-restricted-globals performance
export const c = performance.now();
// @fails no-restricted-globals crypto
export const d = crypto.getRandomValues(new Uint8Array(1));
// @fails no-restricted-globals navigator
export const e = navigator.userAgent;
// @fails no-restricted-globals setTimeout
setTimeout(() => undefined, 1);
// @fails no-restricted-globals setInterval
setInterval(() => undefined, 1);
// @fails no-restricted-globals setImmediate
setImmediate(() => undefined);
// @fails no-restricted-globals clearTimeout
clearTimeout(undefined);
// @fails no-restricted-globals clearInterval
clearInterval(undefined);
// @fails no-restricted-globals queueMicrotask
queueMicrotask(() => undefined);
// @fails no-restricted-globals WeakRef
export const f = new WeakRef({});
// @fails no-restricted-globals FinalizationRegistry
export const g = new FinalizationRegistry(() => undefined);
// @fails no-restricted-syntax A banned global is also banned
export const h = globalThis.Date;
// A local name that shadows a banned global is not the global.
export const shadow = (Date: number): number => Date;

// @path packages/tools/src/not-an-engine.ts
// The block applies to engines only: the same code passes in `tools`.
export const stamp = Date.now() + Math.sin(2) ** 2;
setTimeout(() => undefined, 1);
