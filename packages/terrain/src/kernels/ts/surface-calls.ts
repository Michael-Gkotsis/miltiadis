/**
 * The exports that read the surface itself, in TypeScript: slope bands of a tile, heights at points and along
 * a line (M2 plan 4.11, 4.13).
 *
 * @remarks
 * Owns: `slopeCall`, `profileCall` and `samplePointsCall`: reading the records, the same refusals as the
 * exports of `crates/kernels-wasm/src/exports.rs`, and the counters.
 * Does not own: the calculations (`slope.ts`, `sample.ts`), the tiles (`pinned-tiles.ts`), the frame of
 * every call (`kernel-set.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import { GRID_TILE_CELLS, min } from '@miltiadis/domain';
import {
  COUNTERS,
  PARTS,
  REGIONS,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SLOPE_PARAMS,
  SLOPE_RESULT,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { i32At, u32At, u8At, writeRecord } from '../../memory/views.ts';
import { STATUS } from '../abi.generated.ts';
import { regionsOf, type ReadField, type Region } from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import { isStoredPages, NO_PAGE, pinnedTiles } from './pinned-tiles.ts';
import type { Done, Run } from './run.ts';
import { sampleTs, stationTs } from './sample.ts';
import { bandTileTs } from './slope.ts';
import { TileCursor } from './tile-cursor.ts';

/** Most points of a call, and most stations of a profile. */
export const MAX_POINTS = 16_384;
export const MAX_STATIONS = 2048;

const MAX_FRAME_CELLS = 65_536;
const MAX_CELL_MM = 1_024_000;

const isLevel = (cols: number, rows: number, cellMm: number): boolean =>
  cols >= 1 &&
  cols <= MAX_FRAME_CELLS &&
  rows >= 1 &&
  rows <= MAX_FRAME_CELLS &&
  cellMm >= 1 &&
  cellMm <= MAX_CELL_MM;

const tilesAlong = (cells: number): number => ((cells - 1) >> 9) + 1;

const touch = (a: Region, b: Region): boolean =>
  a.bytes > 0 && b.bytes > 0 && a.offset < b.offset + b.bytes && b.offset < a.offset + a.bytes;

/** The first refusal of the ranges of a call: what it writes touches nothing else, and all of it is there. */
function refusal(
  memory: WasmMemory,
  ctx: number,
  { inputs, outputs }: ReturnType<typeof regionsOf>,
  isWord: (region: Region) => boolean,
): number {
  const [record, ...lists] = inputs;
  const context = { offset: ctx, bytes: WORKER_CONTEXT.BYTES };
  const others = [...inputs, context, REGIONS.tables];
  const areApart = outputs.every(
    (out, i) =>
      others.every((other) => !touch(out, other)) &&
      outputs.slice(i + 1).every((other) => !touch(out, other)),
  );
  if (!areApart || record === undefined) return STATUS.range;
  for (const region of [...lists, ...outputs]) {
    const { offset, bytes } = region;
    if (bytes === 0) continue;
    if (offset < PARTS.header.offset || offset + bytes > memory.buffer.byteLength)
      return STATUS.range;
    if (isWord(region) && offset % 4 !== 0) return STATUS.misaligned;
  }
  return STATUS.ok;
}

/** `tk_slope_band_tile`. */
export const slopeCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const field = (name: Exclude<keyof typeof SLOPE_PARAMS, 'BYTES'>): number =>
      read(SLOPE_PARAMS[name]);
    const [cols, rows, cellMm] = [field('cols'), field('rows'), field('cellMm')];
    const [tileCol, tileRow] = [field('tileCol'), field('tileRow')];
    if (!isLevel(cols, rows, cellMm)) return [STATUS.badParams];
    if (tileCol >= tilesAlong(cols) || tileRow >= tilesAlong(rows)) return [STATUS.badParams];
    const regions = regionsOf('slope', params, read);
    const refused = refusal(memory, ctx, regions, ({ offset }) => offset === field('result'));
    if (refused !== STATUS.ok) return [refused];
    const ground = field('groundPage');
    if (!isStoredPages(ground, tilesAlong(cols) * tilesAlong(rows))) return [STATUS.badParams];
    const pages = { ground, surface: NO_PAGE, canopy: NO_PAGE };
    const bands = bandTileTs(
      pinnedTiles(memory, pages, regions.outputs),
      { cols, rows, tileCol, tileRow, cellMm },
      u8At(memory, field('dst'), GRID_TILE_CELLS * GRID_TILE_CELLS),
    );
    if (bands === null) return [STATUS.badParams];
    writeRecord(memory, field('result'), SLOPE_RESULT, { ...bands });
    const within = (tile: number, cells: number): number =>
      min(GRID_TILE_CELLS, cells - tile * GRID_TILE_CELLS);
    return [STATUS.ok, [[COUNTERS.slopeCells, within(tileCol, cols) * within(tileRow, rows)]]];
  };

/** Answers the points of a call; for a profile the two points are its ends. */
const pointsCall =
  (kernel: 'profile' | 'samplePoints') =>
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read: ReadField): Done => {
    const field = (name: Exclude<keyof typeof SAMPLE_PARAMS, 'BYTES'>): number =>
      read(SAMPLE_PARAMS[name]);
    const isLine = kernel === 'profile';
    const [count, cols, rows, cellMm] = [
      field('count'),
      field('cols'),
      field('rows'),
      field('cellMm'),
    ];
    if (count > (isLine ? MAX_STATIONS : MAX_POINTS)) return [STATUS.countAboveLimit];
    if (!isLevel(cols, rows, cellMm) || (isLine && count < 2)) return [STATUS.badParams];
    const regions = regionsOf(kernel, params, read);
    const refused = refusal(memory, ctx, regions, () => true);
    if (refused !== STATUS.ok) return [refused];
    const pages = {
      ground: field('groundPage'),
      surface: field('surfacePage'),
      canopy: field('canopyPage'),
    };
    const tiles = tilesAlong(cols) * tilesAlong(rows);
    const fits = (page: number): boolean => page === NO_PAGE || isStoredPages(page, tiles);
    if (!isStoredPages(pages.ground, tiles) || !fits(pages.surface) || !fits(pages.canopy)) {
      return [STATUS.badParams];
    }
    const points = i32At(memory, field('points'), 2 * (isLine ? 2 : count));
    for (let i = 0; i < points.length; i += 1) {
      const mm = points[i] ?? 0;
      if (mm < 0 || mm > (i % 2 === 0 ? cols : rows) * cellMm) return [STATUS.badParams];
    }
    const out = u32At(memory, field('out'), (count * SAMPLE_OUT.BYTES) / 4);
    const cursor = new TileCursor(pinnedTiles(memory, pages, regions.outputs), cols);
    const [ax = 0, ay = 0, bx = 0, by = 0] = points;
    for (let i = 0; i < count; i += 1) {
      const x = isLine ? stationTs(ax, bx, i, count) : (points[2 * i] ?? 0);
      const y = isLine ? stationTs(ay, by, i, count) : (points[2 * i + 1] ?? 0);
      const found = sampleTs(cursor, { cols, rows, cellMm }, x, y);
      if (cursor.isMissing) return [STATUS.badParams];
      const at = (i * SAMPLE_OUT.BYTES) / 4;
      out[at] = found.groundMm;
      out[at + 1] = found.objectMm;
      out[at + 2] = found.flags | (found.rank << 8);
    }
    return [STATUS.ok, [[COUNTERS.cursorTileSwitches, cursor.switches]]];
  };

/** `tk_profile`. */
export const profileCall: ReturnType<typeof pointsCall> = pointsCall('profile');
/** `tk_sample_points`. */
export const samplePointsCall: ReturnType<typeof pointsCall> = pointsCall('samplePoints');
