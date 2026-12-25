/**
 * The TypeScript kernels as a `KernelSet` on the shared memory: the set that runs when the module cannot
 * (M2 plan 4.17; IMP-01).
 *
 * @remarks
 * Owns: `tsKernelSet`: reading the records, the same refusals as `crates/kernels-wasm/src/exports.rs`, the
 * counters and `lastError`.
 * Does not own: the kernels, which take arrays (the other files of this folder).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * DETERMINISM: bytes and counters equal those of the module, and it refuses the same calls; of several
 * faults it may name another one first. Test: `kernel-set.parity.test.ts`.
 * After a status other than 0 the output is not defined, as with the module.
 */
import {
  COUNTERS,
  PARTS,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  SIZES,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { PAYLOAD_EXCESS_BYTES } from '../../gridstore/format.ts';
import { u16At, u32At, u8At, writeRecord } from '../../memory/views.ts';
import { ABI_VERSION, STATUS } from '../abi.generated.ts';
import type { KernelName, KernelSet } from '../kernel-set.ts';
import { PARAMS_BYTES, regionsOf, type ReadField, type Region } from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import { crc32Ts } from './crc32.ts';
import { exposureCall } from './exposure-call.ts';
import { losBatchCall, losProfileCall } from './los-calls.ts';
import type { TileCells } from './predictor.ts';
import { PYRAMID_RULE, reduceTilesTs, type ChildTile, type ReducedTile } from './pyramid.ts';
import type { Run } from './run.ts';
import { MAX_BASE, MAX_SHIFT, MIN_BASE } from './tile-cursor.ts';
import { decodeTileTs, filterTileTs, isCodecOf, PREDICTOR } from './tile-codec.ts';
import { profileCall, samplePointsCall, slopeCall } from './surface-calls.ts';
import { classifyCall, viewshedR2Call, viewshedR3Call, windowBuildCall } from './viewshed-calls.ts';
import { upsampleTileTs, type UpsampleSource } from './upsample.ts';

/** The shift that says a source has no value at all. */
const NO_VALUE_SHIFT = 255;
const MAX_STEPS = 8;

const isHeight = (base: number, shift: number): boolean =>
  base >= MIN_BASE && base <= MAX_BASE && shift <= MAX_SHIFT;

/** The TypeScript kernels on `memory`. */
export function tsKernelSet(memory: WasmMemory): KernelSet {
  const memoryBytes = memory.buffer.byteLength;
  const cellsAt = (offset: number, count: number, cellBytes: number): TileCells =>
    cellBytes === 2 ? u16At(memory, offset, count) : u8At(memory, offset, count);

  /** The status of a range as `mem.rs` gives it. */
  const checkRange = ({ offset, bytes }: Region, align: number): number => {
    if (offset < PARTS.header.offset || offset + bytes > memoryBytes) return STATUS.range;
    return offset % align === 0 ? STATUS.ok : STATUS.misaligned;
  };
  /** The first refusal of the call's ranges, after those that the kernel itself finds in its numbers. */
  const checkRegions = (
    kernel: KernelName,
    ctx: number,
    params: number,
    read: ReadField,
    more: readonly Region[],
    align: number,
  ): number => {
    const { inputs, outputs } = regionsOf(kernel, params, read);
    const [record, ...tiles] = inputs;
    const context = { offset: ctx, bytes: WORKER_CONTEXT.BYTES };
    // Sources may be the same tile, which is only read; nothing else may touch.
    const isApart = (a: Region, b: Region): boolean =>
      a.bytes === 0 ||
      b.bytes === 0 ||
      a.offset >= b.offset + b.bytes ||
      b.offset >= a.offset + a.bytes;
    const written = [...outputs, ...more];
    const areApart =
      written.every(
        (out, i) =>
          written.slice(i + 1).every((other) => isApart(out, other)) &&
          [...inputs, context].every((other) => isApart(out, other)),
      ) &&
      tiles.every(
        (tile) => isApart(tile, context) && (record === undefined || isApart(tile, record)),
      ) &&
      (record === undefined || isApart(record, context));
    if (!areApart) return STATUS.range;
    for (const region of [...tiles, ...written]) {
      const isResult = region === outputs[1];
      const status = checkRange(region, isResult ? 4 : align);
      if (status !== STATUS.ok) return status;
    }
    return STATUS.ok;
  };
  const codec =
    (kernel: 'tileDecode' | 'tileFilter', ctx: number, params: number): Run =>
    (read) => {
      const field = (name: Exclude<keyof typeof TILE_CODEC_PARAMS, 'BYTES'>): number =>
        read(TILE_CODEC_PARAMS[name]);
      const [srcBytes, dstBytes] = [field('srcBytes'), field('dstBytes')];
      const [cols, cellBytes, code] = [field('cols'), field('cellBytes'), field('codec')];
      if (
        srcBytes > SIZES.poolBlockBytes + PAYLOAD_EXCESS_BYTES ||
        dstBytes > SIZES.poolBlockBytes
      ) {
        return [STATUS.countAboveLimit];
      }
      const row = cols * cellBytes;
      if ((cellBytes !== 1 && cellBytes !== 2) || !isCodecOf(code, cellBytes)) {
        return [STATUS.badParams];
      }
      if (row === 0 || dstBytes % row !== 0) return [STATUS.badParams];
      const usesStaging = kernel === 'tileDecode' && (code & 15) === PREDICTOR.gradientSplit;
      const staging = usesStaging ? [{ offset: field('staging'), bytes: dstBytes }] : [];
      const placed = checkRegions(kernel, ctx, params, read, staging, 1);
      if (placed !== STATUS.ok) return [placed];
      const count = dstBytes / cellBytes;
      if (kernel === 'tileFilter') {
        if (srcBytes !== dstBytes || code >> 4 !== 0) return [STATUS.badParams];
        if (cellBytes === 2 && code !== 0 && field('src') % 2 !== 0) return [STATUS.misaligned];
        const cells =
          code === 0
            ? u8At(memory, field('src'), srcBytes)
            : cellsAt(field('src'), count, cellBytes);
        u8At(memory, field('dst'), dstBytes).set(filterTileTs(cells, code, cols));
        return [STATUS.ok];
      }
      const isPlain = (code & 15) === PREDICTOR.none;
      if (cellBytes === 2 && !isPlain && field('dst') % 2 !== 0) return [STATUS.misaligned];
      const cells = isPlain
        ? u8At(memory, field('dst'), dstBytes)
        : cellsAt(field('dst'), count, cellBytes);
      if (!decodeTileTs(u8At(memory, field('src'), srcBytes), code, cells, cols)) {
        return [STATUS.corrupt];
      }
      if (field('checkCrc') === 1) {
        const found = crc32Ts(u8At(memory, field('dst'), dstBytes));
        if (found !== field('crc')) return [STATUS.corrupt];
      }
      return [
        STATUS.ok,
        [
          [COUNTERS.tilesDecoded, 1],
          [COUNTERS.decodeBytesIn, srcBytes],
          [COUNTERS.decodeBytesOut, dstBytes],
        ],
      ];
    };

  /** The four sources of a record as offset, base and shift. */
  const sourcesOf = (
    read: ReadField,
    record: typeof PYRAMID_PARAMS | typeof UPSAMPLE_PARAMS,
  ): { src: number; base: number; shift: number }[] =>
    [record.swSrc, record.seSrc, record.nwSrc, record.neSrc].map((at) => ({
      src: read(at),
      base: read(at + 4) | 0,
      shift: read(at + 8),
    }));
  /** A source with cells. Those of one byte are taken as they are, whatever the record says of base and shift. */
  const tileOf = (
    src: number,
    base: number,
    shift: number,
    count: number,
    cellBytes: number,
  ): ChildTile => {
    const cells = cellsAt(src, count, cellBytes);
    return cellBytes === 2 ? { cells, base, shift } : { cells, base: 0, shift: 0 };
  };
  const writeResult = (offset: number, made: ReducedTile): void => {
    writeRecord(memory, offset, PYRAMID_RESULT, { ...made });
  };

  const reduce =
    (ctx: number, params: number): Run =>
    (read) => {
      const [cols, cellBytes, rule] = [
        read(PYRAMID_PARAMS.cols),
        read(PYRAMID_PARAMS.cellBytes),
        read(PYRAMID_PARAMS.rule),
      ];
      const isRule = rule === PYRAMID_RULE.max || (rule === PYRAMID_RULE.mean && cellBytes === 2);
      if ((cellBytes !== 1 && cellBytes !== 2) || !isRule || cols === 0 || cols % 2 !== 0) {
        return [STATUS.badParams];
      }
      if (cols * cols * cellBytes > SIZES.poolBlockBytes) return [STATUS.countAboveLimit];
      const sources = sourcesOf(read, PYRAMID_PARAMS);
      if (sources.some(({ src, base, shift }) => src !== 0 && !isHeight(base, shift))) {
        return [STATUS.badParams];
      }
      const placed = checkRegions('pyramidReduce', ctx, params, read, [], cellBytes);
      if (placed !== STATUS.ok) return [placed];
      const cells = cols * cols;
      const children = sources.map(({ src, base, shift }): ChildTile | null => {
        if (src === 0) return null;
        return tileOf(src, base, shift, cells, cellBytes);
      });
      const out = cellsAt(read(PYRAMID_PARAMS.dst), cells, cellBytes);
      writeResult(read(PYRAMID_PARAMS.result), reduceTilesTs(children, cols, rule, out));
      return [STATUS.ok, [[COUNTERS.pyramidCells, cells]]];
    };

  const upsample =
    (ctx: number, params: number): Run =>
    (read) => {
      const field = (name: Exclude<keyof typeof UPSAMPLE_PARAMS, 'BYTES'>): number =>
        read(UPSAMPLE_PARAMS[name]);
      const [cols, cellBytes, steps] = [field('cols'), field('cellBytes'), field('steps')];
      const isShape = (cellBytes === 1 || cellBytes === 2) && cols !== 0;
      if (!isShape || steps < 1 || steps > MAX_STEPS) return [STATUS.badParams];
      if (cols * cols * cellBytes > SIZES.poolBlockBytes) return [STATUS.countAboveLimit];
      const place = {
        cols,
        steps,
        col0: field('col0'),
        row0: field('row0'),
        lastCol: field('lastCol'),
        lastRow: field('lastRow'),
      };
      const furthest = (2 * cols) << steps;
      if (place.lastCol >= 2 * cols || place.lastRow >= 2 * cols) return [STATUS.badParams];
      if (place.col0 > furthest || place.row0 > furthest) return [STATUS.badParams];
      const sources = sourcesOf(read, UPSAMPLE_PARAMS);
      const isSource = ({ src, base, shift }: (typeof sources)[number]): boolean =>
        (src === 0 && shift === NO_VALUE_SHIFT) ||
        (cellBytes === 1 ? base >= 0 && base <= 255 && shift === 0 : isHeight(base, shift));
      if (!sources.every(isSource)) return [STATUS.badParams];
      const placed = checkRegions('tileUpsample', ctx, params, read, [], cellBytes);
      if (placed !== STATUS.ok) return [placed];
      const cells = cols * cols;
      const from = sources.map(({ src, base, shift }): UpsampleSource => {
        if (src !== 0) return tileOf(src, base, shift, cells, cellBytes);
        return shift === NO_VALUE_SHIFT ? null : { constant: base };
      });
      writeResult(
        field('result'),
        upsampleTileTs(from, place, cellsAt(field('dst'), cells, cellBytes)),
      );
      return [STATUS.ok, [[COUNTERS.virtualTiles, 1]]];
    };

  /** Runs a kernel as an export does: checked record, status in `lastError`, counters. */
  const call =
    (kernel: KernelName, runOf: (ctx: number, params: number) => Run) =>
    (ctx: number, params: number): number => {
      if (checkRange({ offset: ctx, bytes: WORKER_CONTEXT.BYTES }, 4) !== STATUS.ok) {
        return STATUS.range;
      }
      const context = u32At(memory, ctx, WORKER_CONTEXT.reserved / 4);
      const finish = (status: number): number => {
        context[WORKER_CONTEXT.lastError / 4] = status;
        return status;
      };
      const placed = checkRange({ offset: params, bytes: PARAMS_BYTES[kernel] }, 4);
      if (placed !== STATUS.ok) return finish(placed);
      // A copy, so that a later change of the memory cannot change a checked value.
      const record = u32At(memory, params, PARAMS_BYTES[kernel] / 4).slice();
      const [status, counts = []] = runOf(ctx, params)((field) => record[field / 4] ?? 0);
      for (const [slot, n] of counts) {
        const at = WORKER_CONTEXT.counters / 4 + slot;
        context[at] = (context[at] ?? 0) + n;
      }
      return finish(status);
    };

  return {
    id: 'ts',
    abiVersion: ABI_VERSION,
    tileDecode: call('tileDecode', (ctx, params) => codec('tileDecode', ctx, params)),
    tileFilter: call('tileFilter', (ctx, params) => codec('tileFilter', ctx, params)),
    pyramidReduce: call('pyramidReduce', reduce),
    tileUpsample: call('tileUpsample', upsample),
    losBatch: call('losBatch', (ctx, params) => losBatchCall(memory, ctx, params)),
    losProfile: call('losProfile', (ctx, params) => losProfileCall(memory, ctx, params)),
    windowBuild: call('windowBuild', (ctx, params) => windowBuildCall(memory, ctx, params)),
    viewshedR2: call('viewshedR2', (ctx, params) => viewshedR2Call(memory, ctx, params)),
    viewshedR3: call('viewshedR3', (ctx, params) => viewshedR3Call(memory, ctx, params)),
    classify: call('classify', (ctx, params) => classifyCall(memory, ctx, params)),
    slope: call('slope', (ctx, params) => slopeCall(memory, ctx, params)),
    profile: call('profile', (ctx, params) => profileCall(memory, ctx, params)),
    samplePoints: call('samplePoints', (ctx, params) => samplePointsCall(memory, ctx, params)),
    exposure: call('exposure', (ctx, params) => exposureCall(memory, ctx, params)),
  };
}
