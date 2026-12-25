/**
 * Lines that stand in the air over the ground in 3D, such as a line of sight (M2 plan, T40; ADR-0073).
 *
 * @remarks
 * Owns: the WebGL2 program, one buffer for all lines, and the layer on the map, which is there only while the
 * ground is raised and there are lines. A line is drawn twice: what the camera sees at full strength, and what
 * the ground hides fainter, so that its course under a hill can be followed.
 * Does not own: the heights of a line (its creator) or the ground (MapLibre).
 * Runs in: Electron renderer.
 *
 * INVARIANT: as in `../points/instanced-layer.ts`: WebGL is called in `render` only, and the objects live as
 * long as the context, not as the layer.
 */
import { InvariantError } from '@miltiadis/domain';
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { worldFromGeodetic, type WorldPoint } from '../points/mercator-grid.ts';
import type { MapColor, MapPalette } from '../style/look.ts';
import { EQUATOR_M, WORLD_PX } from '../view.ts';

const LAYER_ID = 'air';

/** The colours of these lines, by token name; the values are those of the map's look. */
export type AirColor = Extract<MapColor, 'map-seen' | 'map-drawing' | 'map-blocked'>;

/** `#rrggbb` as the graphics card takes it: red, green and blue, 0 to 1. */
const inkOf = (hex: string): readonly [number, number, number] => {
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};

/** A place of a line. UNITS: heights are metres as the ground of the pack counts them, not raised. */
export interface AirPoint {
  readonly lonDeg: number;
  readonly latDeg: number;
  readonly heightM: number;
  /** The foot of the wall under the line; null for no wall. */
  readonly footM: number | null;
}
/** A line from place to place, all in one look. */
export interface AirLine {
  readonly points: readonly AirPoint[];
  readonly color: AirColor;
  readonly isDashed: boolean;
  readonly widthPx: number;
  /** 0 to 1; 1 when left out. */
  readonly opacity?: number;
}

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_from;
layout(location = 1) in vec3 a_to;
layout(location = 2) in vec4 a_side;
layout(location = 3) in vec4 a_color;
uniform mat4 u_matrix;
uniform vec2 u_viewport;
uniform float u_up;
out vec4 v_color;
out float v_along;
void main() {
  vec4 p = u_matrix * vec4(a_from.xy, a_from.z * u_up, 1.0);
  vec4 q = u_matrix * vec4(a_to.xy, a_to.z * u_up, 1.0);
  vec4 at = a_side.x < 0.5 ? p : q;
  if (a_side.z > 0.0 && p.w > 0.0 && q.w > 0.0) {
    vec2 way = (q.xy / q.w - p.xy / p.w) * u_viewport;
    vec2 across = length(way) > 0.0 ? normalize(vec2(-way.y, way.x)) : vec2(0.0, 1.0);
    at.xy += across * a_side.y * a_side.z / u_viewport * at.w;
  }
  gl_Position = at;
  v_color = a_color;
  v_along = a_side.w;
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec4 v_color;
in float v_along;
uniform float u_strength;
uniform float u_dash_m;
out vec4 fragColor;
void main() {
  if (v_along >= 0.0 && fract(v_along / u_dash_m) > 0.6) discard;
  float a = v_color.a * u_strength;
  fragColor = vec4(v_color.rgb * a, a);
}`;
/** Of a vertex: both ends of its piece; end, side, width and metres along the line; colour. */
const FLOATS = 14;
/** The strength of what the ground hides, and of the wall. */
const FAINT = 0.6;
const WALL = 0.22;
/** A dash with its gap, about, in CSS pixels. */
const DASH_PX = 14;
/** Two triangles: which end of a piece and which side of it each vertex is. */
const CORNERS = [
  [0, -1],
  [1, -1],
  [0, 1],
  [1, -1],
  [1, 1],
  [0, 1],
] as const;
type Uniform = 'u_matrix' | 'u_viewport' | 'u_up' | 'u_strength' | 'u_dash_m';

function programOf(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) throw new InvariantError('air-layer.no-shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) === false && !gl.isContextLost()) {
    throw new InvariantError('air-layer.program');
  }
  return program;
}

/** How much smaller than at the equator a metre of the world is at `y` of the world square. */
const latitudeScale = (y: number): number => 1 / Math.cosh(Math.PI * (1 - 2 * y));

/** Vertices of `lines`, walls first, as offsets from `origin`. */
function verticesOf(lines: readonly AirLine[], origin: WorldPoint, palette: MapPalette) {
  const walls: number[] = [];
  const strokes: number[] = [];
  for (const { points, color, isDashed, widthPx, opacity = 1 } of lines) {
    const ink = inkOf(palette[color]);
    const places = points.map((p) => {
      const w = worldFromGeodetic(p.latDeg, p.lonDeg);
      return { ...p, x: w.x - origin.x, y: w.y - origin.y };
    });
    const first = places[0];
    const last = places.at(-1);
    if (first === undefined || last === undefined) continue;
    const metres = EQUATOR_M * latitudeScale(origin.y);
    let alongM = 0;
    for (let i = 1; i < places.length; i += 1) {
      const [p, q] = [places[i - 1], places[i]];
      if (p === undefined || q === undefined) continue;
      const lengthM = Math.hypot(q.x - p.x, q.y - p.y) * metres;
      for (const [end, side] of CORNERS) {
        strokes.push(p.x, p.y, p.heightM, q.x, q.y, q.heightM);
        strokes.push(end, side, widthPx, isDashed ? alongM + end * lengthM : -1, ...ink, opacity);
      }
      alongM += lengthM;
      if (p.footM === null || q.footM === null) continue;
      const wall = (at: typeof p, z: number): void => {
        walls.push(at.x, at.y, z, at.x, at.y, z, 0, 0, 0, -1);
        walls.push(...ink, WALL * opacity);
      };
      wall(p, p.footM);
      wall(q, q.footM);
      wall(p, p.heightM);
      wall(q, q.footM);
      wall(q, q.heightM);
      wall(p, p.heightM);
    }
  }
  return { data: new Float32Array([...walls, ...strokes]), walls: walls.length / FLOATS };
}

/** The lines in the air. */
export interface AirLayer {
  /** Replaces all lines. */
  setLines(lines: readonly AirLine[]): void;
}

/** Makes the layer; `restore` puts it on every new style, `lost` forgets the objects of a lost context. */
export function createAirLayer(
  map: MapLibreMap,
  /** The colours of now. */
  palette: () => MapPalette,
  /** How many times its height the ground is raised; null for no lines at all. */
  exaggeration: () => number | null,
  /** The layer under which the lines lie. */
  before: () => string | undefined,
  isStyleLoaded: () => boolean,
): AirLayer & {
  restore(): void;
  lost(): void;
  /** Puts the lines of this map on another. */
  copyTo(other: AirLayer): void;
} {
  let lines: readonly AirLine[] = [];
  let origin: WorldPoint = { x: 0, y: 0 };
  let isStale = true;
  let painted = palette();
  let walls = 0;
  let count = 0;
  let held: {
    readonly program: WebGLProgram;
    readonly vao: WebGLVertexArrayObject;
    readonly buffer: WebGLBuffer;
    readonly at: Readonly<Record<Uniform, WebGLUniformLocation | null>>;
  } | null = null;
  const matrix = new Float32Array(16);

  const make = (gl: WebGL2RenderingContext) => {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [at, size, from] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 4, 6],
      [3, 4, 10],
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, FLOATS * 4, from * 4);
    }
    gl.bindVertexArray(null);
    const program = programOf(gl);
    const at = (name: Uniform) => gl.getUniformLocation(program, name);
    return {
      program,
      vao,
      buffer,
      at: {
        u_matrix: at('u_matrix'),
        u_viewport: at('u_viewport'),
        u_up: at('u_up'),
        u_strength: at('u_strength'),
        u_dash_m: at('u_dash_m'),
      },
    };
  };

  const render = (
    gl: WebGL2RenderingContext,
    { defaultProjectionData }: CustomRenderMethodInput,
  ): void => {
    const up = exaggeration();
    if (up === null || lines.length === 0) return;
    held ??= make(gl);
    // Another look: the colours lie in the buffer.
    if (painted !== palette()) {
      painted = palette();
      isStale = true;
    }
    if (isStale) {
      isStale = false;
      const first = lines[0]?.points[0];
      origin = first === undefined ? origin : worldFromGeodetic(first.latDeg, first.lonDeg);
      const made = verticesOf(lines, origin, painted);
      gl.bindBuffer(gl.ARRAY_BUFFER, held.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, made.data, gl.STATIC_DRAW);
      walls = made.walls;
      count = made.data.length / FLOATS;
    }
    const m = defaultProjectionData.mainMatrix;
    for (let i = 0; i < 12; i += 1) matrix[i] = m[i] ?? 0;
    for (let row = 0; row < 4; row += 1) {
      matrix[12 + row] =
        (m[row] ?? 0) * origin.x + (m[4 + row] ?? 0) * origin.y + (m[12 + row] ?? 0);
    }
    const { at } = held;
    const metres = EQUATOR_M * latitudeScale(origin.y);
    gl.useProgram(held.program);
    gl.uniformMatrix4fv(at.u_matrix, false, matrix);
    // As the ground of the map: heights are of the scale of the middle of the view, not of the line's place.
    const { y: middle } = worldFromGeodetic(map.getCenter().lat, 0);
    gl.uniform1f(at.u_up, up / (EQUATOR_M * latitudeScale(middle)));
    const canvas = map.getCanvas();
    gl.uniform2f(at.u_viewport, canvas.clientWidth, canvas.clientHeight);
    // In steps of twice the length, so that the dashes stand still while the map is zoomed a little.
    const dashM = (DASH_PX * metres) / (WORLD_PX * 2 ** map.getZoom());
    gl.uniform1f(at.u_dash_m, 2 ** Math.round(Math.log2(dashM)));
    gl.bindVertexArray(held.vao);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.depthFunc(gl.GREATER);
    gl.uniform1f(at.u_strength, FAINT);
    gl.drawArrays(gl.TRIANGLES, walls, count - walls);
    gl.depthFunc(gl.LEQUAL);
    gl.uniform1f(at.u_strength, 1);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.bindVertexArray(null);
  };
  const layer: CustomLayerInterface = {
    id: LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    render,
  };
  const restore = (): void => {
    if (!isStyleLoaded()) return;
    const isThere = map.getLayer(LAYER_ID) !== undefined;
    const isDue = lines.length > 0 && exaggeration() !== null;
    if (isDue && !isThere) map.addLayer(layer, before());
    if (!isDue && isThere) map.removeLayer(LAYER_ID);
  };
  return {
    restore,
    copyTo(other) {
      other.setLines(lines);
    },
    lost() {
      held = null;
      isStale = true;
    },
    setLines(next) {
      if (next.length === 0 && lines.length === 0) return;
      lines = next;
      isStale = true;
      restore();
      map.triggerRepaint();
    },
  };
}
