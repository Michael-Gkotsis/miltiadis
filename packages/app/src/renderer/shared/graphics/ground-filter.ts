/**
 * Whether the graphics card filters a surface that is looked at from a low angle (anisotropic filtering).
 *
 * @remarks
 * Owns: trying it with a drawing of its own. Asking is not enough: a driver may offer the filter, take the
 * request and still not filter, as its own settings say.
 * Does not own: what is done without it (`shared/map-adapter/relief/sharp-ground.ts`) or showing the answer
 * (`widgets/perf-overlay`).
 * Runs in: Electron renderer.
 */

/** Texels on a side of the test, each column black or white. */
const COLUMNS = 64;
/** Rows that one pixel of the test spans, while it spans one column: a view from about 7 degrees. */
const SQUEEZE = 8;
/** A smaller step of 255 between two columns has been blurred away. */
const LEAST_STEP = 64;

const VERTEX = `#version 300 es
out vec2 v_at;
void main() {
  v_at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(v_at * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_columns;
in vec2 v_at;
out vec4 color;
void main() { color = texture(u_columns, v_at); }`;

/**
 * Draws columns squeezed along their length and looks whether they are still told apart. It has a context
 * of its own, so nothing of the map's is touched. True where it cannot be tried.
 */
export function filtersAlongGround(): boolean {
  const gl = new OffscreenCanvas(COLUMNS, COLUMNS / SQUEEZE).getContext('webgl2');
  if (gl === null) return true;
  try {
    const program = gl.createProgram();
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(kind);
      if (shader === null) return true;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return true;
    const texels = Uint8Array.from({ length: COLUMNS * COLUMNS * 4 }, (_, i) =>
      i % 4 === 3 || (i >> 2) % 2 === 0 ? 255 : 0,
    );
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const [side, form, bytes] = [COLUMNS, gl.RGBA, gl.UNSIGNED_BYTE];
    gl.texImage2D(gl.TEXTURE_2D, 0, form, side, side, 0, form, bytes, texels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const filter = gl.getExtension('EXT_texture_filter_anisotropic');
    if (filter !== null) {
      const most = Number(gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
      gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, most);
    }
    gl.useProgram(program);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const row = new Uint8Array(COLUMNS * 4);
    gl.readPixels(0, COLUMNS / SQUEEZE / 2, COLUMNS, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    const middle = (COLUMNS / 2) * 4;
    return Math.abs((row[middle] ?? 0) - (row[middle + 4] ?? 0)) >= LEAST_STEP;
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
