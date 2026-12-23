/**
 * What the window's WebGL2 says of this machine (M0 plan 4.10).
 *
 * @remarks
 * Owns: the public API of the `graphics` segment of `shared`: the context requests and the graphics
 * class.
 * Does not own: the graphics state of the shell (`app/map-host`) or the hardware probe
 * (`widgets/diagnostics-panel`).
 * Runs in: Electron renderer.
 */
export { detectGraphics, readGraphicsFacts } from './detect-graphics.ts';
export { graphicsClassOf } from './graphics-class.ts';
export type { ContextReport, GraphicsClass, GraphicsReport } from './graphics-class.ts';
