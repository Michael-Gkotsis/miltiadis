/**
 * The TypeScript kernel that counts observers, on the records of the shared memory.
 *
 * @remarks
 * Owns: `exposureCall`: reading `ExposureParams` and its `ExposureView` records, the same refusals as
 * `tk_exposure_accumulate` in `crates/kernels-wasm/src/exports.rs`, and the counter.
 * Does not own: the count of a row (`exposure.ts`); the checks of ranges and margins (`viewshed-calls.ts`);
 * the frame of every call (`kernel-set.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import { abs } from '@miltiadis/domain';
import {
  COUNTERS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  REGIONS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { u32At } from '../../memory/views.ts';
import { STATUS } from '../abi.generated.ts';
import { exposureViews, MARGIN_BYTES } from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import { addRowTs, MAX_VIEWS } from './exposure.ts';
import type { Done, Run } from './run.ts';
import { isIn, marginsAt, MAX_EYE_MM, MAX_TEXELS, touch } from './viewshed-calls.ts';
import { MAX_RADIUS } from './viewshed-r2.ts';

/** Furthest that a viewshed may lie from the area in which it is counted. */
const MAX_AWAY = 65_536;
const MAX_SIDE = 2 * MAX_RADIUS + 1;

/** `tk_exposure_accumulate`. */
export const exposureCall =
  (memory: WasmMemory, ctx: number, params: number): Run =>
  (read): Done => {
    const field = (name: Exclude<keyof typeof EXPOSURE_PARAMS, 'BYTES'>): number =>
      read(EXPOSURE_PARAMS[name]);
    const [cols, rows, first, end] = [field('cols'), field('rows'), field('first'), field('end')];
    if (field('viewCount') > MAX_VIEWS || cols * rows > MAX_TEXELS) {
      return [STATUS.countAboveLimit];
    }
    const targetMm = field('targetMm');
    if (first > end || end > rows || targetMm > MAX_EYE_MM) return [STATUS.badParams];
    const out = { offset: field('out'), bytes: 4 * cols * rows };
    const records = {
      offset: field('views'),
      bytes: field('viewCount') * EXPOSURE_VIEW.BYTES,
    };
    const readParts = [
      records,
      { offset: field('margins'), bytes: MARGIN_BYTES },
      { offset: params, bytes: EXPOSURE_PARAMS.BYTES },
      { offset: ctx, bytes: WORKER_CONTEXT.BYTES },
      REGIONS.tables,
    ];
    if (readParts.some((part) => touch(part, out))) return [STATUS.range];
    const margins = marginsAt(memory, field('margins'));
    if (typeof margins === 'number') return [margins];
    for (const part of [out, records]) {
      if (!isIn(memory, part)) return [STATUS.range];
      if (part.bytes > 0 && part.offset % 4 !== 0) return [STATUS.misaligned];
    }
    const views = exposureViews(memory, read);
    for (const { texels, ...view } of views) {
      const isSide = (cells: number): boolean => cells >= 1 && cells <= MAX_SIDE;
      if (!isSide(view.cols) || !isSide(view.rows)) return [STATUS.countAboveLimit];
      if (abs(view.col) > MAX_AWAY || abs(view.row) > MAX_AWAY) return [STATUS.badParams];
      if (touch(texels, out) || !isIn(memory, texels)) return [STATUS.range];
      if (texels.offset % 4 !== 0) return [STATUS.misaligned];
    }
    let cells = 0;
    for (let row = first; row < end; row += 1) {
      const to = u32At(memory, out.offset + 4 * row * cols, cols);
      to.fill(0);
      for (const view of views) {
        const at = row - view.row;
        if (at < 0 || at >= view.rows) continue;
        const texels = u32At(memory, view.texels.offset + 4 * at * view.cols, view.cols);
        cells += addRowTs({ texels, col: view.col }, targetMm, margins, to);
      }
    }
    return [STATUS.ok, [[COUNTERS.exposureCells, cells]]];
  };
