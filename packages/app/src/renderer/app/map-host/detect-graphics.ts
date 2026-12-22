/**
 * Asking the machine for the two WebGL2 contexts of the graphics check (M0 plan 4.10).
 *
 * @remarks
 * Owns: the context requests and reading the adapter's name. The contexts are released at once.
 * Does not own: what the answers mean (`graphics.ts`).
 */
import type { ContextReport, GraphicsReport } from './graphics.ts';

function request(failIfMajorPerformanceCaveat: boolean): ContextReport | null {
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat });
  if (gl === null) return null;
  // `RENDERER` alone is a fixed string in Chromium; the extension gives the adapter.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(
    gl.getParameter(info === null ? gl.RENDERER : info.UNMASKED_RENDERER_WEBGL),
  );
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { renderer };
}

/** What this window's machine answers. */
export function detectGraphics(): GraphicsReport {
  return { strict: request(true), lenient: request(false) };
}
