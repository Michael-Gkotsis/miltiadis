/**
 * Path B of the point layer: one MapLibre custom layer that draws every point in one instanced call
 * (M1 plan 4.12; PERF-REN-02).
 *
 * @remarks
 * Owns: its WebGL2 program, quad, instance buffer and atlas texture, when they are made and freed, and
 * the layer on the map.
 * Does not own: the shaders (`shaders.ts`), the pictures (`icons.ts`) or keeping paths through a new
 * style (`point-paths.ts`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: every WebGL call that binds anything is made in `render`, after which MapLibre forgets
 * what it holds of the context. A binding made outside it would leave MapLibre writing to a buffer
 * that is no longer bound.
 *
 * INVARIANT: the objects live as long as the context, not as the layer: `setStyle` drops a custom
 * layer without `onRemove`, and the layer put back draws with the same objects. `onRemove` is called by
 * `removeLayer` and when the context is lost.
 *
 * UNITS: the instance buffer is that of `instance-buffer.ts`, 24 bytes per instance.
 *
 * THREAD: renderer main thread only. `tick.buffer` is read during `publish` and not kept.
 *
 * PERF: one upload per published tick, never one per frame, and one draw call a frame; the vertex
 * shader interpolates between the two places of a tick.
 * Bench: map.r1000.path-b.frame.scripted-60hz.p95
 */
import { InvariantError } from '@miltiadis/domain';
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import type { MapPalette } from '../style/look.ts';
import { ATLAS_PX, atlasPixels, ICON_CSS_PX } from './icons.ts';
import { INSTANCE_BYTES, INSTANCE_FIELD } from './instance-buffer.ts';
import { worldFromGeodetic } from './mercator-grid.ts';
import type { AttachedPointPath, PointPathOptions, PointTick } from './point-path.ts';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shaders.ts';

/** The corners of a mark, as a triangle strip. */
const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const UNIFORMS = [
  'u_matrix',
  'u_viewport',
  'u_alpha',
  'u_size',
  'u_camera_distance',
  'u_atlas',
] as const;

interface Objects {
  readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  readonly vao: WebGLVertexArrayObject;
  readonly quad: WebGLBuffer;
  readonly instances: WebGLBuffer;
  readonly atlas: WebGLTexture;
  readonly uniforms: ReadonlyMap<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

function compile(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const;
  for (const [type, source] of shaders) {
    const shader = gl.createShader(type);
    if (shader === null) throw new InvariantError('point-layer.no-shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // Freed with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Makes the objects in `gl` and leaves them bound to the vertex array only. */
function create(gl: WebGL2RenderingContext, capacity: number, palette: MapPalette): Objects {
  const program = compile(gl);
  const vao = gl.createVertexArray();
  const quad = gl.createBuffer();
  const instances = gl.createBuffer();
  const atlas = gl.createTexture();

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  gl.bufferData(gl.ARRAY_BUFFER, capacity * INSTANCE_BYTES, gl.DYNAMIC_DRAW);
  const { prev, curr, prevHeading, icon } = INSTANCE_FIELD;
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, INSTANCE_BYTES, prev);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, INSTANCE_BYTES, curr);
  gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_SHORT, INSTANCE_BYTES, prevHeading);
  gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_BYTE, INSTANCE_BYTES, icon);
  for (let location = 1; location <= 4; location += 1) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribDivisor(location, 1);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const pixels = atlasPixels(palette);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    ATLAS_PX,
    ATLAS_PX,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  return {
    gl,
    program,
    vao,
    quad,
    instances,
    atlas,
    uniforms: new Map(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])),
  };
}

function free({ gl, program, vao, quad, instances, atlas }: Objects): void {
  gl.deleteProgram(program);
  gl.deleteVertexArray(vao);
  gl.deleteBuffer(quad);
  gl.deleteBuffer(instances);
  gl.deleteTexture(atlas);
}

/**
 * The instanced path as the layer `id` of `map`.
 */
export function createInstancedPath(
  map: MapLibreMap,
  id: string,
  palette: MapPalette,
  { origin, capacity }: PointPathOptions,
): AttachedPointPath {
  // The newest tick, kept so that a new context can be filled again.
  const latest = new Uint8Array(capacity * INSTANCE_BYTES);
  const matrix = new Float32Array(16);
  const translated = new Float64Array(16);
  const counted = { draws: 0, uploads: 0, uploadBytes: 0, droppedTicks: 0 };
  let count = 0;
  let alpha = 1;
  let isStale = false;
  let objects: Objects | null = null;

  const repaint = (): void => {
    map.triggerRepaint();
  };

  /** Frees the objects; on a lost context the calls do nothing. */
  const release = (): void => {
    if (objects !== null) free(objects);
    objects = null;
  };

  const draw = (held: Objects, { defaultProjectionData }: CustomRenderMethodInput): void => {
    const { gl, uniforms } = held;
    const of = (name: (typeof UNIFORMS)[number]) => uniforms.get(name) ?? null;
    const m = defaultProjectionData.mainMatrix;
    // PERF: a float32 cannot place absolute Mercator coordinates finer than metres, so the origin is
    // taken into the matrix here, in float64, and the buffer holds small offsets (PERF-REN-02).
    // Bench: map.r1000.path-b.frame.scripted-60hz.p95
    translated.set(m);
    for (let row = 0; row < 4; row += 1) {
      // SAFETY: a matrix has 16 elements and `row` is 0 to 3, so `?? 0` never applies.
      translated[12 + row] =
        (m[row] ?? 0) * origin.x + (m[4 + row] ?? 0) * origin.y + (m[12 + row] ?? 0);
    }
    matrix.set(translated);
    // The distance of the camera to the middle of the view, as `clip.w` gives it for a place.
    const centre = map.getCenter();
    const middle = worldFromGeodetic(centre.lat, centre.lng);
    const distance = m[3] * middle.x + m[7] * middle.y + m[15];
    const canvas = map.getCanvas();

    gl.useProgram(held.program);
    gl.bindVertexArray(held.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, held.atlas);
    gl.uniform1i(of('u_atlas'), 0);
    gl.uniformMatrix4fv(of('u_matrix'), false, matrix);
    gl.uniform2f(of('u_viewport'), canvas.clientWidth, canvas.clientHeight);
    gl.uniform1f(of('u_alpha'), alpha);
    gl.uniform1f(of('u_size'), ICON_CSS_PX);
    gl.uniform1f(of('u_camera_distance'), distance);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    counted.draws += 1;
    // INVARIANT: MapLibre's state is left as found: nothing stays bound after a custom layer.
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    gl.useProgram(null);
  };

  const layer: CustomLayerInterface = {
    id,
    type: 'custom',
    renderingMode: '2d',
    render(gl, args) {
      if (count === 0) return;
      if (objects === null) {
        objects = create(gl, capacity, palette);
        isStale = true;
      }
      if (isStale) {
        const bytes = count * INSTANCE_BYTES;
        gl.bindBuffer(gl.ARRAY_BUFFER, objects.instances);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, latest, 0, bytes);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        counted.uploads += 1;
        counted.uploadBytes += bytes;
        isStale = false;
      }
      draw(objects, args);
    },
    onRemove: release,
  };

  return {
    publish(tick: PointTick) {
      if (tick.count > capacity) {
        throw new InvariantError('point-layer.over-capacity', { data: { count: tick.count } });
      }
      latest.set(new Uint8Array(tick.buffer, 0, tick.count * INSTANCE_BYTES));
      // The tick before was never drawn.
      if (isStale) counted.droppedTicks += 1;
      isStale = true;
      count = tick.count;
      // PERF: repaint on change only (PERF-REN-12). Bench: map.idle.frames-in-5s
      repaint();
      return Promise.resolve();
    },
    setAlpha(next) {
      const bounded = Math.min(Math.max(next, 0), 1);
      if (bounded === alpha) return;
      alpha = bounded;
      repaint();
    },
    counters: () => ({ ...counted }),
    attach() {
      if (map.getLayer(id) === undefined) map.addLayer(layer);
    },
    lost: release,
    remove() {
      if (map.getLayer(id) !== undefined) map.removeLayer(id);
      // A style that is loading holds no layer, and the objects may still be there.
      release();
      count = 0;
      repaint();
    },
  };
}
