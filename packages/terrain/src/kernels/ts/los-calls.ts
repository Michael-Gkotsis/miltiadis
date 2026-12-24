/**
 * The sight line exports in TypeScript: records in, records out (M2 plan 4.5).
 *
 * @remarks
 * Owns: `losBatchCall` and `losProfileCall`: reading `LosParams`, the same refusals as the exports of
 * `crates/kernels-wasm/src/exports.rs`, and the counters.
 * Does not own: the walk (`los.ts`), the tiles (`pinned-tiles.ts`), the frame of every call
 * (`kernel-set.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import { GRID_TILE_CELLS } from '@miltiadis/domain';
import {
  COUNTERS,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  PARTS,
  REGIONS,
  SIZES,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { i32At, u32At } from '../../memory/views.ts';
import { STATUS } from '../abi.generated.ts';
import { regionsOf, type ReadField, type Region } from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import type { Done, Run } from './run.ts';
import {
  isRay,
  LOS_FLAG,
  profileTs,
  sightTs,
  stepsOf,
  type LosPair,
  type LosRules,
} from './los.ts';
import type { Sight } from './los.ts';
import { isStoredPages, NO_PAGE, pinnedTiles } from './pinned-tiles.ts';
import { TileCursor } from './tile-cursor.ts';

/** Most pairs of a batch: they and their answers fit the scratch of a worker. */
export const MAX_LOS_PAIRS = 16_384;
/** The bits of `LosParams.flags`. */
export const LOS_CALL = { curved: 1, stopsEarly: 2 } as const;

const MAX_FRAME_CELLS = 65_536;
const MAX_CELL_MM = 1_024_000;
const MAX_MARGIN_MM = 10_000_000;
const STRIDE = 2 * LOS_OUT.BYTES;
const PROFILE_STRIDE = 8;

interface Call {
  readonly rules: LosRules;
  readonly cursor: TileCursor;
  readonly count: number;
  readonly out: Region;
  /** The pair `i`, or a status when it is not one. */
  pair(i: number): LosPair | null;
}

/** Whether two ranges share a byte. */
const touch = (a: Region, b: Region): boolean =>
  a.bytes > 0 && b.bytes > 0 && a.offset < b.offset + b.bytes && b.offset < a.offset + a.bytes;

/** The checked call, or the status that refuses it. */
function readCall(
  memory: WasmMemory,
  kernel: 'losBatch' | 'losProfile',
  ctx: number,
  params: number,
  read: ReadField,
): Call | number {
  const field = (name: Exclude<keyof typeof LOS_PARAMS, 'BYTES'>): number => read(LOS_PARAMS[name]);
  const [count, cols, rows] = [field('count'), field('cols'), field('rows')];
  const [cellMm, flags] = [field('cellMm'), field('flags')];
  if (count > MAX_LOS_PAIRS || field('outBytes') > SIZES.poolBlockBytes) {
    return STATUS.countAboveLimit;
  }
  const isFrame = (cells: number): boolean => cells >= 1 && cells <= MAX_FRAME_CELLS;
  if (!isFrame(cols) || !isFrame(rows) || cellMm < 1 || cellMm > MAX_CELL_MM || flags > 3) {
    return STATUS.badParams;
  }
  const { inputs, outputs } = regionsOf(kernel, params, read);
  const [out] = outputs;
  if (out === undefined) return STATUS.badParams;
  const context = { offset: ctx, bytes: WORKER_CONTEXT.BYTES };
  if ([...inputs, context, REGIONS.tables].some((region) => touch(region, out)))
    return STATUS.range;
  for (const { offset, bytes } of [...inputs, out]) {
    if (bytes === 0) continue;
    if (offset < PARTS.header.offset || offset + bytes > memory.buffer.byteLength)
      return STATUS.range;
    if (offset % 4 !== 0) return STATUS.misaligned;
  }
  const margins = u32At(memory, field('margins'), 16).slice();
  if (margins.some((mm) => mm > MAX_MARGIN_MM)) return STATUS.badParams;
  const tilesAlong = (cells: number): number =>
    (cells + GRID_TILE_CELLS - 1 - ((cells - 1) % GRID_TILE_CELLS)) / GRID_TILE_CELLS;
  const tiles = tilesAlong(cols) * tilesAlong(rows);
  const pages = {
    ground: field('groundPage'),
    surface: field('surfacePage'),
    canopy: field('canopyPage'),
  };
  const fits = (page: number): boolean => page === NO_PAGE || isStoredPages(page, tiles);
  if (!isStoredPages(pages.ground, tiles) || !fits(pages.surface) || !fits(pages.canopy)) {
    return STATUS.badParams;
  }
  const rules = {
    cellMm,
    isCurved: (flags & LOS_CALL.curved) !== 0,
    stopsEarly: (flags & LOS_CALL.stopsEarly) !== 0,
    margins,
  };
  const isInside = (x: number, y: number): boolean => x >= 0 && x < cols && y >= 0 && y < rows;
  return {
    rules,
    cursor: new TileCursor(pinnedTiles(memory, pages, [out]), cols),
    count,
    out,
    pair(i) {
      const words = i32At(memory, field('pairs') + i * LOS_PAIR.BYTES, LOS_PAIR.BYTES / 4);
      const at = (offset: number): number => words[offset / 4] ?? 0;
      const pair = {
        ax: at(LOS_PAIR.ax),
        ay: at(LOS_PAIR.ay),
        bx: at(LOS_PAIR.bx),
        by: at(LOS_PAIR.by),
        eyeAMm: at(LOS_PAIR.eyeAMm),
        tgtBMm: at(LOS_PAIR.tgtBMm),
        eyeBMm: at(LOS_PAIR.eyeBMm),
        tgtAMm: at(LOS_PAIR.tgtAMm),
      };
      const isPair = isInside(pair.ax, pair.ay) && isInside(pair.bx, pair.by) && isRay(pair, rules);
      return isPair ? pair : null;
    },
  };
}

/** `tk_los_batch`. */
export const losBatchCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const call = readCall(memory, 'losBatch', ctx, params, read);
    if (typeof call === 'number') return [call];
    const { count, cursor, out, rules } = call;
    if (out.bytes !== count * STRIDE) return [STATUS.badParams];
    const words = u32At(memory, out.offset, out.bytes / 4);
    const write = (at: number, sight: Sight | null): void => {
      words[at] = sight?.minClearMm ?? 0;
      words[at + 1] = sight?.requiredMm ?? 0;
      words[at + 2] = sight === null ? 0 : sight.critStep | (sight.firstBlockStep << 16);
      words[at + 3] = sight === null ? 0 : sight.flags | (sight.rank << 8) | (sight.steps << 16);
    };
    let [steps, earlyExits, unknownRays] = [0, 0, 0];
    for (let i = 0; i < count; i += 1) {
      const pair = call.pair(i);
      if (pair === null) return [STATUS.badParams];
      const [fromA, fromB] = sightTs(cursor, pair, rules);
      if (cursor.isMissing) return [STATUS.badParams];
      const isUnknown = (fromA.flags & LOS_FLAG.unknown) !== 0;
      const isStopped = (fromA.flags & LOS_FLAG.stopped) !== 0;
      // The step at a target is not sampled.
      steps += fromA.steps - (isUnknown || isStopped ? 0 : 1);
      if (isStopped) earlyExits += 1;
      if (isUnknown) unknownRays += 1;
      write((i * STRIDE) / 4, fromA);
      write((i * STRIDE) / 4 + LOS_OUT.BYTES / 4, fromB);
    }
    return [
      STATUS.ok,
      [
        [COUNTERS.losRays, count],
        [COUNTERS.losSteps, steps],
        [COUNTERS.losEarlyExits, earlyExits],
        [COUNTERS.unknownRays, unknownRays],
        [COUNTERS.cursorTileSwitches, cursor.switches],
      ],
    ];
  };

/** `tk_los_profile`. */
export const losProfileCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const call = readCall(memory, 'losProfile', ctx, params, read);
    if (typeof call === 'number') return [call];
    const { cursor, out, rules } = call;
    const pair = call.count === 1 ? call.pair(0) : null;
    if (pair === null || out.bytes !== (stepsOf(pair) + 1) * PROFILE_STRIDE)
      return [STATUS.badParams];
    profileTs(cursor, pair, rules, i32At(memory, out.offset, out.bytes / 4));
    if (cursor.isMissing) return [STATUS.badParams];
    return [
      STATUS.ok,
      [
        [COUNTERS.losRays, 1],
        [COUNTERS.losSteps, stepsOf(pair) - 1],
        [COUNTERS.cursorTileSwitches, cursor.switches],
      ],
    ];
  };
