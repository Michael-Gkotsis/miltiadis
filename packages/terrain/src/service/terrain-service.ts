/**
 * The terrain service: one object that the application, the simulation and the tools ask for every answer
 * about terrain (M2 plan 2.5, 7.1).
 *
 * @remarks
 * Owns: `createTerrainService`: which level answers, which tiles are pinned, the parameters of the jobs,
 * the order of preview and bands, and reading the results.
 * Does not own: running chunks (`../jobs/terrain-jobs.ts`); the threads (`TerrainPool`, a port); drawing.
 * Runs in: the main thread of the renderer, Node. No DOM, no Node imports.
 *
 * THREAD: one thread owns the service. It never blocks: it posts jobs and sleeps on their state word.
 *
 * ASSUMPTION(TER-LEVEL-V1): an answer comes from the finest level that has measured heights at the observer,
 * at one end of a line or at one of the points: that of a patch there, else that of the pack. A line that would
 * need more tiles than a quarter of the pool, or a profile of more stations than a chart holds, is answered
 * from a coarser one, and the answer says which.
 *
 * Pattern: Facade.
 */
import {
  cellsAtLevel,
  ceil,
  err,
  floor,
  GRID_TILE_CELLS,
  InvariantError,
  max,
  min,
  ok,
  type GridBearing,
  type Result,
} from '@miltiadis/domain';
import {
  bam16,
  bulgeMm,
  cosQ15,
  divFloor,
  dropUm,
  isqrt53,
  sinQ15,
} from '@miltiadis/domain/det-math';
import {
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  COUNTERS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SIZES,
  VIEWSHED_PARAMS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { cellBytesOf, DERIVED_KIND, PageMap, sharedTables } from '../cache/page-table.ts';
import type { TileAddress } from '../cache/page-table.ts';
import type { OpenGrid, PatchArea } from '../cache/tile-cache.ts';
import { poolUse } from '../cache/tile-pool.ts';
import { LAYER_KINDS, PLANE } from '../gridstore/format.ts';
import { JobBoard, NO_STREAM, type JobSpec } from '../jobs/job-board.ts';
import { Scheduler, type JobHandle } from '../jobs/scheduler.ts';
import {
  errorOfStatus,
  EXPOSURE_COUNTS_BYTES,
  JOB_AT,
  LIST_ENTRY_BYTES,
  TERRAIN_JOB,
  TILES_PER_CHUNK,
} from '../jobs/terrain-jobs.ts';
import { PREVIEW_LEVELS, previewBands, viewBands, type ViewBand } from '../jobs/view-bands.ts';
import { CLEARANCE_CLASS, classOfSight } from '../kernels/ts/classify.ts';
import { isRay, LOS_FLAG, MAX_STEPS, stepsOf, type LosPair } from '../kernels/ts/los.ts';
import { NO_PAGE } from '../kernels/ts/pinned-tiles.ts';
import { SAMPLE_FLAG } from '../kernels/ts/sample.ts';
import { MAX_POINTS, MAX_STATIONS } from '../kernels/ts/surface-calls.ts';
import { NO_HEIGHT } from '../kernels/ts/tile-cursor.ts';
import { MAX_LOS_PAIRS } from '../kernels/ts/los-calls.ts';
import { MAX_VIEWS } from '../kernels/ts/exposure.ts';
import { VIEW_CALL } from '../kernels/ts/viewshed-calls.ts';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { layerKey } from '../layer-cache/key.ts';
import { HEAP_OWNER, LayerCache } from '../layer-cache/memory-tier.ts';
import { createMemoryLedger, type LedgerEntry } from '../memory/ledger.ts';
import { contextOffset, i32At, u32At, u8At, writeRecord } from '../memory/views.ts';
import { createWorkHeap, type HeapLease } from '../memory/work-heap.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';
import type { TerrainPool } from '../ports/terrain-pool.ts';
import {
  areSteps,
  CLASS_TABLE_WORDS,
  classesOf,
  classTable,
  exposureArea,
  hiddenClassesOf,
  windowOf,
} from './exposure-area.ts';
import { JOINT_COUNTS_BYTES, sightClassOf } from './over-ground.ts';
import { marginsOf, openGrid, type PackDescriptor } from './pack.ts';
import type {
  BlockMode,
  ClassCounts,
  ExposureLayer,
  ExposureRequest,
  GridPoint,
  HeightSamples,
  LosRequest,
  LosResult,
  ProfileRequest,
  ProfileResult,
  RequestOptions,
  SampleOptions,
  SightAnswer,
  SightClass,
  SightsRequest,
  SightsResult,
  SlopeTileRef,
  ViewshedLayer,
  ViewshedRequest,
  ViewshedRun,
} from './requests.ts';
import { packTile, tilesDigest, tilesOf, tilesOfBox, tilesOfLine } from './tile-list.ts';
import type { LayerPlane } from './tile-list.ts';

/** Answers about the terrain of one open pack. */
export interface TerrainService {
  readonly memory: WasmMemory;
  /** Opens a pack in place of the one before; whatever runs is cancelled first. */
  openPack(pack: PackDescriptor): Promise<Result<void, TerrainError>>;
  /** The numbering of the open pack's tiles, or undefined before the first. */
  readonly map: PageMap | undefined;
  lineOfSight(
    request: LosRequest,
    options?: RequestOptions,
  ): Promise<Result<LosResult, TerrainError>>;
  /** Which of many places are seen from one, by a sight line to each. */
  sightsFrom(
    request: SightsRequest,
    options?: RequestOptions,
  ): Promise<Result<SightsResult, TerrainError>>;
  profile(
    request: ProfileRequest,
    options?: SampleOptions,
  ): Promise<Result<ProfileResult, TerrainError>>;
  /** Heights at up to 990 places, which is one job. */
  heightsAt(
    points: readonly GridPoint[],
    options?: SampleOptions,
  ): Promise<Result<HeightSamples, TerrainError>>;
  /**
   * Hands each part to `onLayer` as it is finished: the preview first, then the bands from near to far;
   * never before the call has returned, also when everything is kept from before.
   */
  viewshed(
    request: ViewshedRequest,
    onLayer: (layer: ViewshedLayer) => void,
    options?: RequestOptions,
  ): ViewshedRun;
  /**
   * From how many places each cell round them is seen (`TER-EXPOSURE-V1`). The viewsheds of the places are
   * kept, so with one more place only that one is worked out. End the hold on the answer with its `release`.
   */
  exposure(
    request: ExposureRequest,
    options?: RequestOptions,
  ): Promise<Result<ExposureLayer, TerrainError>>;
  /** Copies of the slope tiles, 512 by 512 bytes each: the band of a cell, or 255 where it is not known. */
  slopeTiles(
    tiles: readonly SlopeTileRef[],
    options?: RequestOptions,
  ): Promise<Result<Uint8Array[], TerrainError>>;
  /**
   * Copies of the land cover tiles, as those of the slopes: the code of a cell, whose meaning the manifest
   * gives, or 255. Only on the layer's native level; `terrain.no-grid` for a pack without one.
   */
  coverTiles(
    tiles: readonly SlopeTileRef[],
    options?: RequestOptions,
  ): Promise<Result<Uint8Array[], TerrainError>>;
  /** Cancels what runs in a stream. */
  cancelStream(stream: number): void;
  /** How many workers take work from now on. */
  setConcurrency(workers: number): void;
  /** Who holds how much memory. */
  ledger(): readonly LedgerEntry[];
  /** What the kernels of all workers have counted since they were attached, their self-tests included. */
  counters(): Readonly<Record<keyof typeof COUNTERS, number>>;
  /** Jobs that wait for a free slot. */
  waiting(): number;
  /** Cancels everything and ends the workers. */
  dispose(): Promise<void>;
}

/** What the service is made of. */
export interface TerrainDeps {
  readonly memory: WasmMemory;
  readonly pool: TerrainPool;
  /** Reads the heads of the files for this thread; the workers have byte sources of their own. */
  readonly bytes: ByteSource;
}

interface Pack {
  readonly grid: OpenGrid;
  readonly map: PageMap;
  readonly margins: readonly number[];
  readonly hasEstimates: boolean;
}

const [ELEVATION, SURFACE, CANOPY, LANDCOVER] = [0, 1, 2, 3];
const TILE_BYTES = GRID_TILE_CELLS * GRID_TILE_CELLS;
const MAX_RADIUS_MM = 30_000_000;
const MAX_EYE_MM = 1_000_000;
/** Rows of a window that one chunk copies. */
const WINDOW_ROWS = 64;
const MAX_LAST_CHUNKS = 128;
const COUNTER_SLOTS = (WORKER_CONTEXT.reserved - WORKER_CONTEXT.counters) / 4;
/** The share of the pool that the tiles of the previews may take when a pack is opened. */
const COARSE_SHARE = 8;
const TEXELS_PER_CHUNK = 1 << 18;
/** Sight lines that one chunk works out. */
const SIGHTS_PER_CHUNK = 128;
/** Points that fit behind the other parameters of a job. */
const POINTS_PER_JOB = 990;
const CANCELLED: Result<never, TerrainError> = err({ code: 'terrain.cancelled' });

const CLASS_NAMES: Readonly<Record<number, SightClass>> = {
  [CLEARANCE_CLASS.seen]: 'visible',
  [CLEARANCE_CLASS.marginalSeen]: 'marginal-visible',
  [CLEARANCE_CLASS.marginalHidden]: 'marginal-hidden',
  [CLEARANCE_CLASS.hidden]: 'hidden',
};

/** The distance between two places, rounded down. */
const distanceMm = (dx: number, dy: number): number => isqrt53(dx * dx + dy * dy);

/** The service on `memory`, whose workers `pool` runs. */
export function createTerrainService({ memory, pool, bytes }: TerrainDeps): TerrainService {
  const scheduler = new Scheduler(new JobBoard(memory));
  const heap = createWorkHeap(memory);
  const layers = new LayerCache(heap);
  const tables = sharedTables(memory);
  const poolBytes = tables.poolBlocks * SIZES.poolBlockBytes;
  const ledger = createMemoryLedger();
  ledger.register('terrain.tiles', () => ({
    usedBytes: poolUse(tables).usedBytes,
    limitBytes: poolBytes,
  }));
  ledger.register('terrain.heap', () => {
    const { usedBytes, totalBytes } = heap.usage();
    return { usedBytes, limitBytes: totalBytes };
  });
  ledger.register('terrain.layers', () => ({
    usedBytes: layers.usage().bytes,
    limitBytes: heap.usage().totalBytes,
  }));
  /** The newest viewshed of each stream: an older one posts nothing more. */
  const newest = new Map<number, object>();
  /** What was counted in a layer, by the target and the margins that it was counted for. */
  const counted = new WeakMap<HeapLease, Map<string, ClassCounts>>();
  let open: Pack | undefined;
  scheduler.setConcurrency(pool.workers);

  const hasLayer = ({ grid }: Pack, kind: number): boolean =>
    grid.files.some(({ header }) => header.layer === LAYER_KINDS[kind]?.key);
  const isInside = ({ map: { frame } }: Pack, { xMm, yMm }: GridPoint): boolean =>
    xMm >= 0 && yMm >= 0 && xMm <= frame.cols * frame.cellMm && yMm <= frame.rows * frame.cellMm;
  /** A level: its cells, and the cell of a place. */
  const levelOf = ({ map: { frame } }: Pack, level: number) => {
    const cols = cellsAtLevel(frame.cols, level);
    const rows = cellsAtLevel(frame.rows, level);
    const cellMm = frame.cellMm * (1 << level);
    const cellAt = ({ xMm, yMm }: GridPoint): [col: number, row: number] => [
      min(cols - 1, floor(xMm / cellMm)),
      min(rows - 1, floor(yMm / cellMm)),
    ];
    return { cols, rows, cellMm, cellAt };
  };
  /** The finest level with measured heights at one of the places. */
  const finestAt = ({ map, grid: { patches } }: Pack, places: readonly GridPoint[]): number => {
    const { cellMm } = map.frame;
    const holds = ({ col0, row0, cols, rows }: PatchArea, { xMm, yMm }: GridPoint): boolean =>
      xMm >= col0 * cellMm &&
      yMm >= row0 * cellMm &&
      xMm < (col0 + cols) * cellMm &&
      yMm < (row0 + rows) * cellMm;
    return patches
      .filter((patch) => places.some((place) => holds(patch, place)))
      .reduce((finest, { level }) => min(finest, level), map.nativeLevel(ELEVATION));
  };
  /**
   * The planes that a mode reads, and the pages of the record for them.
   *
   * Above its native level a pack has the highest objects of each cell and no trees by themselves
   * (M2 plan 3.1). There every object blocks in each mode with objects: a coarse cell may
   * hide what a fine one shows, never the other way round.
   */
  const planesOf = (pack: Pack, mode: BlockMode, level: number, plane: number) => {
    const above = level > pack.map.nativeLevel(SURFACE) ? PLANE.max : PLANE.value;
    const page = (kind: number, of: number): number => pack.map.tile(kind, of, level, 0, 0).page;
    const hasSurface = mode !== 'bare' && hasLayer(pack, SURFACE);
    const hasCanopy =
      hasSurface &&
      mode === 'structures' &&
      hasLayer(pack, CANOPY) &&
      level <= pack.map.nativeLevel(CANOPY);
    const planes: LayerPlane[] = [[ELEVATION, plane]];
    if (plane !== PLANE.value) planes.push([ELEVATION, PLANE.value]);
    if (hasSurface) planes.push([SURFACE, above]);
    if (hasCanopy) planes.push([CANOPY, PLANE.value]);
    return {
      planes,
      pages: {
        groundPage: page(ELEVATION, plane),
        surfacePage: hasSurface ? page(SURFACE, above) : NO_PAGE,
        canopyPage: hasCanopy ? page(CANOPY, PLANE.value) : NO_PAGE,
      },
      meanPage: page(ELEVATION, PLANE.value),
    };
  };
  /** Whether a request in this mode is also worked out over the bare ground (`TER-OBJECT-V1`). */
  const isTwice = ({ hasEstimates }: Pack, mode: BlockMode): boolean =>
    hasEstimates && mode !== 'bare';
  const BARE = { surfacePage: NO_PAGE, canopyPage: NO_PAGE } as const;
  const tileBytes = (tiles: readonly TileAddress[]): number =>
    tiles.reduce((sum, { kind }) => sum + TILE_BYTES * cellBytesOf(kind), 0);

  /** Writes a list of tiles with no pin yet. */
  const writeList = (offset: number, tiles: readonly TileAddress[]): void => {
    const words = u32At(memory, offset, (tiles.length * LIST_ENTRY_BYTES) / 4);
    tiles.forEach((tile, i) => {
      words[2 * i] = packTile(tile);
      words[2 * i + 1] = 0;
    });
  };
  const listBytes = (tiles: readonly TileAddress[]): number =>
    // The kernels want words; 64 keeps what follows on a cache line of its own.
    ceil((tiles.length * LIST_ENTRY_BYTES) / 64) * 64;
  const setWords = (offset: number, fields: Partial<Record<keyof typeof JOB_AT, number>>): void => {
    for (const [name, value] of Object.entries(fields)) {
      u32At(memory, offset + JOB_AT[name as keyof typeof JOB_AT], 1)[0] = value;
    }
  };
  const pinChunks = (tiles: readonly TileAddress[]): number => ceil(tiles.length / TILES_PER_CHUNK);

  const submit = (
    options: RequestOptions,
    spec: Pick<JobSpec, 'kind' | 'chunks' | 'writeParams' | 'flags'>,
  ): JobHandle =>
    scheduler.submit({
      class: options.class ?? 'interactive',
      stream: options.stream ?? NO_STREAM,
      ...spec,
    });
  const ended = async (job: JobHandle): Promise<Result<void, TerrainError>> => {
    const { state, status } = await job.outcome;
    if (state === 'done') return ok(undefined);
    return state === 'cancelled' ? CANCELLED : err(errorOfStatus(status));
  };

  /** Runs `use` with bytes of the heap that are given back at its end. */
  const withLease = async <T>(
    size: number,
    use: (lease: HeapLease) => Promise<Result<T, TerrainError>>,
  ): Promise<Result<T, TerrainError>> => {
    const lease = layers.allocate(size, HEAP_OWNER.work);
    if (lease === undefined) return err({ code: 'terrain.heap-full' });
    try {
      return await use(lease);
    } finally {
      layers.free(lease);
    }
  };

  /** The finest level on which the lines from `a` to all of `ends` take no more than their share of the pool. */
  const fanLevel = (
    pack: Pack,
    a: GridPoint,
    ends: readonly GridPoint[],
    mode: BlockMode,
    fits: (steps: number) => boolean,
  ) => {
    const last = pack.map.frame.levelCount - 1;
    for (let level = finestAt(pack, [a, ...ends]); ; level += 1) {
      const grid = levelOf(pack, level);
      const from = grid.cellAt(a);
      const to = ends.map(grid.cellAt);
      const layer = planesOf(pack, mode, level, PLANE.value);
      const places = to.flatMap((cell) => tilesOfLine(from, cell, [grid.cols, grid.rows]));
      const tiles = tilesOf(pack.map, level, layer.planes, places);
      const steps = to.reduce(
        (most, [col, row]) => max(most, col - from[0], from[0] - col, row - from[1], from[1] - row),
        0,
      );
      if (level >= last || (fits(steps) && 4 * tileBytes(tiles) <= poolBytes)) {
        return { level, ...grid, from, to, tiles, pages: layer.pages };
      }
    }
  };
  /** `fanLevel` for a single line. */
  const lineLevel = (
    pack: Pack,
    { a, b }: ProfileRequest,
    mode: BlockMode,
    fits: (steps: number) => boolean,
  ) => {
    const line = fanLevel(pack, a, [b], mode, fits);
    return { ...line, to: line.cellAt(b) };
  };

  const lineOfSight: TerrainService['lineOfSight'] = async (request, options = {}) => {
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    if (!isInside(pack, request.a) || !isInside(pack, request.b)) {
      return err({ code: 'terrain.outside' });
    }
    const line = lineLevel(pack, request, request.blockMode, (steps) => steps <= MAX_STEPS);
    const { level, cellMm, from, to, tiles } = line;
    const pair: LosPair = {
      ax: from[0],
      ay: from[1],
      bx: to[0],
      by: to[1],
      eyeAMm: request.observerHeightMm,
      tgtBMm: request.targetHeightMm,
      eyeBMm: request.isBothWays === true ? request.observerHeightMm : -1,
      tgtAMm: request.targetHeightMm,
    };
    if (!isRay(pair, { cellMm, isCurved: true, stopsEarly: false, margins: [] })) {
      return err({ code: 'terrain.request' });
    }
    const samples = stepsOf(pair) + 1;
    const hasProfile = request.hasProfile === true;
    const outBytes = 2 * LOS_OUT.BYTES;
    const [list, isBoth] = [listBytes(tiles), isTwice(pack, request.blockMode)];
    const profileBytes = hasProfile ? 8 * samples : 0;
    const runBytes = outBytes + profileBytes;
    return withLease(list + (isBoth ? 2 : 1) * runBytes, async ({ offset }) => {
      const out = offset + list;
      const bareOut = out + runBytes;
      const run = (to: number, isBare: boolean) => {
        writeList(offset, tiles);
        const job = submit(options, {
          kind: TERRAIN_JOB.sight,
          flags: hasProfile ? 1 : 0,
          chunks: [pinChunks(tiles), 1],
          writeParams(at) {
            const [margins, pairs] = [at + JOB_AT.margins, at + JOB_AT.input];
            u32At(memory, margins, 16).set(pack.margins);
            writeRecord(memory, pairs, LOS_PAIR, { ...pair });
            writeRecord(memory, at, LOS_PARAMS, {
              pairs,
              count: 1,
              out: to,
              outBytes,
              margins,
              cellMm,
              cols: line.cols,
              rows: line.rows,
              ...line.pages,
              ...(isBare ? BARE : {}),
              flags: request.isCurved ? 1 : 0,
            });
            setWords(at, { list: offset, tiles: tiles.length, count: samples });
          },
        });
        return ended(job);
      };
      const result = await run(out, false);
      if (!result.ok) return result;
      // One after the other: a second job of a stream would end the first.
      if (isBoth && open !== pack) return CANCELLED;
      const bare = isBoth ? await run(bareOut, true) : result;
      if (!bare.ok) return bare;
      const [dx, dy] = [(pair.bx - pair.ax) * cellMm, (pair.by - pair.ay) * cellMm];
      const lengthMm = distanceMm(dx, dy);
      const answerAt = (at: number): Omit<SightAnswer, 'overGround'> => {
        const [min_ = 0, required = 0, steps = 0, facts = 0] = i32At(memory, at, 4);
        const [crit, block] = [steps & 0xffff, steps >>> 16];
        const [flags, rank] = [facts & 0xff, (facts >>> 8) & 0xff];
        const along = (step: number): number => floor((lengthMm * step) / (samples - 1));
        return {
          class: CLASS_NAMES[classOfSight(flags)] ?? 'unknown',
          minClearMm: min_,
          requiredMm: required,
          critDistMm: along(crit),
          firstBlockDistMm: block === 0 ? null : along(block),
          marginMm: (flags & LOS_FLAG.errorNotStated) !== 0 ? null : (pack.margins[rank] ?? 0),
        };
      };
      const answer = (from: 0 | 1): SightAnswer => {
        const own = answerAt(out + from * LOS_OUT.BYTES);
        if (!isBoth) return { ...own, overGround: null };
        const overGround = answerAt(bareOut + from * LOS_OUT.BYTES);
        return { ...own, class: sightClassOf(own.class, overGround.class), overGround };
      };
      const centre = ([col, row]: readonly [number, number]): GridPoint => ({
        xMm: col * cellMm + floor(cellMm / 2),
        yMm: row * cellMm + floor(cellMm / 2),
      });
      const steps = samples - 1;
      const drop = request.isCurved ? dropUm(dx * dx + dy * dy) : 0;
      // The kernel lays the curve on the ground, as `Ray` does; here it comes off both again.
      const levelled = (at: number, part: 0 | 1): Int32Array => {
        const words = i32At(memory, at + outBytes, 2 * samples);
        return Int32Array.from({ length: samples }, (_, step) => {
          const mm = words[2 * step + part] ?? NO_HEIGHT;
          return mm === NO_HEIGHT ? mm : mm - bulgeMm(drop, step, steps);
        });
      };
      return ok({
        level,
        cellMm,
        lengthMm,
        from: centre(from),
        to: centre(to),
        dropMm: floor(drop / 1000),
        fromA: answer(0),
        fromB: request.isBothWays === true ? answer(1) : null,
        profile: hasProfile
          ? {
              blockMm: levelled(out, 0),
              groundMm: isBoth ? levelled(bareOut, 0) : null,
              lineMm: levelled(out, 1),
            }
          : null,
      });
    });
  };

  const sightsFrom: TerrainService['sightsFrom'] = async (request, options = {}) => {
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    const { observer, targets, observerHeightMm, targetHeightMm, blockMode } = request;
    if (![observer, ...targets].every((point) => isInside(pack, point))) {
      return err({ code: 'terrain.outside' });
    }
    if (targets.length < 1 || targets.length > MAX_LOS_PAIRS) {
      return err({ code: 'terrain.request' });
    }
    const fan = fanLevel(pack, observer, targets, blockMode, (steps) => steps <= MAX_STEPS);
    const { level, cellMm, from, to, tiles } = fan;
    const rules = { cellMm, isCurved: true, stopsEarly: false, margins: [] };
    // A cell beside that of the observer has nothing between, and is no ray for the kernel.
    const isNear = to.map(
      ([col, row]) =>
        max(col - from[0], from[0] - col) < 2 && max(row - from[1], from[1] - row) < 2,
    );
    const pairs = to
      .filter((_, i) => isNear[i] !== true)
      .map(([bx, by]): LosPair => ({
        ax: from[0],
        ay: from[1],
        bx,
        by,
        eyeAMm: observerHeightMm,
        tgtBMm: targetHeightMm,
        eyeBMm: -1,
        tgtAMm: targetHeightMm,
      }));
    if (!pairs.every((pair) => isRay(pair, rules))) return err({ code: 'terrain.request' });
    const stride = 2 * LOS_OUT.BYTES;
    const [list, outBytes] = [listBytes(tiles), stride * pairs.length];
    // With the objects, and in a pack with estimates over the bare ground too.
    const runs = isTwice(pack, blockMode) ? [fan.pages, { ...fan.pages, ...BARE }] : [fan.pages];
    const size = list + runs.length * outBytes + LOS_PAIR.BYTES * pairs.length;
    return withLease(size, async ({ offset }) => {
      const out = offset + list;
      const first = out + runs.length * outBytes;
      pairs.forEach((pair, i) => {
        writeRecord(memory, first + LOS_PAIR.BYTES * i, LOS_PAIR, { ...pair });
      });
      for (const [i, pages] of pairs.length > 0 ? runs.entries() : []) {
        if (open !== pack) return CANCELLED;
        writeList(offset, tiles);
        const job = submit(options, {
          kind: TERRAIN_JOB.sights,
          chunks: [pinChunks(tiles), ceil(pairs.length / SIGHTS_PER_CHUNK)],
          writeParams(at) {
            const margins = at + JOB_AT.margins;
            u32At(memory, margins, 16).set(pack.margins);
            writeRecord(memory, at, LOS_PARAMS, {
              pairs: first,
              count: pairs.length,
              out: out + i * outBytes,
              outBytes,
              margins,
              cellMm,
              cols: fan.cols,
              rows: fan.rows,
              ...pages,
              flags: request.isCurved ? 1 : 0,
            });
            setWords(at, { list: offset, tiles: tiles.length });
            setWords(at, { step: SIGHTS_PER_CHUNK, count: pairs.length });
          },
        });
        const result = await ended(job);
        if (!result.ok) return result;
      }
      let next = 0;
      const classes = isNear.map((near): SightClass => {
        if (near) return 'visible';
        const [own = 'unknown', ground = own] = runs.map((_, run): SightClass => {
          const facts = i32At(memory, out + run * outBytes + stride * next, 4)[3] ?? 0;
          return CLASS_NAMES[classOfSight(facts & 0xff)] ?? 'unknown';
        });
        next += 1;
        return runs.length === 1 ? own : sightClassOf(own, ground);
      });
      return ok({ level, cellMm, classes });
    });
  };

  /** Runs one of the two kernels that read heights at places, and gives what it wrote. */
  const sampled = (
    kind: number,
    pack: Pack,
    points: readonly GridPoint[],
    count: number,
    grid: Omit<ReturnType<typeof lineLevel>, 'from' | 'to' | 'cellAt'>,
    options: RequestOptions,
  ): Promise<Result<HeightSamples, TerrainError>> => {
    const { tiles, level, cellMm, cols, rows, pages } = grid;
    const list = listBytes(tiles);
    return withLease(list + count * SAMPLE_OUT.BYTES, async ({ offset }) => {
      const out = offset + list;
      writeList(offset, tiles);
      const job = submit(options, {
        kind,
        chunks: [pinChunks(tiles), 1],
        writeParams(at) {
          i32At(memory, at + JOB_AT.input, 2 * points.length).set(
            points.flatMap(({ xMm, yMm }) => [xMm, yMm]),
          );
          writeRecord(memory, at, SAMPLE_PARAMS, {
            points: at + JOB_AT.input,
            count,
            out,
            cols,
            rows,
            cellMm,
            ...pages,
          });
          setWords(at, { list: offset, tiles: tiles.length });
        },
      });
      const result = await ended(job);
      if (!result.ok) return result;
      const stride = SAMPLE_OUT.BYTES / 4;
      const words = i32At(memory, out, count * stride);
      const read = (field: number, unknown: number): (number | null)[] =>
        Array.from({ length: count }, (_, i) => {
          const isUnknown = ((words[i * stride + SAMPLE_OUT.flags / 4] ?? 0) & unknown) !== 0;
          return isUnknown ? null : (words[i * stride + field / 4] ?? 0);
        });
      return ok({
        level,
        cellMm,
        groundMm: read(SAMPLE_OUT.groundMm, SAMPLE_FLAG.noGround),
        objectMm: read(SAMPLE_OUT.objectMm, SAMPLE_FLAG.noObject),
      });
    });
  };

  const objectsOf = ({ hasWoods = false }: SampleOptions): BlockMode =>
    hasWoods ? 'surface' : 'structures';
  const profile: TerrainService['profile'] = async ({ a, b }, options = {}) => {
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    if (!isInside(pack, a) || !isInside(pack, b)) return err({ code: 'terrain.outside' });
    const lengthMm = distanceMm(b.xMm - a.xMm, b.yMm - a.yMm);
    const line = lineLevel(pack, { a, b }, objectsOf(options), (steps) => steps < MAX_STATIONS);
    const count = min(max(ceil(lengthMm / line.cellMm), 2), MAX_STATIONS);
    const found = await sampled(TERRAIN_JOB.profile, pack, [a, b], count, line, options);
    return found.ok ? ok({ ...found.value, lengthMm }) : found;
  };

  const heightsAt: TerrainService['heightsAt'] = async (points, options = {}) => {
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    if (points.length > min(POINTS_PER_JOB, MAX_POINTS)) return err({ code: 'terrain.request' });
    if (points.some((point) => !isInside(pack, point))) return err({ code: 'terrain.outside' });
    const level = finestAt(pack, points);
    const grid = levelOf(pack, level);
    if (points.length === 0) {
      return ok({ level, cellMm: grid.cellMm, groundMm: [], objectMm: [] });
    }
    const { planes, pages } = planesOf(pack, objectsOf(options), level, PLANE.value);
    const places = points.flatMap((point) => {
      const cell = grid.cellAt(point);
      return tilesOfLine(cell, cell, [grid.cols, grid.rows]);
    });
    const tiles = tilesOf(pack.map, level, planes, places);
    const at = { level, ...grid, tiles, pages };
    return sampled(TERRAIN_JOB.points, pack, points, points.length, at, options);
  };

  /**
   * Counts the cells of each class in a finished layer; with the same cells over the bare ground at `ground`,
   * also those that only an object hides.
   */
  const countClasses = async (
    pack: Pack,
    texels: number,
    ground: number | null,
    cells: number,
    targetMm: number,
    options: RequestOptions,
  ): Promise<Result<ClassCounts, TerrainError>> => {
    const step = max(TEXELS_PER_CHUNK, ceil(cells / MAX_LAST_CHUNKS));
    const chunks = ceil(cells / step);
    const partBytes = ground === null ? CLASSIFY_RESULT.BYTES : JOINT_COUNTS_BYTES;
    const words = partBytes / 4;
    const size = chunks * partBytes + (ground === null ? 1 : 2) * cells;
    return withLease(size, async ({ offset }) => {
      const out = offset + chunks * partBytes;
      const job = submit(options, {
        kind: ground === null ? TERRAIN_JOB.classes : TERRAIN_JOB.joint,
        chunks: [chunks],
        writeParams(at) {
          const margins = at + JOB_AT.margins;
          u32At(memory, margins, 16).set(pack.margins);
          writeRecord(memory, at, CLASSIFY_PARAMS, { texels, out, targetMm, margins });
          setWords(at, { step, count: cells, out: offset, list: ground ?? 0 });
        },
      });
      const result = await ended(job);
      if (!result.ok) return result;
      const parts = u32At(memory, offset, chunks * words);
      const sum = (field: number): number => {
        let total = 0;
        for (let i = field / 4; i < parts.length; i += words) total += parts[i] ?? 0;
        return total;
      };
      if (ground !== null) {
        const [seen, marginal, probablyHidden, hidden, unknown] = [0, 4, 8, 12, 16].map(sum) as [
          ...[number, number, number, number, number],
        ];
        return ok({ seen, marginal, probablyHidden, hidden, unknown });
      }
      return ok({
        seen: sum(CLASSIFY_RESULT.seen),
        marginal: sum(CLASSIFY_RESULT.marginal),
        probablyHidden: 0,
        hidden: sum(CLASSIFY_RESULT.hidden),
        unknown: sum(CLASSIFY_RESULT.unknown),
      });
    });
  };

  const limitsOf = (limits: ViewshedRequest['limits']) => {
    if (limits === undefined) return {};
    const vector = (bearing: GridBearing): [east: number, north: number] => {
      const angle = bam16(bearing >>> 16);
      return [sinQ15(angle), cosQ15(angle)];
    };
    const [[limLx, limLy], [limRx, limRy]] = [vector(limits.left), vector(limits.right)];
    return { limLx, limLy, limRx, limRy };
  };

  /** What one band of a viewshed needs: its record without the places in memory, its tiles and its key. */
  const planBand = (pack: Pack, request: ViewshedRequest, band: ViewBand) => {
    const { level, innerRadiusCells, isHighest } = band;
    const { cols, rows, cellMm, cellAt } = levelOf(pack, level);
    // Rounded up to coarser cells, the longest range would be longer than a call takes.
    const radiusCells = min(band.radiusCells, divFloor(MAX_RADIUS_MM, cellMm));
    const [obsCol, obsRow] = cellAt(request.observer);
    const box = windowOf({ cols, rows, obsCol, obsRow, radiusCells });
    const { col: winCol, row: winRow, cols: winCols, rows: winRows } = box;
    const isExact = request.method === 'exact';
    const layer = planesOf(pack, request.blockMode, level, isHighest ? PLANE.max : PLANE.value);
    const tiles = tilesOf(pack.map, level, layer.planes, tilesOfBox(box));
    const flags =
      (request.isCurved ? VIEW_CALL.curved : 0) +
      (request.limits === undefined ? 0 : VIEW_CALL.limited) +
      (isHighest ? VIEW_CALL.highest : 0);
    const fields = {
      ...layer.pages,
      meanPage: layer.meanPage,
      cols,
      rows,
      cellMm,
      flags,
      obsCol,
      obsRow,
      eyeMm: request.observerHeightMm,
      radiusCells,
      innerRadiusCells,
      limLx: 0,
      limLy: 0,
      limRx: 0,
      limRy: 0,
      ...limitsOf(request.limits),
      winCol,
      winRow,
      winCols,
      winRows,
    };
    // The exact answers hold the class of each cell, so the target and the margins count too.
    const more = isExact ? [request.targetHeightMm, ...pack.margins] : [];
    const key = layerKey(
      isExact ? TERRAIN_JOB.rows : TERRAIN_JOB.rays,
      [level, ...Object.values(fields), ...more],
      tilesDigest(pack.grid.files, pack.map, tiles),
    );
    return { fields, tiles, key, cells: winCols * winRows, isExact, isHighest };
  };

  type BandPlan = ReturnType<typeof planBand>;
  /** The layer of a band that is held. */
  interface HeldBand {
    readonly plan: BandPlan;
    readonly lease: HeapLease;
    readonly isCached: boolean;
  }
  /** Bytes that making the layer of a band takes besides the layer. */
  const workBytesOf = ({ tiles, cells, isHighest }: BandPlan): number =>
    listBytes(tiles) + (4 + (isHighest ? 4 : 1)) * cells + tiles.length;

  /** Makes a layer, whose bytes the caller then holds under its key. */
  const makeBand = async (
    pack: Pack,
    request: ViewshedRequest,
    plan: ReturnType<typeof planBand>,
    options: RequestOptions,
    follow: (job: JobHandle) => void,
  ): Promise<Result<HeapLease, TerrainError>> => {
    const { fields, tiles, cells, isExact, isHighest } = plan;
    const list = listBytes(tiles);
    const under = (isHighest ? 4 : 1) * cells;
    const workBytes = workBytesOf(plan);
    if (isTwice(pack, request.blockMode)) {
      // Older layers make way for both runs at once: the first one would else lie where the second needs room.
      const room = layers.allocate(workBytes + 2 * 4 * cells, HEAP_OWNER.work);
      if (room !== undefined) layers.free(room);
    }
    // The larger part comes first: the layer, which stays, would else lie where only both together fit.
    return withLease(workBytes, async ({ offset }): Promise<Result<HeapLease, TerrainError>> => {
      const texels = layers.allocate(4 * cells, HEAP_OWNER.layer);
      if (texels === undefined) return err({ code: 'terrain.heap-full' });
      const blk = offset + list;
      const obj = blk + 4 * cells;
      writeList(offset, tiles);
      const { winRows, radiusCells } = fields;
      const sectorsPerOctant = min(max(ceil(radiusCells / 128), 1), MAX_LAST_CHUNKS / 8);
      const count = isExact ? winRows : 8 * sectorsPerOctant;
      const step = isExact ? ceil(winRows / MAX_LAST_CHUNKS) : 1;
      const job = submit(options, {
        kind: isExact ? TERRAIN_JOB.rows : TERRAIN_JOB.rays,
        chunks: [pinChunks(tiles), ceil(winRows / WINDOW_ROWS), ceil(count / step)],
        writeParams(at) {
          const margins = at + JOB_AT.margins;
          u32At(memory, margins, 16).set(pack.margins);
          writeRecord(memory, at, VIEWSHED_PARAMS, {
            ...fields,
            blk,
            obj,
            ranks: obj + under,
            out: texels.offset,
            sectorsPerOctant,
            margins,
            targetMm: request.targetHeightMm,
          });
          setWords(at, { list: offset, tiles: tiles.length, step, count });
          setWords(at, { windowStep: WINDOW_ROWS, windowCount: winRows });
        },
      });
      follow(job);
      const made = await ended(job);
      if (made.ok) return ok(texels);
      layers.free(texels);
      return made;
    });
  };

  /** Holds the layer of a band: the one that is kept, or a new one. */
  const holdBand = async (
    pack: Pack,
    request: ViewshedRequest,
    plan: ReturnType<typeof planBand>,
    options: RequestOptions,
    follow: (job: JobHandle) => void,
  ): Promise<Result<{ lease: HeapLease; isCached: boolean }, TerrainError>> => {
    const kept = layers.hold(plan.key);
    if (kept !== undefined) return ok({ lease: kept, isCached: true });
    const made = await makeBand(pack, request, plan, options, follow);
    if (!made.ok) return made;
    // Another run may have made the same layer meanwhile; one copy is enough.
    const other = layers.hold(plan.key);
    if (other === undefined) layers.add(plan.key, made.value);
    else layers.free(made.value);
    return ok({ lease: other ?? made.value, isCached: false });
  };

  /**
   * Holds the layer of a band, and the same band over the bare ground, which is null where a request is
   * worked out once. The caller ends both holds.
   */
  const holdBoth = async (
    pack: Pack,
    request: ViewshedRequest,
    band: ViewBand,
    options: RequestOptions,
    follow: (job: JobHandle) => void,
    isOver: () => boolean,
  ): Promise<Result<HeldBand & { readonly bare: HeldBand | null }, TerrainError>> => {
    const plan = planBand(pack, request, band);
    const held = await holdBand(pack, request, plan, options, follow);
    if (!held.ok) return held;
    const first = { plan, ...held.value };
    if (!isTwice(pack, request.blockMode)) return ok({ ...first, bare: null });
    const bareRequest = { ...request, blockMode: 'bare' } as const;
    const barePlan = planBand(pack, bareRequest, band);
    const kept = layers.hold(barePlan.key);
    if (kept !== undefined) {
      return ok({ ...first, bare: { plan: barePlan, lease: kept, isCached: true } });
    }

    const { cells } = plan;
    const room = layers.allocate(workBytesOf(barePlan) + 4 * cells, HEAP_OWNER.work);
    // The widest bands fill the heap: the first layer steps out of it while the second one is made.
    let aside: Uint32Array | undefined;
    if (room === undefined) {
      try {
        aside = u32At(memory, first.lease.offset, cells).slice();
      } catch {
        // The computer has no memory left for the copy either.
        layers.release(plan.key);
        return err({ code: 'terrain.heap-full' });
      }
    }
    if (room !== undefined) layers.free(room);
    if (aside !== undefined) layers.release(plan.key);
    const under = isOver()
      ? CANCELLED
      : await holdBand(pack, bareRequest, barePlan, options, follow);
    if (!under.ok) {
      if (aside === undefined) layers.release(plan.key);
      return under;
    }
    const bare = { plan: barePlan, ...under.value };
    if (aside === undefined) return ok({ ...first, bare });
    const still = layers.hold(plan.key);
    if (still !== undefined) return ok({ ...first, lease: still, bare });
    const lease = layers.allocate(4 * cells, HEAP_OWNER.layer);
    if (lease === undefined) {
      layers.release(barePlan.key);
      return err({ code: 'terrain.heap-full' });
    }
    u32At(memory, lease.offset, cells).set(aside);
    layers.add(plan.key, lease);
    return ok({ ...first, lease, bare });
  };

  /**
   * The classes of a layer that is held, with the one over the bare ground at `ground`; counted once for each
   * target and margins, since a pack always gives a layer the same one beside it.
   */
  const countsOf = async (
    pack: Pack,
    lease: HeapLease,
    ground: number | null,
    cells: number,
    targetMm: number,
    options: RequestOptions,
  ): Promise<Result<ClassCounts, TerrainError>> => {
    const known = counted.get(lease) ?? new Map<string, ClassCounts>();
    counted.set(lease, known);
    const countedFor = [targetMm, ...pack.margins].join();
    const kept = known.get(countedFor);
    if (kept !== undefined) return ok(kept);
    const counts = await countClasses(pack, lease.offset, ground, cells, targetMm, options);
    if (counts.ok) known.set(countedFor, counts.value);
    return counts;
  };

  const isHeight = (mm: number): boolean => mm >= 0 && mm <= MAX_EYE_MM;
  /** Whether a place can be looked from, and why not. */
  const viewError = (
    pack: Pack,
    { observer, observerHeightMm, radiusMm }: ExposureRequest['views'][number],
  ): TerrainError | undefined => {
    if (!isInside(pack, observer)) return { code: 'terrain.outside' };
    const isRadius = radiusMm >= 1 && radiusMm <= MAX_RADIUS_MM;
    return isHeight(observerHeightMm) && isRadius ? undefined : { code: 'terrain.request' };
  };

  const viewshed: TerrainService['viewshed'] = (request, onLayer, options = {}) => {
    const run = {};
    const stream = options.stream ?? NO_STREAM;
    if (stream !== NO_STREAM) {
      newest.set(stream, run);
      scheduler.cancelStream(stream);
    }
    let job: JobHandle | undefined;
    let isCancelled = false;
    const isOver = (): boolean =>
      isCancelled || (stream !== NO_STREAM && newest.get(stream) !== run);
    const follow = (next: JobHandle): void => {
      job = next;
    };

    const band = async (
      pack: Pack,
      place: ViewBand,
      number: number,
      isPreview: boolean,
    ): Promise<Result<void, TerrainError>> => {
      if (isOver() || open !== pack) return CANCELLED;
      const isLate = (): boolean => isOver() || open !== pack;
      const held = await holdBoth(pack, request, place, options, follow, isLate);
      if (!held.ok) return held;
      const { plan, lease, isCached, bare } = held.value;
      const { key, fields } = plan;
      const { offset } = lease;
      const releaseBoth = (): void => {
        layers.release(key);
        if (bare !== null) layers.release(bare.plan.key);
      };
      const overGroundOffset = bare?.lease.offset ?? null;
      const counts = isLate()
        ? CANCELLED
        : await countsOf(
            pack,
            lease,
            overGroundOffset,
            plan.cells,
            request.targetHeightMm,
            options,
          );
      if (!counts.ok || isLate()) {
        releaseBoth();
        return counts.ok ? CANCELLED : counts;
      }
      let isHeld = true;
      onLayer({
        key,
        isPreview,
        band: number,
        level: place.level,
        cellMm: fields.cellMm,
        offset,
        overGroundOffset,
        originCol: fields.winCol,
        originRow: fields.winRow,
        cols: fields.winCols,
        rows: fields.winRows,
        counts: counts.value,
        isCached: isCached && (bare?.isCached ?? true),
        release() {
          if (!isHeld) throw new InvariantError('layers.hold');
          isHeld = false;
          releaseBoth();
        },
      });
      return ok(undefined);
    };

    const all = async (): Promise<Result<void, TerrainError>> => {
      await Promise.resolve();
      if (isOver()) return CANCELLED;
      const pack = open;
      if (pack === undefined) return err({ code: 'terrain.no-grid' });
      const wrong = viewError(pack, request);
      if (wrong !== undefined) return err(wrong);
      if (!isHeight(request.targetHeightMm)) return err({ code: 'terrain.request' });
      const level = finestAt(pack, [request.observer]);
      const last = pack.map.frame.levelCount - 1;
      const radius = ceil(request.radiusMm / levelOf(pack, level).cellMm);
      const previews = request.method === 'exact' ? [] : previewBands(level, radius, last);
      const bands = request.isPreviewOnly === true ? [] : viewBands(level, radius, last);
      for (const [places, isPreview] of [
        [previews, true],
        [bands, false],
      ] as const) {
        for (const [number, place] of places.entries()) {
          const result = await band(pack, place, number, isPreview);
          if (!result.ok) return result;
        }
      }
      return ok(undefined);
    };

    return {
      done: all(),
      progress() {
        const now = job?.progress();
        return now === undefined ? undefined : { done: now.done, count: now.count };
      },
      cancel() {
        isCancelled = true;
        job?.cancel();
      },
    };
  };

  /** Counts the held layers of `views` in the area, and hands the count over. */
  const countViews = async (
    pack: Pack,
    { level, area }: NonNullable<ReturnType<typeof exposureArea>>,
    views: readonly { plan: ReturnType<typeof planBand>; lease: HeapLease }[],
    { steps, targetHeightMm }: ExposureRequest,
    options: RequestOptions,
  ): Promise<Result<Omit<ExposureLayer, 'byView'>, TerrainError>> => {
    const step = ceil(area.rows / MAX_LAST_CHUNKS);
    const chunks = ceil(area.rows / step);
    const cells = area.cols * area.rows;
    const [countBytes, records] = [
      EXPOSURE_COUNTS_BYTES * chunks,
      views.length * EXPOSURE_VIEW.BYTES,
    ];
    return withLease(
      4 * cells + countBytes + records,
      async ({ offset: words }): Promise<Result<Omit<ExposureLayer, 'byView'>, TerrainError>> => {
        const classes = layers.allocate(cells, HEAP_OWNER.layer);
        if (classes === undefined) return err({ code: 'terrain.heap-full' });
        const parts = words + 4 * cells;
        const first = parts + countBytes;
        views.forEach(({ plan: { fields }, lease }, i) => {
          writeRecord(memory, first + i * EXPOSURE_VIEW.BYTES, EXPOSURE_VIEW, {
            texels: lease.offset,
            cols: fields.winCols,
            rows: fields.winRows,
            col: fields.winCol - area.col,
            row: fields.winRow - area.row,
          });
        });
        const job = submit(options, {
          kind: TERRAIN_JOB.exposure,
          chunks: [chunks],
          writeParams(at) {
            const margins = at + JOB_AT.margins;
            u32At(memory, margins, 16).set(pack.margins);
            u32At(memory, at + JOB_AT.input, CLASS_TABLE_WORDS).set(classTable(steps));
            writeRecord(memory, at, EXPOSURE_PARAMS, {
              views: first,
              viewCount: views.length,
              out: words,
              margins,
              cols: area.cols,
              rows: area.rows,
              first: 0,
              end: 0,
              targetMm: targetHeightMm,
            });
            setWords(at, { step, count: area.rows, out: classes.offset, list: parts });
          },
        });
        const done = await ended(job);
        if (!done.ok) {
          layers.free(classes);
          return done;
        }
        const counted = u32At(memory, parts, countBytes / 4);
        const sum = (at: number): number => {
          let total = 0;
          for (let i = at; i < counted.length; i += EXPOSURE_COUNTS_BYTES / 4) {
            total += counted[i] ?? 0;
          }
          return total;
        };
        let isHeld = true;
        return ok({
          level,
          cellMm: levelOf(pack, level).cellMm,
          offset: classes.offset,
          originCol: area.col,
          originRow: area.row,
          cols: area.cols,
          rows: area.rows,
          counts: Array.from({ length: classesOf(steps) }, (_, at) => sum(at)),
          release() {
            if (!isHeld) throw new InvariantError('layers.hold');
            isHeld = false;
            layers.free(classes);
          },
        });
      },
    );
  };

  /** Marks the cells of a count that only estimated objects hide, and gives its counts anew. */
  const countProbable = (
    { offset, cols, rows, counts }: Omit<ExposureLayer, 'byView'>,
    bare: Pick<ExposureLayer, 'offset'>,
    { steps }: ExposureRequest,
    options: RequestOptions,
  ): Promise<Result<number[], TerrainError>> => {
    const cells = cols * rows;
    const step = max(TEXELS_PER_CHUNK, ceil(cells / MAX_LAST_CHUNKS));
    const chunks = ceil(cells / step);
    const { hidden, probable } = hiddenClassesOf(steps);
    return withLease(4 * chunks, async ({ offset: out }) => {
      const job = submit(options, {
        kind: TERRAIN_JOB.probable,
        chunks: [chunks],
        writeParams(at) {
          setWords(at, { step, count: cells, out, list: offset, windowStep: bare.offset });
          u32At(memory, at + JOB_AT.input, 2).set([hidden, probable]);
        },
      });
      const result = await ended(job);
      if (!result.ok) return result;
      const marked = u32At(memory, out, chunks).reduce((sum, count) => sum + count, 0);
      return ok(
        counts.map((count, at) =>
          at === hidden ? count - marked : at === probable ? count + marked : count,
        ),
      );
    });
  };

  const exposure: TerrainService['exposure'] = async (request, options = {}) => {
    const run = {};
    const stream = options.stream ?? NO_STREAM;
    if (stream !== NO_STREAM) {
      newest.set(stream, run);
      scheduler.cancelStream(stream);
    }
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    const isOver = (): boolean =>
      open !== pack || (stream !== NO_STREAM && newest.get(stream) !== run);
    const { views, targetHeightMm } = request;
    if (views.length < 1 || views.length > MAX_VIEWS) {
      return err({ code: 'terrain.request' });
    }
    if (!isHeight(targetHeightMm) || !areSteps(request.steps)) {
      return err({ code: 'terrain.request' });
    }
    const wrong = views.map((view) => viewError(pack, view)).find((error) => error !== undefined);
    if (wrong !== undefined) return err(wrong);

    const first = finestAt(
      pack,
      views.map(({ observer }) => observer),
    );
    const place = exposureArea(
      (level) => {
        const { cols, rows, cellMm, cellAt } = levelOf(pack, level);
        return views.map(({ observer, radiusMm }) => {
          const [obsCol, obsRow] = cellAt(observer);
          return { cols, rows, obsCol, obsRow, radiusCells: ceil(radiusMm / cellMm) };
        });
      },
      first,
      pack.map.frame.levelCount - 1,
    );
    if (place === undefined) return err({ code: 'terrain.request' });
    const { level } = place;
    const { cellMm } = levelOf(pack, level);

    /** Counts the views in one mode, on layers that are let go at its end. */
    const countIn = async (
      blockMode: BlockMode,
      onView: (counts: ClassCounts) => void,
    ): Promise<Result<Omit<ExposureLayer, 'byView'>, TerrainError>> => {
      const held: { plan: ReturnType<typeof planBand>; lease: HeapLease }[] = [];
      try {
        for (const view of views) {
          const one = { ...request, ...view, blockMode };
          // On a coarser level the highest cells block, so it hides rather than shows too much.
          const band = {
            ...{ level, innerRadiusCells: 0, isHighest: level > first },
            radiusCells: ceil(view.radiusMm / cellMm),
          };
          const layer = await holdBoth(pack, one, band, options, () => undefined, isOver);
          if (!layer.ok) return layer;
          const { plan, lease, bare } = layer.value;
          held.push({ plan, lease });
          const ground = bare?.lease.offset ?? null;
          const counts = isOver()
            ? CANCELLED
            : await countsOf(pack, lease, ground, plan.cells, targetHeightMm, options);
          // Kept in the cache for the count over the ground, as far as there is room.
          if (bare !== null) layers.release(bare.plan.key);
          if (!counts.ok) return counts;
          if (isOver()) return CANCELLED;
          onView(counts.value);
        }
        const layer = await countViews(pack, place, held, request, options);
        if (layer.ok && isOver()) {
          layer.value.release();
          return CANCELLED;
        }
        return layer;
      } finally {
        for (const { plan } of held) layers.release(plan.key);
      }
    };

    const byView: ClassCounts[] = [];
    const layer = await countIn(request.blockMode, (counts) => byView.push(counts));
    if (!layer.ok) return layer;
    if (!isTwice(pack, request.blockMode)) return ok({ ...layer.value, byView });
    const bare = await countIn('bare', () => undefined);
    const counts = bare.ok ? await countProbable(layer.value, bare.value, request, options) : bare;
    if (bare.ok) bare.value.release();
    if (counts.ok && !isOver()) return ok({ ...layer.value, counts: counts.value, byView });
    layer.value.release();
    return counts.ok ? CANCELLED : counts;
  };

  /**
   * Loads the tiles that previews read, the coarsest levels first and as many whole levels as may stay.
   * One that cannot be read is left to the question that needs it, which then says so.
   */
  const loadCoarse = async (pack: Pack): Promise<void> => {
    const last = pack.map.frame.levelCount - 1;
    const first = min(pack.map.nativeLevel(ELEVATION) + PREVIEW_LEVELS, last);
    const tiles: TileAddress[] = [];
    for (let level = last; level >= first; level -= 1) {
      const { cols, rows } = levelOf(pack, level);
      const { planes } = planesOf(pack, 'surface', level, PLANE.max);
      const more = tilesOf(pack.map, level, planes, tilesOfBox({ col: 0, row: 0, cols, rows }));
      if ((tileBytes(tiles) + tileBytes(more)) * COARSE_SHARE > poolBytes) break;
      tiles.push(...more);
    }
    if (tiles.length === 0) return;
    await withLease(listBytes(tiles), ({ offset }) => {
      writeList(offset, tiles);
      const job = submit(
        {},
        {
          kind: TERRAIN_JOB.tiles,
          chunks: [pinChunks(tiles)],
          writeParams(at) {
            setWords(at, { list: offset, tiles: tiles.length });
          },
        },
      );
      return ended(job);
    });
  };

  /** Copies of the tiles that `addressOf` gives. */
  const copiesOf = async (
    pack: Pack,
    tiles: readonly SlopeTileRef[],
    addressOf: (tile: SlopeTileRef) => TileAddress,
    options: RequestOptions,
  ): Promise<Result<Uint8Array[], TerrainError>> => {
    const { map } = pack;
    const isTile = ({ level, col, row }: SlopeTileRef): boolean => {
      if (level < 0 || level >= map.frame.levelCount) return false;
      const { cols, rows } = levelOf(pack, level);
      const isOn = (at: number, cells: number): boolean => at >= 0 && at * GRID_TILE_CELLS < cells;
      return isOn(col, cols) && isOn(row, rows);
    };
    if (!tiles.every(isTile)) return err({ code: 'terrain.outside' });
    if (tiles.length > MAX_LAST_CHUNKS) return err({ code: 'terrain.request' });
    if (tiles.length === 0) return ok([]);
    const asked = tiles.map(addressOf);
    const list = listBytes(asked);
    return withLease(list + asked.length * TILE_BYTES, async ({ offset }) => {
      const out = offset + list;
      writeList(offset, asked);
      const job = submit(options, {
        kind: TERRAIN_JOB.copies,
        chunks: [asked.length],
        writeParams(at) {
          setWords(at, { list: offset, tiles: asked.length, out });
        },
      });
      const result = await ended(job);
      if (!result.ok) return result;
      return ok(asked.map((_, i) => u8At(memory, out + i * TILE_BYTES, TILE_BYTES).slice()));
    });
  };
  const slopeTiles: TerrainService['slopeTiles'] = async (tiles, options = {}) => {
    const pack = open;
    if (pack === undefined) return err({ code: 'terrain.no-grid' });
    const address = ({ level, col, row }: SlopeTileRef): TileAddress =>
      pack.map.derivedTile(DERIVED_KIND.slope, level, col, row);
    return copiesOf(pack, tiles, address, options);
  };
  const coverTiles: TerrainService['coverTiles'] = async (tiles, options = {}) => {
    const pack = open;
    if (pack === undefined || !hasLayer(pack, LANDCOVER)) return err({ code: 'terrain.no-grid' });
    const native = pack.map.nativeLevel(LANDCOVER);
    if (tiles.some(({ level }) => level !== native)) return err({ code: 'terrain.outside' });
    const address = ({ level, col, row }: SlopeTileRef): TileAddress =>
      pack.map.tile(LANDCOVER, PLANE.value, level, col, row);
    return copiesOf(pack, tiles, address, options);
  };

  return {
    memory,
    get map() {
      return open?.map;
    },
    async openPack(pack) {
      open = undefined;
      await scheduler.cancelAll();
      layers.clear();
      const grid = await openGrid(pack, bytes);
      if (!grid.ok) return grid;
      const opened = await pool.open(pack);
      if (!opened.ok) return opened;
      open = {
        grid: grid.value,
        map: new PageMap(pack.frame, grid.value.nativeLevels),
        margins: marginsOf(pack.errorsMm),
        hasEstimates: pack.hasEstimates ?? false,
      };
      await loadCoarse(open);
      return ok(undefined);
    },
    lineOfSight,
    sightsFrom,
    profile,
    heightsAt,
    viewshed,
    exposure,
    slopeTiles,
    coverTiles,
    cancelStream(stream) {
      newest.delete(stream);
      scheduler.cancelStream(stream);
    },
    setConcurrency(workers) {
      scheduler.setConcurrency(min(workers, pool.workers));
    },
    ledger: () => ledger.report(),
    counters() {
      const blocks = Array.from({ length: SIZES.workerCapacity }, (_, worker) =>
        u32At(memory, contextOffset(worker) + WORKER_CONTEXT.counters, COUNTER_SLOTS),
      );
      const sums = Object.entries(COUNTERS).map(([name, slot]) => [
        name,
        blocks.reduce((sum, counters) => sum + (counters[slot] ?? 0), 0),
      ]);
      // SAFETY: the names are those of `COUNTERS`.
      return Object.fromEntries(sums) as Record<keyof typeof COUNTERS, number>;
    },
    waiting: () => scheduler.waiting,
    async dispose() {
      open = undefined;
      await scheduler.close();
      await pool.close();
    },
  };
}
