/**
 * Buildings with measured heights on the raised ground of the map: upright walls, and the photo on the roof
 * (M17; ADR-0100).
 *
 * @remarks
 * Owns: reading tiles of buildings and how much of the photo they get, their triangles and pictures on the
 * graphics card, and the layer on the map, which is there only while raised ground shows such buildings.
 * Does not own: which tiles are wanted (`roof-tiles.ts`), the shapes (`workers/standing/roofs.ts`), taking the same buildings out of the ground
 * (`../pmtiles/protocol.ts`) or the switch (`relief.ts`).
 * Runs in: Electron renderer.
 *
 * A building far away has fewer triangles and a smaller picture, so the work is about the same at every zoom. Where
 * the ground is too coarse for bodies, it is itself raised to the buildings.
 *
 * INVARIANT: as in `air-layer.ts`: WebGL is called in `render` only, and when the layer goes; and the objects live as long as the context,
 * not as the layer.
 */
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import type { RoofMesh } from '../../worker-client/index.ts';
import { DataError } from '@miltiadis/domain';
import type { Archive } from '../frame-ground.ts';
import { worldFromGeodetic } from '../points/mercator-grid.ts';
import { tileAt, tileUrlOf, type PackProtocol } from '../pmtiles/protocol.ts';
import { inkOf, metresAt, programOf } from './gl.ts';
import { groundOf, roofTilesOn, standInsFor, WHOLE, type At, type Part } from './roof-tiles.ts';

const LAYER_ID = 'roofs';
/** The dots along the picture of a tile, which is some 512 CSS pixels wide on the screen. */
const PICTURE_PX = 1024;
/** Tiles out of view that are kept. */
const SPARE = 12;
/** Tiles that are made at the same time. */
const AT_ONCE = 3;
/** How often a tile is asked for when something else than its bytes was at fault, such as a worker that ended. */
const TRIES = 3;
/** UNITS: m. The highest that a building may stand over the ground of its tile to be looked for in the view. */
const TALLEST_M = 300;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_corner;
uniform mat4 u_matrix;
uniform float u_up;
uniform vec3 u_part;
out vec2 v_at;
out vec2 v_on;
out float v_light;
void main() {
  v_at = a_corner.xy;
  gl_Position = u_matrix * vec4(a_corner.xy, a_corner.z * u_up, 1.0);
  v_on = a_corner.xy * u_part.z + u_part.xy;
  v_light = a_corner.w;
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_at;
in vec2 v_on;
in float v_light;
uniform vec3 u_within;
uniform sampler2D u_photo;
uniform vec3 u_color;
uniform vec2 u_strength;
out vec4 fragColor;
void main() {
  vec2 at = (v_at - u_within.xy) / u_within.z;
  if (at != clamp(at, -0.0001, 1.0001)) discard;
  vec4 photo = texture(u_photo, v_on);
  float share = v_light < 0.0 ? photo.a * u_strength.x : 0.0;
  vec3 seen = photo.rgb / max(photo.a, 0.001) * u_strength.y;
  fragColor = vec4(mix(u_color * abs(v_light), seen, share), 1.0);
}`;
/** Bytes of a corner: `ROOF_FLOATS` of the worker. */
const CORNER_BYTES = 16;
const UNIFORMS = [
  'u_matrix',
  'u_up',
  'u_part',
  'u_within',
  'u_photo',
  'u_color',
  'u_strength',
] as const;

/** What is drawn on a roof. */
interface Photo {
  /** The pictures that lie side by side on the tile, with their places in it, counted in pictures. */
  readonly pieces: readonly (readonly [column: number, row: number, picture: ImageBitmap])[];
  readonly along: number;
  readonly piecePx: number;
  /** The part of the picture that the tile is: a place `p` of it is at `p * part[2] + part[0, 1]`. */
  readonly part: readonly [x: number, y: number, times: number];
}

/** A tile of buildings; without a mesh when none stands there. */
interface RoofTile {
  readonly at: At;
  readonly abort: AbortController;
  /** Null until it is read. */
  made: { readonly mesh: RoofMesh | null; readonly photo: Photo | null } | null;
  /** Null until it is on the graphics card. */
  held: {
    readonly vao: WebGLVertexArrayObject;
    readonly buffer: WebGLBuffer;
    readonly count: number;
    readonly photo: WebGLTexture | null;
    readonly part: Photo['part'];
  } | null;
  /** The drawing in which it was last wanted. */
  last: number;
}

/** What the layer reads and how it looks; asked at every drawing. */
export interface RoofDeps {
  readonly protocol: Pick<PackProtocol, 'load' | 'roofs'>;
  /** Whether raised ground shows measured buildings. */
  readonly isWanted: () => boolean;
  /** The photo of the packs on the map; undefined for none. */
  readonly photo: () => Archive | undefined;
  /** How many times its height the ground is raised; null while it is flat. */
  readonly exaggeration: () => number | null;
  readonly look: () => {
    /** `#rrggbb` of walls, and of roofs without a photo. */
    readonly color: string;
    /** 0 to 1; 0 while the photo is not shown. */
    readonly opacity: number;
    /** 0 to 1. */
    readonly light: number;
  };
  /** The layer under which the buildings lie. */
  readonly before: () => string | undefined;
  readonly isStyleLoaded: () => boolean;
}

/** The buildings of one map. */
export interface RoofLayer {
  /** After every new style, and after the ground was raised or laid flat. */
  restore(): void;
  /** Other packs are on the map. */
  forget(): void;
  /** The context is lost, and every object in it. */
  lost(): void;
  /** Whether all that the last drawing wanted was in it. */
  isComplete(): boolean;
  destroy(): void;
}

const NO_PART: Photo['part'] = [0, 0, 1];
const keyOf = (at: At): string => at.join('/');

/** The photo of the tile `at`, at most {@link PICTURE_PX} dots wide. */
async function photoOf(
  { protocol, photo }: RoofDeps,
  [z, x, y]: At,
  abort: AbortController,
): Promise<Photo | null> {
  const archive = photo();
  if (archive === undefined || z < archive.minZoom) return null;
  const pieceTilePx = archive.tileSizePx ?? 256;
  const zoom = Math.min(archive.maxZoom, z + Math.max(0, Math.log2(PICTURE_PX / pieceTilePx)));
  const [along, times] = [2 ** Math.max(0, zoom - z), 2 ** Math.max(0, z - zoom)];
  const [left, top] = [Math.floor(x / times) * along, Math.floor(y / times) * along];
  const read = Array.from({ length: along * along }, async (_, i): Promise<Photo['pieces']> => {
    const [column, row] = [i % along, Math.floor(i / along)];
    const url = tileAt(tileUrlOf('imagery'), zoom, left + column, top + row);
    const { data } = await protocol.load({ url, type: 'image' }, abort);
    if (data === null) return [];
    const picture = data instanceof ImageBitmap ? data : await createImageBitmap(new Blob([data]));
    return [[column, row, picture]];
  });
  const ended = await Promise.allSettled(read);
  const pieces = ended.flatMap((piece) => (piece.status === 'fulfilled' ? piece.value : []));
  const part = [(x % times) / times, (y % times) / times, 1 / times] as const;
  return pieces.length === 0 ? null : { pieces, along, piecePx: pieceTilePx, part };
}

/** Whether a tile, from the first to the second of `heights` in units of the map, may be in the picture. */
function isBoxInView(
  m: ArrayLike<number>,
  [z, x, y]: At,
  heights: readonly [low: number, high: number],
): boolean {
  const corners = [x, x + 1].flatMap((column) =>
    [y, y + 1].flatMap((row) =>
      heights.map((height) => {
        const at = [column / 2 ** z, row / 2 ** z, height, 1];
        return [0, 1, 3].map((line) =>
          at.reduce((sum, part, i) => sum + part * (m[i * 4 + line] ?? 0), 0),
        );
      }),
    ),
  );
  // Outside when one side of the picture has all corners behind it.
  return ![0, 1].some((axis) =>
    [1, -1].some((side) =>
      corners.every((corner) => (corner[axis] ?? 0) * side > Math.max(0, corner[2] ?? 0)),
    ),
  );
}

/** Makes the layer. */
export function createRoofLayer(map: MapLibreMap, deps: RoofDeps): RoofLayer {
  const { protocol, isWanted, exaggeration, look, before, isStyleLoaded } = deps;
  const tiles = new Map<string, RoofTile>();
  let held: {
    readonly program: WebGLProgram;
    readonly at: Readonly<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;
    readonly none: WebGLTexture;
  } | null = null;
  /** Objects of tiles that were given up while nothing was drawn. */
  let left: NonNullable<RoofTile['held']>[] = [];
  let drawing = 0;
  /** Tiles that are being made, also those that nobody waits for any more: the worker does not stop at once. */
  let underWay = 0;
  let isWhole = true;
  const matrix = new Float32Array(16);

  /** Faults of tiles that may be read at another try. */
  const faults = new Map<string, number>();

  const giveUp = (key: string): void => {
    const tile = tiles.get(key);
    if (tile === undefined) return;
    tile.abort.abort();
    for (const [, , picture] of tile.made?.photo?.pieces ?? []) picture.close();
    if (tile.held !== null) left.push(tile.held);
    tiles.delete(key);
  };
  const forget = (): void => {
    for (const key of [...tiles.keys()]) giveUp(key);
    faults.clear();
  };

  const make = async (tile: RoofTile): Promise<void> => {
    const { at, abort } = tile;
    let made: RoofTile['made'] = { mesh: null, photo: null };
    underWay += 1;
    try {
      const mesh = await protocol.roofs(at, abort.signal);
      // A part of the photo that cannot be read leaves its roofs grey; reading it told of its pack.
      const photo = mesh === null ? null : await photoOf(deps, at, abort);
      made = { mesh, photo };
      faults.delete(keyOf(at));
    } catch (error) {
      const key = keyOf(at);
      if (tiles.get(key) !== tile) return;
      const count = (faults.get(key) ?? 0) + 1;
      faults.set(key, count);
      // A damaged tile stays away, and its pack was told of. Anything else gets another try.
      if (!(error instanceof DataError) && count < TRIES) {
        giveUp(key);
        map.triggerRepaint();
        return;
      }
    } finally {
      underWay -= 1;
      // There is room for another now.
      if (tiles.get(keyOf(at)) !== tile) map.triggerRepaint();
    }
    if (tiles.get(keyOf(at)) !== tile) {
      for (const [, , picture] of made.photo?.pieces ?? []) picture.close();
      return;
    }
    tile.made = made;
    map.triggerRepaint();
  };

  /** Puts a tile on the graphics card. */
  const send = (gl: WebGL2RenderingContext, mesh: RoofMesh, photo: Photo | null) => {
    const [vao, buffer] = [gl.createVertexArray(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, CORNER_BYTES, 0);
    gl.bindVertexArray(null);
    let texture: WebGLTexture | null = null;
    if (photo !== null) {
      const side = photo.along * photo.piecePx;
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(side) + 1, gl.RGBA8, side, side);
      for (const [column, row, picture] of photo.pieces) {
        const [x, y] = [column * photo.piecePx, row * photo.piecePx];
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, picture);
        picture.close();
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const count = mesh.byteLength / CORNER_BYTES;
    return { vao, buffer, count, photo: texture, part: photo?.part ?? NO_PART };
  };

  /**
   * The tiles in view, the nearest first; asks for those that are not there.
   * `perMetre` turns heights as they are drawn into units of the map.
   */
  const inView = (matrixOfMap: ArrayLike<number>, up: number, perMetre: number) => {
    const ats = roofTilesOn(groundOf(map), ([z, x, y], { low, high }) =>
      isBoxInView(matrixOfMap, [z, x, y], [low * perMetre, (high + TALLEST_M * up) * perMetre]),
    );
    const wanted = new Map(ats.map((at) => [keyOf(at), at]));
    for (const key of wanted.keys()) {
      const tile = tiles.get(key);
      if (tile !== undefined) tile.last = drawing;
    }
    // Those that nobody waits for any more make room for the ones in view.
    for (const [key, { made, last }] of tiles) if (made === null && last !== drawing) giveUp(key);
    for (const [key, at] of wanted) {
      if (underWay >= AT_ONCE) break;
      if (tiles.has(key)) continue;
      const tile = { at, abort: new AbortController(), made: null, held: null, last: drawing };
      tiles.set(key, tile);
      void make(tile);
    }
    isWhole = [...wanted.keys()].every((key) => (tiles.get(key)?.made ?? null) !== null);
    return wanted;
  };

  /** What is drawn now for the tiles `wanted`, or in the place of those that are not ready; frees what is spare. */
  const drawnFor = (wanted: ReadonlyMap<string, At>): (readonly [RoofTile, Part])[] => {
    const there = [...tiles.values()].filter(({ held: isThere }) => isThere !== null);
    const drawn: (readonly [RoofTile, Part])[] = [];
    for (const [key, at] of wanted) {
      const tile = tiles.get(key);
      const isReady = tile !== undefined && (tile.held !== null || tile.made?.mesh === null);
      if (isReady) drawn.push([tile, WHOLE]);
      else drawn.push(...standInsFor(at, there));
    }
    for (const [tile] of drawn) tile.last = drawing;
    const old = [...tiles].filter(([, { last }]) => last !== drawing);
    old.sort(([, a], [, b]) => b.last - a.last);
    for (const [key] of old.slice(SPARE)) giveUp(key);
    return drawn;
  };

  const isDue = (): boolean => exaggeration() !== null && isWanted();
  const freeLeft = (gl: WebGL2RenderingContext): void => {
    for (const { vao, buffer, photo } of left) {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(photo);
    }
    left = [];
  };
  const render = (
    gl: WebGL2RenderingContext,
    { defaultProjectionData }: CustomRenderMethodInput,
  ): void => {
    freeLeft(gl);
    const up = exaggeration();
    if (up === null || !isWanted()) return;
    drawing += 1;
    const m = defaultProjectionData.mainMatrix;
    const { y: middle } = worldFromGeodetic(map.getCenter().lat, 0);
    // As the ground of the map, whose heights all have the scale of the middle of the view.
    const perMetre = 1 / metresAt(middle);
    const wanted = inView(m, up, perMetre);
    if (held === null) {
      const program = programOf(gl, VERTEX, FRAGMENT);
      const at = Object.fromEntries(
        UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
      ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
      const none = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, none);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
      held = { program, at, none };
    }
    gl.activeTexture(gl.TEXTURE0);
    // One in each drawing, so that none takes long.
    const isRead = (tile: RoofTile): boolean => (tile.made?.mesh ?? null) !== null;
    const inPlace = [...wanted.keys()].flatMap((key) => tiles.get(key) ?? []);
    const next = inPlace.find(isRead);
    if (next?.made?.mesh) {
      next.held = send(gl, next.made.mesh, next.made.photo);
      // The bytes are on the card now.
      next.made = { mesh: null, photo: null };
    }
    if (inPlace.some(isRead)) {
      isWhole = false;
      map.triggerRepaint();
    }
    const drawn = drawnFor(wanted);
    const { at, none } = held;
    const { color, opacity, light } = look();
    gl.useProgram(held.program);
    gl.uniform1f(at.u_up, up * perMetre);
    gl.uniform3f(at.u_color, ...inkOf(color));
    gl.uniform2f(at.u_strength, opacity, light);
    gl.uniform1i(at.u_photo, 0);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    for (const [tile, within] of drawn) {
      const {
        at: [z, x, y],
        held: on,
      } = tile;
      if (on === null) continue;
      const side = 1 / 2 ** z;
      for (let row = 0; row < 4; row += 1) {
        const [ofX, ofY] = [m[row] ?? 0, m[4 + row] ?? 0];
        matrix[row] = ofX * side;
        matrix[4 + row] = ofY * side;
        matrix[8 + row] = m[8 + row] ?? 0;
        matrix[12 + row] = ofX * x * side + ofY * y * side + (m[12 + row] ?? 0);
      }
      gl.uniformMatrix4fv(at.u_matrix, false, matrix);
      gl.uniform3f(at.u_part, ...on.part);
      gl.uniform3f(at.u_within, ...within);
      gl.bindTexture(gl.TEXTURE_2D, on.photo ?? none);
      gl.bindVertexArray(on.vao);
      gl.drawArrays(gl.TRIANGLES, 0, on.count);
    }
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
  };
  const layer: CustomLayerInterface = {
    id: LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    render,
    // Also at every new style, after which it comes back and goes on with what it has.
    onRemove(_, gl) {
      if (isDue()) return;
      forget();
      if (gl instanceof WebGL2RenderingContext) freeLeft(gl);
    },
  };
  return {
    forget,
    isComplete: () => isWhole || map.getLayer(LAYER_ID) === undefined,
    restore() {
      if (!isStyleLoaded()) return;
      const isThere = map.getLayer(LAYER_ID) !== undefined;
      if (isDue() && !isThere) map.addLayer(layer, before());
      if (!isDue() && isThere) map.removeLayer(LAYER_ID);
    },
    lost() {
      held = null;
      forget();
      // What they held went with the context.
      left = [];
    },
    destroy: forget,
  };
}
