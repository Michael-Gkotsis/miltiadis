/**
 * Asking the machine for the two WebGL2 contexts of the graphics check and of the hardware probe
 * (M0 plan 3.1, 4.10).
 *
 * @remarks
 * Owns: the context requests and reading what each says of its adapter. The contexts are released at
 * once.
 * Does not own: what the answers mean (`graphics-class.ts`).
 * Runs in: Electron renderer.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import { graphicsClassOf, type ContextReport, type GraphicsReport } from './graphics-class.ts';

interface ContextFacts extends ContextReport {
  readonly vendor: string;
  readonly maxTextureSize: number;
  readonly timerQuery: boolean;
}

function request(failIfMajorPerformanceCaveat: boolean): ContextFacts | null {
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat });
  if (gl === null) return null;
  // `RENDERER` and `VENDOR` alone are fixed strings in Chromium; the extension gives the adapter.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const facts = {
    renderer: String(gl.getParameter(info === null ? gl.RENDERER : info.UNMASKED_RENDERER_WEBGL)),
    vendor: String(gl.getParameter(info === null ? gl.VENDOR : info.UNMASKED_VENDOR_WEBGL)),
    maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
    timerQuery: gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return facts;
}

/** What this window's machine answers. */
export function detectGraphics(): GraphicsReport {
  return { strict: request(true), lenient: request(false) };
}

/** The graphics entry of a hardware profile, the names cut to what the format holds. */
export function readGraphicsFacts(): HardwareProfile['graphics'] {
  const strict = request(true);
  const lenient = request(false);
  const found = strict ?? lenient;
  return {
    webgl2: found !== null,
    class: graphicsClassOf({ strict, lenient }),
    vendor: (found?.vendor ?? '').slice(0, 120),
    renderer: (found?.renderer ?? '').slice(0, 200),
    maxTextureSize: found?.maxTextureSize ?? 0,
    timerQuery: found?.timerQuery ?? false,
  };
}
