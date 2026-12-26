/**
 * The analysis rasters as one custom layer of MapLibre (M2 plan 7.5; PERF-REN-10, PERF-REN-12).
 *
 * @remarks
 * Owns: the WebGL2 program, the textures and a mesh for each raster, when they are made and freed, and the
 * layer's place in the style.
 * Does not own: the shaders (`shaders.ts`), the rasters or their looks (the features).
 * Runs in: Electron renderer.
 *
 * INVARIANT: as in `../points/instanced-layer.ts`: WebGL is called in `render` only, and the objects live
 * as long as the context, not as the layer, since `setStyle` drops a custom layer without `onRemove`.
 *
 * INVARIANT: the data of a raster is kept until it is replaced or removed, so that a new context can be
 * filled again.
 *
 * A raster is sent to the graphics card once, over several frames when it is large; a change of its
 * look changes uniforms only. A view of shared memory is refused by WebGL, so the rows are copied through
 * one buffer.
 */
import { InvariantError } from '@miltiadis/domain';
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { createMercatorGrid, type WorldPoint } from '../points/mercator-grid.ts';
import { inColors, type MapPalette } from '../style/look.ts';
import type {
  AnalysisLayer,
  AnalysisRaster,
  AnalysisStyle,
  ClassPattern,
  RasterKind,
  RasterShown,
  ShareOf,
} from './analysis-raster.ts';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shaders.ts';

const LAYER_ID = 'analysis';
/** Quads on each side of a mesh: the grid of a pack is bent on the map, and each quad is not. */
const QUADS = 32;
const NODES = QUADS + 1;
/** Bytes that are sent in one frame, and at a time. */
const FRAME_BYTES = 16 * 1_048_576;
const STAGING_BYTES = 1_048_576;
const CLASSES = 16;
const PATTERN: Readonly<Record<ClassPattern, number>> = {
  solid: 0,
  stripes: 1,
  dots: 2,
  'broken-stripes': 3,
};
const UNIFORMS = [
  'u_matrix',
  'u_raster',
  'u_ground',
  'u_has_ground',
  'u_is_view',
  'u_is_unordered',
  'u_target_mm',
  'u_margins_mm',
  'u_colors',
  'u_patterns',
  'u_pixel_ratio',
  'u_hole',
  'u_within',
  'u_is_smooth',
] as const;

const WHOLE_RASTER: RasterShown = { opacity: 1, reachMm: null };

/** What the program needs in one context. */
interface Shared {
  readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  readonly uniforms: ReadonlyMap<string, WebGLUniformLocation | null>;
  readonly indices: WebGLBuffer;
}

/** A raster on the graphics card. */
interface Loaded {
  readonly texture: WebGLTexture;
  /** Of the same cells over the bare ground; null for a raster without them. */
  readonly ground: WebGLTexture | null;
  readonly vao: WebGLVertexArrayObject;
  readonly vertices: WebGLBuffer;
  readonly origin: WorldPoint;
  /** Rows that have been sent. */
  sent: number;
}

interface Entry {
  readonly raster: AnalysisRaster;
  loaded: Loaded | null;
  /** What is drawn in its place until it has been sent. */
  before: Entry | null;
}

function programOf(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) throw new InvariantError('analysis-layer.no-shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // Freed with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Two triangles for each quad of a mesh. */
function meshIndices(): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array(QUADS * QUADS * 6);
  let at = 0;
  for (let row = 0; row < QUADS; row += 1) {
    for (let col = 0; col < QUADS; col += 1) {
      const corner = row * NODES + col;
      out.set([corner, corner + 1, corner + NODES], at);
      out.set([corner + 1, corner + NODES + 1, corner + NODES], at + 3);
      at += 6;
    }
  }
  return out;
}

function create(gl: WebGL2RenderingContext): Shared {
  const program = programOf(gl);
  const indices = gl.createBuffer();
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshIndices(), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  const uniforms = new Map(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
  return { gl, program, indices, uniforms };
}

/**
 * The corners of the quads: the place on the map, less the middle of the raster, and the cell.
 *
 * @throws InvariantError `point-grid.outside-frame` for a raster that lies nowhere on the earth.
 */
export function meshOf(raster: AnalysisRaster): {
  readonly origin: WorldPoint;
  readonly vertices: Float32Array<ArrayBuffer>;
} {
  const { frame, cellMm, originCol, originRow, margin = 0 } = raster;
  const [cols, rows] = [raster.cols - 2 * margin, raster.rows - 2 * margin];
  const [eastMm, northMm] = [(originCol + margin) * cellMm, (originRow + margin) * cellMm];
  const grid = createMercatorGrid(frame, {
    eastMm,
    northMm,
    widthMm: cols * cellMm,
    heightMm: rows * cellMm,
  });
  const vertices = new Float32Array(NODES * NODES * 4);
  const offset = new Float64Array(2);
  let at = 0;
  for (let j = 0; j < NODES; j += 1) {
    for (let i = 0; i < NODES; i += 1) {
      const [x, y] = [(cols * i) / QUADS, (rows * j) / QUADS];
      grid.offset(eastMm + x * cellMm, northMm + y * cellMm, offset);
      vertices.set([offset[0] ?? 0, offset[1] ?? 0, margin + x, margin + y], at);
      at += 4;
    }
  }
  return { origin: grid.origin, vertices };
}

const bytesOf = (kind: RasterKind): number => (kind === 'view' ? 4 : 1);

/** Room for the cells of a raster, which `send` fills. */
function textureFor(
  gl: WebGL2RenderingContext,
  { kind, cols, rows }: Pick<AnalysisRaster, 'kind' | 'cols' | 'rows'>,
): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, kind === 'view' ? gl.RGBA8UI : gl.R8UI, cols, rows);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }
  return texture;
}

function load({ gl, indices }: Shared, raster: AnalysisRaster): Loaded {
  const { origin, vertices: corners } = meshOf(raster);
  const vao = gl.createVertexArray();
  const vertices = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const texture = textureFor(gl, raster);
  const ground = raster.overGround === undefined ? null : textureFor(gl, raster);
  return { texture, ground, vao, vertices, origin, sent: 0 };
}

/** Sends rows until `budget` bytes are spent; returns what is left of it. */
function send(
  { gl }: Shared,
  { kind, cols, rows, data, overGround }: AnalysisRaster,
  loaded: Loaded,
  staging: Uint8Array<ArrayBuffer>,
  budget: number,
): number {
  const rowBytes = cols * bytesOf(kind);
  const atOnce = Math.max(1, Math.floor(staging.length / rowBytes));
  const format = kind === 'view' ? gl.RGBA_INTEGER : gl.RED_INTEGER;
  let left = budget;
  const parts = [
    [loaded.texture, data],
    ...(loaded.ground !== null && overGround !== undefined
      ? ([[loaded.ground, overGround]] as const)
      : []),
  ] as const;
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  while (left > 0 && loaded.sent < rows) {
    const count = Math.min(atOnce, rows - loaded.sent);
    const from = loaded.sent * rowBytes;
    for (const [texture, cells] of parts) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      staging.set(cells.subarray(from, from + count * rowBytes));
      gl.texSubImage2D(
        ...([gl.TEXTURE_2D, 0, 0, loaded.sent, cols, count] as const),
        ...([format, gl.UNSIGNED_BYTE, staging] as const),
      );
      left -= count * rowBytes;
    }
    loaded.sent += count;
  }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  return left;
}

/** The style layer that the rasters lie under; undefined for the top. */
export type BeforeLayer = () => string | undefined;

/** The rasters of one map; `restore`, `lost` and `destroy` are the adapter's. */
export function createAnalysisLayer(
  map: MapLibreMap,
  before: BeforeLayer,
  isStyleLoaded: () => boolean,
  palette: () => MapPalette,
  /** UNITS: bytes that are sent in one frame; a picture that nobody watches takes all at once. */
  frameBytes = FRAME_BYTES,
): AnalysisLayer & {
  restore(): void;
  lost(): void;
  /** Puts what is on this map on another, with cells of its own: these may be given back meanwhile. */
  copyTo(other: AnalysisLayer): void;
  /** Whether every raster is wholly on the graphics card. */
  isSent(): boolean;
} {
  const entries = new Map<string, Entry>();
  const styles = new Map<RasterKind, AnalysisStyle>();
  const strengths = new Map<RasterKind, number>();
  const matrix = new Float32Array(16);
  const staging = new Uint8Array(STAGING_BYTES);
  let shared: Shared | null = null;
  let isSmooth = false;
  let shareOf: ShareOf | null = null;
  /** Objects of rasters that are gone, freed in the next frame. */
  const gone: Loaded[] = [];

  const drop = (entry: Entry): void => {
    if (entry.before !== null) drop(entry.before);
    entry.before = null;
    if (entry.loaded !== null) gone.push(entry.loaded);
    entry.loaded = null;
    entry.raster.release?.();
  };

  const free = (gl: WebGL2RenderingContext): void => {
    for (const { texture, ground, vao, vertices } of gone.splice(0)) {
      gl.deleteTexture(texture);
      gl.deleteTexture(ground);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vertices);
    }
  };

  const setLook = (
    { gl, uniforms }: Shared,
    kind: RasterKind,
    style: AnalysisStyle | undefined,
    share: number,
    targetMm = style?.targetMm ?? 0,
  ): boolean => {
    if (style === undefined) return false;
    const of = (name: (typeof UNIFORMS)[number]) => uniforms.get(name) ?? null;
    const colors = new Float32Array(CLASSES * 4);
    const patterns = new Int32Array(CLASSES);
    const strength = strengths.get(style.strengthOf ?? kind) ?? 1;
    for (const [i, { color, pattern }] of inColors(style.looks, palette())
      .slice(0, CLASSES)
      .entries()) {
      const [red, green, blue, alpha] = color;
      colors.set([red, green, blue, Math.min(1, alpha * strength) * share], i * 4);
      patterns[i] = PATTERN[pattern];
    }
    const margins = new Int32Array(CLASSES);
    margins.set((style.marginsMm ?? []).slice(0, CLASSES));
    gl.uniform1i(of('u_is_view'), kind === 'view' ? 1 : 0);
    gl.uniform1i(of('u_is_unordered'), kind === 'view' || style.isUnordered === true ? 1 : 0);
    gl.uniform1i(of('u_target_mm'), targetMm);
    gl.uniform1iv(of('u_margins_mm'), margins);
    gl.uniform4fv(of('u_colors'), colors);
    gl.uniform1iv(of('u_patterns'), patterns);
    return true;
  };

  const draw = (
    held: Shared,
    raster: AnalysisRaster,
    loaded: Loaded,
    m: ArrayLike<number>,
    reachMm: number | null,
  ) => {
    const { gl, uniforms } = held;
    const of = (name: (typeof UNIFORMS)[number]) => uniforms.get(name) ?? null;
    // PERF: as for the points (PERF-REN-02): the middle of the raster goes into the matrix in float64.
    // Bench: map.r1000.path-b.frame.scripted-60hz.p95
    for (let i = 0; i < 12; i += 1) matrix[i] = m[i] ?? 0;
    for (let row = 0; row < 4; row += 1) {
      matrix[12 + row] =
        (m[row] ?? 0) * loaded.origin.x + (m[4 + row] ?? 0) * loaded.origin.y + (m[12 + row] ?? 0);
    }
    const { hole, eye, cellMm, originCol, originRow } = raster;
    gl.uniformMatrix4fv(of('u_matrix'), false, matrix);
    if (hole === undefined) gl.uniform3f(of('u_hole'), 0, 0, 0);
    else {
      gl.uniform3f(
        of('u_hole'),
        hole.xMm / cellMm - originCol,
        hole.yMm / cellMm - originRow,
        hole.radiusMm / cellMm,
      );
    }
    gl.uniform1i(of('u_has_ground'), loaded.ground === null ? 0 : 1);
    // A sampler needs a texture of its kind also where it is not read.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, loaded.ground ?? loaded.texture);
    gl.activeTexture(gl.TEXTURE0);
    if (eye === undefined || reachMm === null) gl.uniform3f(of('u_within'), 0, 0, -1);
    else {
      gl.uniform3f(
        of('u_within'),
        eye.xMm / cellMm - originCol,
        eye.yMm / cellMm - originRow,
        reachMm / cellMm,
      );
    }
    gl.bindTexture(gl.TEXTURE_2D, loaded.texture);
    gl.bindVertexArray(loaded.vao);
    gl.drawElements(gl.TRIANGLES, QUADS * QUADS * 6, gl.UNSIGNED_SHORT, 0);
  };

  /** Sends what is new to the graphics card. */
  const prepare = (gl: WebGL2RenderingContext): void => {
    free(gl);
    if (entries.size === 0) return;
    shared ??= create(gl);
    const held = shared;
    gl.activeTexture(gl.TEXTURE0);
    let budget = frameBytes;
    let isWaiting = false;
    for (const entry of entries.values()) {
      entry.loaded ??= load(held, entry.raster);
      if (entry.loaded.sent < entry.raster.rows && budget > 0) {
        budget = send(held, entry.raster, entry.loaded, staging, budget);
        if (entry.loaded.sent >= entry.raster.rows) touched();
      }
      if (entry.loaded.sent < entry.raster.rows) isWaiting = true;
      else if (entry.before !== null) {
        drop(entry.before);
        entry.before = null;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (isWaiting) map.triggerRepaint();
  };

  const paint = (gl: WebGL2RenderingContext, m: ArrayLike<number>, pixelRatio: number): void => {
    if (shared === null) return;
    const held = shared;
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(held.program);
    gl.uniform1i(held.uniforms.get('u_raster') ?? null, 0);
    gl.uniform1i(held.uniforms.get('u_ground') ?? null, 1);
    gl.uniform1f(held.uniforms.get('u_pixel_ratio') ?? null, pixelRatio);
    gl.uniform1i(held.uniforms.get('u_is_smooth') ?? null, isSmooth ? 1 : 0);
    let style: AnalysisStyle | undefined;
    let itsShare = 1;
    let itsTargetMm: number | undefined;
    let isStyled = false;
    const sorted = [...entries.values()].sort((a, b) => a.raster.order - b.raster.order);
    for (const entry of sorted) {
      const isSent = entry.loaded !== null && entry.loaded.sent >= entry.raster.rows;
      const shown = isSent ? entry : entry.before;
      if (shown?.loaded == null) continue;
      const { id, kind, style: own } = shown.raster;
      const { opacity: share, reachMm, targetMm } = shareOf?.(id) ?? WHOLE_RASTER;
      if (share <= 0) continue;
      const its = own ?? styles.get(kind);
      if (its !== style || share !== itsShare || targetMm !== itsTargetMm || !isStyled) {
        style = its;
        itsShare = share;
        itsTargetMm = targetMm;
        isStyled = setLook(held, kind, its, share, targetMm);
      }
      if (isStyled) draw(held, shown.raster, shown.loaded, m, reachMm);
    }
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };

  /** On a lost context, or when the last raster went; a frame is needed to free the objects. */
  const forget = (): void => {
    shared = null;
    gone.length = 0;
    for (const entry of entries.values()) {
      if (entry.before !== null) {
        entry.before.loaded = null;
        drop(entry.before);
        entry.before = null;
      }
      entry.loaded = null;
    }
  };

  const layer: CustomLayerInterface = {
    id: LAYER_ID,
    type: 'custom',
    renderingMode: '2d',
    terrainTileRevision: 0,
    prerender: prepare,
    render(gl, { defaultProjectionData }: CustomRenderMethodInput) {
      paint(gl, defaultProjectionData.mainMatrix, map.getPixelRatio());
    },
    // In 3D the rasters are drawn into the tiles that are laid over the ground.
    renderToTerrainTile(gl, { tileID: { canonical, wrap = 0 }, width }) {
      const scale = 2 * 2 ** canonical.z;
      const m = new Float64Array(16);
      m[0] = scale;
      m[5] = -scale;
      m[10] = 1;
      m[12] = -2 * (canonical.x + wrap * 2 ** canonical.z) - 1;
      m[13] = 2 * canonical.y + 1;
      m[15] = 1;
      paint(gl, m, width / 512);
    },
  };
  /** What is drawn is other than before: the tiles of the ground are drawn again. */
  function touched(): void {
    layer.terrainTileRevision = (layer.terrainTileRevision ?? 0) + 1;
    map.triggerRepaint();
  }

  const restore = (): void => {
    if (!isStyleLoaded() || map.getLayer(LAYER_ID) !== undefined) return;
    if (entries.size > 0) map.addLayer(layer, before());
  };

  return {
    restore,
    lost: forget,
    copyTo(other) {
      other.setSmooth(isSmooth);
      for (const [kind, style] of styles) other.setStyle(kind, style);
      for (const [kind, share] of strengths) other.setStrength(kind, share);
      other.setShares(shareOf);
      for (const { raster } of entries.values()) {
        const copy = {
          ...raster,
          data: raster.data.slice(),
          ...(raster.overGround && { overGround: raster.overGround.slice() }),
        };
        delete copy.release;
        other.upsert(copy);
      }
    },
    isSent: () =>
      [...entries.values()].every(
        ({ loaded, raster }) => loaded !== null && loaded.sent >= raster.rows,
      ),
    upsert(raster) {
      const last = entries.get(raster.id) ?? null;
      // Only what is on the screen stands in for the new one.
      let stand = last;
      if (last !== null && (last.loaded === null || last.loaded.sent < last.raster.rows)) {
        stand = last.before;
        last.before = null;
        drop(last);
      }
      entries.set(raster.id, { raster, loaded: null, before: stand });
      restore();
      touched();
    },
    remove(id) {
      const entry = entries.get(id);
      if (entry === undefined) return;
      entries.delete(id);
      drop(entry);
      touched();
    },
    setSmooth(to) {
      isSmooth = to;
      if (entries.size > 0) touched();
    },
    setStrength(kind, share) {
      strengths.set(kind, share);
      if (entries.size > 0) touched();
    },
    setShares(next) {
      if (next === null && shareOf === null) return;
      shareOf = next;
      if (entries.size > 0) touched();
    },
    setStyle(kind, style) {
      styles.set(kind, style);
      if (entries.size > 0) touched();
    },
  };
}
