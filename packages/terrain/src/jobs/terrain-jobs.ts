/**
 * The jobs of terrain analysis: what each phase of each kind does (M2 plan 4.14).
 *
 * @remarks
 * Owns: `TERRAIN_JOB`, the kinds; `JOB_AT`, where the parameters of a job lie; `terrainHandlers`, which
 * runs the chunks; the numbers of the errors that a chunk can end with.
 * Does not own: what a request needs (`../service/terrain-service.ts` writes the parameters); the kernels;
 * who takes which chunk (`job-board.ts`).
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * All kinds but the tiles of slopes have the same first phase: pin the tiles of a list. The words of the
 * pins stand beside the list, and whoever ends the job gives them back, so a kernel never meets a missing
 * tile and nothing stays pinned after a cancelled job.
 *
 * THREAD: a chunk writes only its own pins, its own rows or its own sectors. The kernel's record is copied
 * into the scratch of the worker, where the chunk is filled in.
 */
import { GRID_TILE_CELLS, min } from '@miltiadis/domain';
import {
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  EXPOSURE_PARAMS,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  VIEWSHED_PARAMS,
} from '@miltiadis/domain/layout';
import { DERIVED_KIND, payloadOf } from '../cache/page-table.ts';
import type { TileCache } from '../cache/tile-cache.ts';
import { STATUS } from '../kernels/abi.generated.ts';
import type { WorkerKernels } from '../kernels/fallback.ts';
import type { KernelName } from '../kernels/kernel-set.ts';
import { scratchOffset, u32At, u8At } from '../memory/views.ts';
import type { TerrainError } from '../ports/byte-source.ts';
import { CLASS_TABLE_WORDS, classifyExposure } from '../service/exposure-area.ts';
import { countJoint, JOINT_COUNTS_BYTES, markProbable } from '../service/over-ground.ts';
import { unpackTile } from '../service/tile-list.ts';
import type { Chunk, JobView } from './job-board.ts';
import type { JobHandler } from './worker-loop.ts';

/** The kinds of jobs. */
export const TERRAIN_JOB = {
  /** Sight lines, and with flag 1 the profile of the first. */
  sight: 1,
  /** Heights along a line. */
  profile: 2,
  /** Heights at points. */
  points: 3,
  /** A viewshed by rays: window, then sectors. */
  rays: 4,
  /** A viewshed by a sight line to every cell: window, then rows. */
  rows: 5,
  /** How many cells of a layer have each class. */
  classes: 6,
  /** Copies of tiles with cells of one byte, slopes or land cover, one for each chunk. */
  copies: 7,
  /** Tiles that are only loaded, so that a later question finds them. */
  tiles: 8,
  /** By how many places each cell of an area is seen, and the cells of each class of that. */
  exposure: 9,
  /** Sight lines from one place, a part of them in each chunk. */
  sights: 10,
  /** How many cells have each class in a layer with estimated objects and the same over the bare ground. */
  joint: 11,
  /** Which cells of a count of places only estimated objects hide. */
  probable: 12,
} as const;

/** Byte offsets in the parameters of a job. */
export const JOB_AT = {
  /** The record of the kernel, at most 128 bytes. */
  record: 0,
  /** The margins of the 16 ranks. */
  margins: 128,
  /** Offset of the list of tiles: for each its word (`packTile`), then the word of its pin. */
  list: 192,
  /** Tiles in the list. */
  tiles: 196,
  /** Rows of the window, rows of the answer, sectors or texels that a chunk of the second and third phase takes. */
  windowStep: 200,
  step: 204,
  /** How many of them there are; for a sight line its samples with both ends. */
  windowCount: 208,
  count: 212,
  /** Where the copies go, one after another. */
  out: 216,
  /** Points or pairs of a request, or the classes of a count of places. */
  input: 256,
} as const;

/** Bytes for a tile in the list. */
export const LIST_ENTRY_BYTES = 8;
/** Bytes in which one chunk counts the cells of each class of an area; they start at `JOB_AT.list`. */
export const EXPOSURE_COUNTS_BYTES = 64;
/** Tiles that one chunk pins. */
export const TILES_PER_CHUNK = 4;
const RECORD_WORDS = JOB_AT.margins / 4;
/** Room for the result of a classification, behind the record in the scratch. */
const RESULT_AT = 256;

/** Statuses above those of the kernels. */
const ERROR_BASE = 0x1000;
const ERRORS: readonly TerrainError['code'][] = [
  'terrain.read',
  'terrain.corrupt',
  'terrain.tile-missing',
  'terrain.pool-full',
];

/** The status with which a chunk ends that could not load a tile. */
const statusOf = (error: TerrainError): number => ERROR_BASE + ERRORS.indexOf(error.code);

/** What the status of a failed job means. */
export const errorOfStatus = (status: number): TerrainError => ({
  code: ERRORS[status - ERROR_BASE] ?? 'terrain.kernel',
});

/** Runs chunks with the kernels of one worker and the pack that `pack` gives. */
export function terrainHandlers(
  { memory, ctx, set, workerIndex }: WorkerKernels,
  pack: () => TileCache,
): ReadonlyMap<number, JobHandler> {
  const scratch = scratchOffset(workerIndex);
  const own = u32At(memory, scratch, RECORD_WORDS);
  const wordOf = ({ paramsOffset }: JobView, at: number): number =>
    u32At(memory, paramsOffset + at, 1)[0] ?? 0;
  const listOf = (job: JobView): Uint32Array =>
    u32At(memory, wordOf(job, JOB_AT.list), (wordOf(job, JOB_AT.tiles) * LIST_ENTRY_BYTES) / 4);

  const pin = async ({ job, chunk }: Chunk): Promise<number> => {
    const cache = pack();
    const list = listOf(job);
    const end = min((chunk + 1) * TILES_PER_CHUNK, list.length / 2);
    for (let i = chunk * TILES_PER_CHUNK; i < end; i += 1) {
      const pinned = await cache.pin(unpackTile(cache.map, list[2 * i] ?? 0));
      if (!pinned.ok) return statusOf(pinned.error);
      list[2 * i + 1] = pinned.value;
    }
    return STATUS.ok;
  };
  const release = (job: JobView): void => {
    const list = listOf(job);
    // 0 stands for a tile that was never pinned.
    for (let i = 1; i < list.length; i += 2) pack().unpin((list[i] ?? 0) | 0);
  };

  /** Calls the kernel with the job's record in which some words are others. */
  const call = (kernel: KernelName, job: JobView, more: readonly (readonly number[])[]): number => {
    own.set(u32At(memory, job.paramsOffset, RECORD_WORDS));
    for (const [at = 0, value = 0] of more) own[at / 4] = value;
    return set[kernel](ctx, scratch);
  };
  /** The rows or sectors of a chunk. */
  const part = ({ job, chunk }: Chunk, stepAt: number, countAt: number): number[][] => {
    const step = wordOf(job, stepAt);
    return [
      [VIEWSHED_PARAMS.first, chunk * step],
      [VIEWSHED_PARAMS.end, min((chunk + 1) * step, wordOf(job, countAt))],
    ];
  };

  const line = (run: (job: JobView) => number): JobHandler => ({
    run: (chunk) => (chunk.phase === 0 ? pin(chunk) : run(chunk.job)),
    release,
  });
  const view = (kernel: 'viewshedR2' | 'viewshedR3'): JobHandler => ({
    run(chunk) {
      if (chunk.phase === 0) return pin(chunk);
      if (chunk.phase === 2) return call(kernel, chunk.job, part(chunk, JOB_AT.step, JOB_AT.count));
      const rows = part(chunk, JOB_AT.windowStep, JOB_AT.windowCount);
      if (kernel === 'viewshedR2') return call('windowBuild', chunk.job, rows);
      // A sight line adds the curvature itself, so its window has none.
      const flags = wordOf(chunk.job, VIEWSHED_PARAMS.flags) & ~1;
      return call('windowBuild', chunk.job, [...rows, [VIEWSHED_PARAMS.flags, flags]]);
    },
    release,
  });

  const sight = (job: JobView): number => {
    const status = call('losBatch', job, []);
    if (status !== STATUS.ok || job.flags === 0) return status;
    const [out, bytes] = [wordOf(job, LOS_PARAMS.out), wordOf(job, LOS_PARAMS.outBytes)];
    return call('losProfile', job, [
      [LOS_PARAMS.out, out + bytes],
      [LOS_PARAMS.outBytes, 8 * wordOf(job, JOB_AT.count)],
    ]);
  };

  const sights = ({ job, chunk }: Chunk): number => {
    const step = wordOf(job, JOB_AT.step);
    const first = chunk * step;
    const count = min(step, wordOf(job, JOB_AT.count) - first);
    const stride = 2 * LOS_OUT.BYTES;
    return call('losBatch', job, [
      [LOS_PARAMS.pairs, wordOf(job, LOS_PARAMS.pairs) + LOS_PAIR.BYTES * first],
      [LOS_PARAMS.count, count],
      [LOS_PARAMS.out, wordOf(job, LOS_PARAMS.out) + stride * first],
      [LOS_PARAMS.outBytes, stride * count],
    ]);
  };

  /** The classes of the texels from `first` on, written behind `out`; the result lies in the scratch. */
  const classify = (job: JobView, texels: number, out: number, first: number, count: number) =>
    call('classify', job, [
      [CLASSIFY_PARAMS.texels, texels + 4 * first],
      [CLASSIFY_PARAMS.count, count],
      [CLASSIFY_PARAMS.out, out + first],
      [CLASSIFY_PARAMS.result, scratch + RESULT_AT],
    ]);

  const classes = ({ job, chunk }: Chunk): number => {
    const step = wordOf(job, JOB_AT.step);
    const first = chunk * step;
    const result = scratch + RESULT_AT;
    const count = min(step, wordOf(job, JOB_AT.count) - first);
    const [texels, out] = [wordOf(job, CLASSIFY_PARAMS.texels), wordOf(job, CLASSIFY_PARAMS.out)];
    const status = classify(job, texels, out, first, count);
    const words = CLASSIFY_RESULT.BYTES / 4;
    const at = wordOf(job, JOB_AT.out) + chunk * CLASSIFY_RESULT.BYTES;
    if (status === STATUS.ok) u32At(memory, at, words).set(u32At(memory, result, words));
    return status;
  };

  // The layer over the ground stands in `JOB_AT.list`; its classes follow those with the objects.
  const joint = ({ job, chunk }: Chunk): number => {
    const [step, cells] = [wordOf(job, JOB_AT.step), wordOf(job, JOB_AT.count)];
    const first = chunk * step;
    const count = min(step, cells - first);
    const out = wordOf(job, CLASSIFY_PARAMS.out);
    const objects = classify(job, wordOf(job, CLASSIFY_PARAMS.texels), out, first, count);
    if (objects !== STATUS.ok) return objects;
    const ground = classify(job, wordOf(job, JOB_AT.list), out + cells, first, count);
    if (ground !== STATUS.ok) return ground;
    const counts = wordOf(job, JOB_AT.out) + JOINT_COUNTS_BYTES * chunk;
    countJoint(
      u8At(memory, out + first, count),
      u8At(memory, out + cells + first, count),
      u32At(memory, counts, JOINT_COUNTS_BYTES / 4).fill(0),
    );
    return STATUS.ok;
  };

  // The classes with the objects stand in `JOB_AT.list`, those over the ground in `JOB_AT.windowStep`.
  const probable = ({ job, chunk }: Chunk): number => {
    const step = wordOf(job, JOB_AT.step);
    const first = chunk * step;
    const count = min(step, wordOf(job, JOB_AT.count) - first);
    const marked = markProbable(
      u8At(memory, wordOf(job, JOB_AT.list) + first, count),
      u8At(memory, wordOf(job, JOB_AT.windowStep) + first, count),
      wordOf(job, JOB_AT.input),
      wordOf(job, JOB_AT.input + 4),
    );
    u32At(memory, wordOf(job, JOB_AT.out) + 4 * chunk, 1)[0] = marked;
    return STATUS.ok;
  };

  const exposure = ({ job, chunk }: Chunk): number => {
    const [step, cols] = [wordOf(job, JOB_AT.step), wordOf(job, EXPOSURE_PARAMS.cols)];
    const first = chunk * step;
    const end = min(first + step, wordOf(job, JOB_AT.count));
    const status = call('exposure', job, [
      [EXPOSURE_PARAMS.first, first],
      [EXPOSURE_PARAMS.end, end],
    ]);
    if (status !== STATUS.ok) return status;
    const rows = u32At(
      memory,
      wordOf(job, EXPOSURE_PARAMS.out) + 4 * cols * first,
      cols * (end - first),
    );
    const table = u32At(memory, job.paramsOffset + JOB_AT.input, CLASS_TABLE_WORDS);
    const classes = u8At(memory, wordOf(job, JOB_AT.out) + cols * first, rows.length);
    const counts = wordOf(job, JOB_AT.list) + EXPOSURE_COUNTS_BYTES * chunk;
    classifyExposure(
      rows,
      table,
      classes,
      u32At(memory, counts, EXPOSURE_COUNTS_BYTES / 4).fill(0),
    );
    return STATUS.ok;
  };

  const copies = async ({ job, chunk }: Chunk): Promise<number> => {
    const cache = pack();
    const tile = unpackTile(cache.map, listOf(job)[2 * chunk] ?? 0);
    const { kind, level, col, row } = tile;
    const isDerived = kind >= DERIVED_KIND.slope;
    const pinned = await cache.pin(isDerived ? cache.map.derivedTile(kind, level, col, row) : tile);
    if (!pinned.ok) return statusOf(pinned.error);
    const cells = GRID_TILE_CELLS * GRID_TILE_CELLS;
    const to = u8At(memory, wordOf(job, JOB_AT.out) + chunk * cells, cells);
    const slot = cache.slotOf(pinned.value);
    if (slot === 0) to.fill(payloadOf(pinned.value));
    else to.set(u8At(memory, slot, cells));
    cache.unpin(pinned.value);
    return STATUS.ok;
  };

  return new Map<number, JobHandler>([
    [TERRAIN_JOB.sight, line(sight)],
    [TERRAIN_JOB.profile, line((job) => call('profile', job, []))],
    [TERRAIN_JOB.points, line((job) => call('samplePoints', job, []))],
    [TERRAIN_JOB.rays, view('viewshedR2')],
    [TERRAIN_JOB.rows, view('viewshedR3')],
    [TERRAIN_JOB.classes, { run: classes }],
    [TERRAIN_JOB.joint, { run: joint }],
    [TERRAIN_JOB.probable, { run: probable }],
    [TERRAIN_JOB.exposure, { run: exposure }],
    [
      TERRAIN_JOB.sights,
      { run: (chunk) => (chunk.phase === 0 ? pin(chunk) : sights(chunk)), release },
    ],
    [TERRAIN_JOB.copies, { run: copies }],
    [TERRAIN_JOB.tiles, { run: pin, release }],
  ]);
}
