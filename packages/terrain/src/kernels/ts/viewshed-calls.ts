/**
 * The viewshed exports in TypeScript: a record in, a window and its texels out (M2 plan 4.7, 4.10).
 *
 * @remarks
 * Owns: `windowBuildCall`, `viewshedR2Call`, `viewshedR3Call` and `classifyCall`: reading `ViewshedParams`,
 * the same refusals as the exports of `crates/kernels-wasm/src/exports.rs`, and the counters; the checks that
 * `exposure-call.ts` shares.
 * Does not own: the window (`window.ts`) and the walk (`viewshed-r2.ts`); the tiles (`pinned-tiles.ts`);
 * the frame of every call (`kernel-set.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import { abs, GRID_TILE_CELLS, max } from '@miltiadis/domain';
import {
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  COUNTERS,
  PARTS,
  REGIONS,
  VIEWSHED_PARAMS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { i32At, u32At, u8At, writeRecord } from '../../memory/views.ts';
import { STATUS } from '../abi.generated.ts';
import { classifyTs, CLEARANCE_CLASS } from './classify.ts';
import { answerRowTs } from './viewshed-r3.ts';
import {
  MARGIN_BYTES,
  NO_TARGET,
  viewParts,
  type ReadField,
  type Region,
  type ViewParts,
} from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import { isStoredPages, NO_PAGE, pinnedTiles, type LayerPages } from './pinned-tiles.ts';
import type { Done, Run } from './run.ts';
import type { Tiles } from './tile-cursor.ts';
import {
  MAX_LIMIT,
  MAX_RADIUS,
  observerCellTs,
  octantRays,
  REQUIRED_CM,
  walkRaysTs,
  type Limit,
  type View,
  type ViewWindow,
} from './viewshed-r2.ts';
import { buildRowTs, tileRank, type WindowPlace } from './window.ts';

/** The bits of `ViewshedParams.flags`. */
export const VIEW_CALL = { curved: 1, limited: 2, highest: 4 } as const;

const MAX_FRAME_CELLS = 65_536;
const MAX_CELL_MM = 1_024_000;
const MAX_RADIUS_MM = 30_000_000;
/** Highest eye or target above the ground. */
export const MAX_EYE_MM = 1_000_000;
const MAX_SECTORS = 64;
/** Most cells of a viewshed or of an area. */
export const MAX_TEXELS: number = (2 * MAX_RADIUS + 1) * (2 * MAX_RADIUS + 1);
const MAX_MARGIN_MM = 10_000_000;
const TILE_BITS = 9;

type Field = (name: Exclude<keyof typeof VIEWSHED_PARAMS, 'BYTES' | 'reserved'>) => number;

interface Call {
  readonly field: Field;
  readonly place: WindowPlace;
  readonly view: View;
  readonly parts: ViewParts;
  readonly isHighest: boolean;
}

/** Whether two ranges share a byte. */
export const touch = (a: Region, b: Region): boolean =>
  a.bytes > 0 && b.bytes > 0 && a.offset < b.offset + b.bytes && b.offset < a.offset + a.bytes;

/** The checked call, or the status that refuses it. The chunk and the pages are checked by the caller. */
function readCall(memory: WasmMemory, ctx: number, params: number, read: ReadField): Call | number {
  const field: Field = (name) => read(VIEWSHED_PARAMS[name]);
  const signed: Field = (name) => field(name) | 0;
  const [cols, rows, cellMm, flags] = [
    field('cols'),
    field('rows'),
    field('cellMm'),
    field('flags'),
  ];
  const [radius, inner] = [field('radiusCells'), field('innerRadiusCells')];
  const sectors = field('sectorsPerOctant');
  const isFrame = (cells: number): boolean => cells >= 1 && cells <= MAX_FRAME_CELLS;
  const isCircle =
    radius >= 1 &&
    radius <= MAX_RADIUS &&
    cellMm >= 1 &&
    cellMm <= MAX_CELL_MM &&
    radius * cellMm <= MAX_RADIUS_MM &&
    inner <= radius &&
    sectors >= 1 &&
    sectors <= MAX_SECTORS &&
    field('eyeMm') <= MAX_EYE_MM;
  // The window lies on the frame, holds the observer and leaves out what is beyond the radius.
  const isSpan = (first: number, count: number, observer: number, frame: number): boolean =>
    first <= observer &&
    first + count <= frame &&
    observer - first < count &&
    observer - first <= radius &&
    count - 1 - (observer - first) <= radius;
  const left: Limit = [signed('limLx'), signed('limLy')];
  const right: Limit = [signed('limRx'), signed('limRy')];
  const isLimit = ([x, y]: Limit): boolean =>
    (x !== 0 || y !== 0) && abs(x) <= MAX_LIMIT && abs(y) <= MAX_LIMIT;
  const isLimited = (flags & VIEW_CALL.limited) !== 0;
  const isAsked =
    isFrame(cols) &&
    isFrame(rows) &&
    flags <= VIEW_CALL.curved + VIEW_CALL.limited + VIEW_CALL.highest &&
    isCircle &&
    isSpan(field('winCol'), field('winCols'), field('obsCol'), cols) &&
    isSpan(field('winRow'), field('winRows'), field('obsRow'), rows) &&
    (!isLimited || (isLimit(left) && isLimit(right)));
  if (!isAsked) return STATUS.badParams;

  const parts = viewParts(read);
  const written = [parts.blocking, parts.under, parts.ranks, parts.out];
  const record = { offset: params, bytes: VIEWSHED_PARAMS.BYTES };
  const all = [...written, record, { offset: ctx, bytes: WORKER_CONTEXT.BYTES }, REGIONS.tables];
  if (all.some((a, i) => all.slice(i + 1).some((b) => touch(a, b)))) return STATUS.range;
  const isHighest = (flags & VIEW_CALL.highest) !== 0;
  const words = [parts.blocking, parts.out, ...(isHighest ? [parts.under] : [])];
  for (const part of written) {
    const { offset, bytes } = part;
    if (offset < PARTS.header.offset || offset + bytes > memory.buffer.byteLength)
      return STATUS.range;
    if (words.includes(part) && offset % 4 !== 0) return STATUS.misaligned;
  }
  return {
    field,
    parts,
    isHighest,
    place: {
      frameCols: cols,
      winCol: field('winCol'),
      winRow: field('winRow'),
      winCols: field('winCols'),
      winRows: field('winRows'),
      obsCol: field('obsCol'),
      obsRow: field('obsRow'),
      cellMm,
      isCurved: (flags & VIEW_CALL.curved) !== 0,
    },
    view: { eyeMm: field('eyeMm'), radius, inner, limits: isLimited ? [left, right] : null },
  };
}

const tilesAlong = (cells: number): number => ((cells - 1) >> TILE_BITS) + 1;

/** `tk_window_build`. */
export const windowBuildCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const call = readCall(memory, ctx, params, read);
    if (typeof call === 'number') return [call];
    const { field, place, parts, isHighest } = call;
    const [first, end] = [field('first'), field('end')];
    if (first > end || end > place.winRows) return [STATUS.badParams];
    const tileCols = tilesAlong(place.frameCols);
    const frameTiles = tileCols * tilesAlong(field('rows'));
    const written = [parts.blocking, parts.under, parts.ranks, parts.out];
    const pinned = (pages: LayerPages): Tiles | null => {
      const fits = (page: number): boolean => page === NO_PAGE || isStoredPages(page, frameTiles);
      return isStoredPages(pages.ground, frameTiles) && fits(pages.surface) && fits(pages.canopy)
        ? pinnedTiles(memory, pages, written)
        : null;
    };
    const tiles = pinned({
      ground: field('groundPage'),
      surface: field('surfacePage'),
      canopy: field('canopyPage'),
    });
    const mean = isHighest
      ? pinned({ ground: field('meanPage'), surface: NO_PAGE, canopy: NO_PAGE })
      : null;
    if (tiles === null || (isHighest && mean === null)) return [STATUS.badParams];
    const cols = place.winCols;
    const west = place.winCol >> TILE_BITS;
    const across = ((place.winCol + cols - 1) >> TILE_BITS) - west + 1;
    for (let row = first; row < end; row += 1) {
      const at = row * cols;
      const { blocking, under, ranks, out } = parts;
      u32At(memory, out.offset + 4 * at, cols).fill(REQUIRED_CM.notComputed);
      const frameRow = place.winRow + row;
      const isBuilt = buildRowTs(tiles, mean, place, frameRow, {
        blocking: i32At(memory, blocking.offset + 4 * at, cols),
        under: isHighest
          ? i32At(memory, under.offset + 4 * at, cols)
          : u8At(memory, under.offset + at, cols),
      });
      if (!isBuilt) return [STATUS.badParams];
      // The first row in a row of tiles writes their ranks.
      if (row === 0 || frameRow % GRID_TILE_CELLS === 0) {
        const tileRow = frameRow >> TILE_BITS;
        const to = u8At(
          memory,
          ranks.offset + (tileRow - (place.winRow >> TILE_BITS)) * across,
          across,
        );
        for (let i = 0; i < across; i += 1) {
          const rank = tileRank(tiles, tileRow * tileCols + west + i);
          if (rank === null) return [STATUS.badParams];
          to[i] = rank;
        }
      }
    }
    return [STATUS.ok, [[COUNTERS.windowCells, max(end - first, 0) * cols]]];
  };

/** The window of a call with what is in it, and its texels. */
function builtWindow(
  memory: WasmMemory,
  { place, parts, isHighest }: Call,
): { readonly window: ViewWindow; readonly out: Uint32Array } {
  const cells = place.winCols * place.winRows;
  const window = {
    place,
    blocking: i32At(memory, parts.blocking.offset, cells),
    under: isHighest
      ? i32At(memory, parts.under.offset, cells)
      : u8At(memory, parts.under.offset, cells),
    ranks: u8At(memory, parts.ranks.offset, parts.ranks.bytes),
  };
  return { window, out: u32At(memory, parts.out.offset, cells) };
}

/** `tk_viewshed_r2_sector`. */
export const viewshedR2Call =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const call = readCall(memory, ctx, params, read);
    if (typeof call === 'number') return [call];
    const { field, view } = call;
    const [first, end, perOctant] = [field('first'), field('end'), field('sectorsPerOctant')];
    if (first > end || end > 8 * perOctant) return [STATUS.badParams];
    const { window, out } = builtWindow(memory, call);
    const counts = { samples: 0, cells: 0, horizonUpdates: 0 };
    if (first === 0 && end > 0) counts.cells += observerCellTs(window, view, out);
    for (let sector = first; sector < end; sector += 1) {
      const [octant, from, to] = octantRays(sector, perOctant, view.radius);
      walkRaysTs(window, view, octant, from, to, out, counts);
    }
    return [
      STATUS.ok,
      [
        [COUNTERS.r2Samples, counts.samples],
        [COUNTERS.r2Cells, counts.cells],
        [COUNTERS.r2HorizonUpdates, counts.horizonUpdates],
      ],
    ];
  };

/** Whether a range lies in the part of the memory that calls may name. */
export const isIn = (memory: WasmMemory, { offset, bytes }: Region): boolean =>
  bytes === 0 || (offset >= PARTS.header.offset && offset + bytes <= memory.buffer.byteLength);

/** The margins at `offset`, or the status that refuses them. */
export function marginsAt(memory: WasmMemory, offset: number): Uint32Array | number {
  if (!isIn(memory, { offset, bytes: MARGIN_BYTES })) return STATUS.range;
  if (offset % 4 !== 0) return STATUS.misaligned;
  const margins = u32At(memory, offset, MARGIN_BYTES / 4).slice();
  return margins.some((mm) => mm > MAX_MARGIN_MM) ? STATUS.badParams : margins;
}

/** `tk_viewshed_r3_rows`. */
export const viewshedR3Call =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const call = readCall(memory, ctx, params, read);
    if (typeof call === 'number') return [call];
    const { field, place, view, parts, isHighest } = call;
    const [first, end, targetMm] = [field('first'), field('end'), field('targetMm')];
    const hasTarget = targetMm !== NO_TARGET;
    // A sight line goes between the cells of one plane.
    if (first > end || end > place.winRows || isHighest || (hasTarget && targetMm > MAX_EYE_MM)) {
      return [STATUS.badParams];
    }
    let margins: ArrayLike<number> = new Uint32Array(16);
    if (hasTarget) {
      const at = field('margins');
      if (touch({ offset: at, bytes: MARGIN_BYTES }, parts.out)) return [STATUS.range];
      const found = marginsAt(memory, at);
      if (typeof found === 'number') return [found];
      margins = found;
    }
    const rules = {
      cellMm: place.cellMm,
      isCurved: place.isCurved,
      stopsEarly: false,
      margins,
    };
    const { window, out } = builtWindow(memory, call);
    const counts = { rays: 0, steps: 0 };
    for (let row = first; row < end; row += 1) {
      const target = hasTarget ? targetMm : null;
      answerRowTs(window, view, rules, target, place.winRow + row, out, counts);
    }
    return [
      STATUS.ok,
      [
        [COUNTERS.r3Rays, counts.rays],
        [COUNTERS.r3Steps, counts.steps],
      ],
    ];
  };

/** `tk_classify_clearance`. */
export const classifyCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const field = (name: Exclude<keyof typeof CLASSIFY_PARAMS, 'BYTES'>): number =>
      read(CLASSIFY_PARAMS[name]);
    const [count, targetMm] = [field('count'), field('targetMm')];
    if (count > MAX_TEXELS) return [STATUS.countAboveLimit];
    if (targetMm > MAX_EYE_MM) return [STATUS.badParams];
    const texels = { offset: field('texels'), bytes: 4 * count };
    const out = { offset: field('out'), bytes: count };
    const result = { offset: field('result'), bytes: CLASSIFY_RESULT.BYTES };
    const readParts = [
      texels,
      { offset: field('margins'), bytes: MARGIN_BYTES },
      { offset: params, bytes: CLASSIFY_PARAMS.BYTES },
      { offset: ctx, bytes: WORKER_CONTEXT.BYTES },
      REGIONS.tables,
    ];
    if (touch(out, result) || readParts.some((part) => touch(part, out) || touch(part, result))) {
      return [STATUS.range];
    }
    const margins = marginsAt(memory, field('margins'));
    if (typeof margins === 'number') return [margins];
    if (![texels, out, result].every((part) => isIn(memory, part))) return [STATUS.range];
    if (result.offset % 4 !== 0 || texels.offset % 4 !== 0) return [STATUS.misaligned];
    const cells = classifyTs(
      u32At(memory, texels.offset, count),
      targetMm,
      margins,
      u8At(memory, out.offset, count),
    );
    const of = (name: keyof typeof CLEARANCE_CLASS): number => cells[CLEARANCE_CLASS[name]] ?? 0;
    writeRecord(memory, result.offset, CLASSIFY_RESULT, {
      seen: of('seen'),
      marginal: of('marginalSeen') + of('marginalHidden'),
      hidden: of('hidden'),
      unknown: of('unknown'),
      notComputed: of('notComputed'),
    });
    return [STATUS.ok];
  };
