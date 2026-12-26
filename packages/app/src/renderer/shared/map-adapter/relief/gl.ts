/**
 * What the layers that stand on raised ground share of WebGL (ADR-0073).
 *
 * @remarks
 * Owns: making a program, a colour as the graphics card takes it, and the metres of the world square.
 * Does not own: the layers (`air-layer.ts`, `roof-layer.ts`).
 * Runs in: Electron renderer.
 */
import { InvariantError } from '@miltiadis/domain';
import { EQUATOR_M } from '../view.ts';

/** `#rrggbb` as the graphics card takes it: red, green and blue, 0 to 1. */
export const inkOf = (hex: string): readonly [number, number, number] => {
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};

/** Ground metres along the side of the world square, at `y` of it. */
export const metresAt = (y: number): number => EQUATOR_M / Math.cosh(Math.PI * (1 - 2 * y));

/** A program of two shaders. */
export function programOf(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) throw new InvariantError('relief.no-shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) === false && !gl.isContextLost()) {
    throw new InvariantError('relief.program');
  }
  return program;
}
