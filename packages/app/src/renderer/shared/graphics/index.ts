/**
 * What the window's WebGL2 says of this machine (M0 plan 4.10).
 *
 * @remarks
 * Owns: the public API of the `graphics` segment of `shared`: the context requests, the graphics
 * class and the test of the low-angle filter.
 * Does not own: the graphics state of the shell (`app/map-host`) or the hardware probe
 * (`widgets/diagnostics-panel`).
 * Runs in: Electron renderer.
 */
export { detectGraphics, readGraphicsFacts } from './detect-graphics.ts';
export { filtersAlongGround } from './ground-filter.ts';
export { graphicsClassOf } from './graphics-class.ts';
export type { ContextReport, GraphicsClass, GraphicsReport } from './graphics-class.ts';
