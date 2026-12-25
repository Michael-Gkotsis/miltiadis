/**
 * Keeps the picture on raised ground sharp where it is looked at from a low angle (M2 plan T41; ADR-0073).
 *
 * @remarks
 * Owns: finding out whether the graphics card filters along the ground (anisotropic filtering), how far
 * the textures of the ground may be blurred where it does not, and the detail of the aerial photo there.
 * Does not own: the textures (MapLibre's painter) or the style (`../style/build-style.ts`).
 * Runs in: Electron renderer.
 *
 * MapLibre asks for the filter and relies on it. A driver may take the request and still not filter: at a
 * low angle roads and photo then lose their detail across the view as well as along it.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';

/** Texels on a side of the test, each column black or white. */
const COLUMNS = 64;
/** Rows that one pixel of the test spans, while it spans one column: a view from about 7 degrees. */
const SQUEEZE = 8;
/** A smaller step of 255 between two columns has been blurred away. */
const LEAST_STEP = 64;

/** Halvings of a texture where the card does not filter: more blurs roads, fewer let them flicker. */
const MOST_HALVINGS = 1;

/** How many zooms may stand on the screen, and how many more tiles a low view may take: MapLibre's own. */
const USUAL_DETAIL = [9.314, 3] as const;
/** The photo as fine across the view as from above; from a low angle about twice as many tiles. */
const FULL_DETAIL = [6.5, 20] as const;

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
export function filtersAlongGround(isAsked = true): boolean {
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
    if (filter !== null && isAsked) {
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

/** Keeps the ground of `map` sharp; `isFiltered` tries the card, once, when the ground is first raised. */
export function createSharpGround(
  map: Pick<MapLibreMap, 'painter' | 'getSource' | 'setSourceTileLodParams'>,
  photo: string,
  isFiltered: () => boolean = filtersAlongGround,
): {
  /** After each new style and each new context, which bring sources and a painter of their own. */
  apply(isRaised: boolean): void;
} {
  let hasFilter: boolean | null = null;
  const limited = new WeakSet();
  /** The textures that `painter` makes for the ground from now on are not blurred further. */
  const limit = (painter: MapLibreMap['painter']): void => {
    if (limited.has(painter)) return;
    limited.add(painter);
    const acquire = painter.acquireRTT.bind(painter);
    painter.acquireRTT = (size) => {
      const made = acquire(size);
      const { gl } = painter.context;
      made.texture.bind(gl.LINEAR, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, MOST_HALVINGS);
      return made;
    };
  };
  return {
    apply(isRaised) {
      if (isRaised) {
        hasFilter ??= isFiltered();
        if (!hasFilter) limit(map.painter);
      }
      if (map.getSource(photo) === undefined) return;
      const [zooms, ratio] = isRaised ? FULL_DETAIL : USUAL_DETAIL;
      map.setSourceTileLodParams(zooms, ratio, photo);
    },
  };
}
