/**
 * One kernel call as a file (`.kcap`): its parameters, what it read and what it should have written (M2
 * plan 3.9; IMP-04).
 *
 * @remarks
 * Owns: writing, reading and replaying a capture.
 * Does not own: which ranges a call has (`regions.ts`); where files are kept and who may see them (the
 * application, later in M2); the native replay (`crates/kernels-check/tests/replay.rs`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * SECURITY: a file is untrusted. Every size is checked before it is used; a replay writes only to a memory
 * that was made for it.
 *
 * @see docs/formats/kernel-capture-v1.md
 */
import {
  err,
  GRID_TILE_CELLS,
  max,
  min,
  ok,
  sha256TsFactory,
  type Result,
} from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import {
  LAYOUT_HASH,
  LOS_PAIR,
  LOS_PARAMS,
  PARTS,
  VIEWSHED_PARAMS,
  SAMPLE_PARAMS,
  SLOPE_PARAMS,
} from '@miltiadis/domain/layout';
import { i32At, u32At, u8At } from '../memory/views.ts';
import { ABI_VERSION, EXPORT_NAMES, STATUS } from './abi.generated.ts';
import { KERNELS, type KernelName, type KernelSet } from './kernel-set.ts';
import { exposureViews, PARAMS_BYTES, regionsOf, type ReadField, type Region } from './regions.ts';
import { NO_PAGE, pinnedRegions } from './ts/pinned-tiles.ts';
import { REQUIRED_CM } from './ts/viewshed-r2.ts';
import { crc32Ts } from './ts/crc32.ts';
import { inflateTs } from './ts/inflate.ts';
import type { WasmMemory } from './wasm-types.ts';

/** "KCP1". */
const MAGIC = 0x3150_434b;
const VERSION = 1;
const HEADER_BYTES = 64;
const REGION_BYTES = 16;
const TRAILER_BYTES = 36;
/** How a payload is stored. */
const STORED = { raw: 0, deflate: 1 } as const;
/** Shorter ranges are not worth compressing. */
const PACKED_FROM_BYTES = 16_384;
/** A sight line of 30 km crosses fewer tiles of three layers. */
const MAX_REGIONS = 1024;

/** A range with its bytes. */
export interface CapturedRegion extends Region {
  readonly data: Uint8Array;
}

/** One captured call. */
export interface KernelCapture {
  readonly kernel: KernelName;
  /** SHA-256 of the kernel module; zeros when it is not known. */
  readonly moduleSha256: Uint8Array;
  readonly params: number;
  readonly inputs: readonly CapturedRegion[];
  /** Empty when the call was refused. */
  readonly outputs: readonly CapturedRegion[];
}

/** What a replay gave. */
export interface ReplayResult {
  readonly status: number;
  /** Whether the call wrote the bytes of the capture, or was refused as the captured one was. */
  readonly isEqual: boolean;
}

/** SHA-256 of the outputs, one after the other. */
const outputHash = (outputs: readonly Uint8Array[]): Uint8Array => {
  const hash = sha256TsFactory.create();
  for (const data of outputs) hash.update(data);
  return hash.digest();
};

/** The parts of the tables and the tiles that a call for sight lines reads. */
function losTiles(memory: WasmMemory, read: ReadField): Region[] {
  const pairs = i32At(
    memory,
    read(LOS_PARAMS.pairs),
    read(LOS_PARAMS.count) * (LOS_PAIR.BYTES / 4),
  );
  const [cols, rows]: [number[], number[]] = [[], []];
  for (let i = 0; i < pairs.length; i += LOS_PAIR.BYTES / 4) {
    cols.push(pairs[i] ?? 0, pairs[i + 2] ?? 0);
    rows.push(pairs[i + 1] ?? 0, pairs[i + 3] ?? 0);
  }
  if (cols.length === 0) return [];
  const pages = [LOS_PARAMS.groundPage, LOS_PARAMS.surfacePage, LOS_PARAMS.canopyPage].map(read);
  return pinnedRegions(memory, pages, read(LOS_PARAMS.cols), { cols, rows });
}

/** The same for a call that builds a window. */
function windowTiles(memory: WasmMemory, read: ReadField): Region[] {
  const { groundPage, surfacePage, canopyPage, meanPage } = VIEWSHED_PARAMS;
  const span = (first: number, count: number): number[] => [
    read(first),
    read(first) + read(count) - 1,
  ];
  const box = {
    cols: span(VIEWSHED_PARAMS.winCol, VIEWSHED_PARAMS.winCols),
    rows: span(VIEWSHED_PARAMS.winRow, VIEWSHED_PARAMS.winRows),
  };
  const cols = read(VIEWSHED_PARAMS.cols);
  const regions = pinnedRegions(memory, [groundPage, surfacePage, canopyPage].map(read), cols, box);
  const isHighest = (read(VIEWSHED_PARAMS.flags) & 4) !== 0;
  const mean = isHighest ? read(meanPage) : NO_PAGE;
  return [...regions, ...pinnedRegions(memory, [mean], cols, box)];
}

/** The tile of a call for slope bands with a cell more on each side. */
function slopeTiles(memory: WasmMemory, read: ReadField): Region[] {
  const span = (tile: number, cells: number): number[] => [
    max(0, tile * GRID_TILE_CELLS - 1),
    min(cells - 1, (tile + 1) * GRID_TILE_CELLS),
  ];
  const [cols, rows] = [read(SLOPE_PARAMS.cols), read(SLOPE_PARAMS.rows)];
  return pinnedRegions(memory, [read(SLOPE_PARAMS.groundPage)], cols, {
    cols: span(read(SLOPE_PARAMS.tileCol), cols),
    rows: span(read(SLOPE_PARAMS.tileRow), rows),
  });
}

/** The tiles of the cells beside the points of a call. */
function sampleTiles(
  memory: WasmMemory,
  kernel: 'profile' | 'samplePoints',
  read: ReadField,
): Region[] {
  const count = kernel === 'profile' ? 2 : read(SAMPLE_PARAMS.count);
  if (count === 0) return [];
  const points = i32At(memory, read(SAMPLE_PARAMS.points), 2 * count);
  const cellMm = read(SAMPLE_PARAMS.cellMm);
  const size = [read(SAMPLE_PARAMS.cols), read(SAMPLE_PARAMS.rows)];
  const cells: [number[], number[]] = [[], []];
  points.forEach((mm, i) => {
    const cell = divFloor(mm, cellMm);
    const last = (size[i % 2] ?? 1) - 1;
    cells[i % 2]?.push(max(0, min(last, cell - 1)), min(last, cell + 1));
  });
  const { groundPage, surfacePage, canopyPage } = SAMPLE_PARAMS;
  const pages = [groundPage, surfacePage, canopyPage].map(read);
  return pinnedRegions(memory, pages, size[0] ?? 1, { cols: cells[0], rows: cells[1] });
}

/** What a call reads through the page table, or through records of its own. */
function tilesOf(memory: WasmMemory, kernel: KernelName, read: ReadField): Region[] {
  if (kernel === 'losBatch' || kernel === 'losProfile') return losTiles(memory, read);
  if (kernel === 'windowBuild') return windowTiles(memory, read);
  if (kernel === 'slope') return slopeTiles(memory, read);
  if (kernel === 'exposure') return exposureViews(memory, read).map(({ texels }) => texels);
  return kernel === 'profile' || kernel === 'samplePoints' ? sampleTiles(memory, kernel, read) : [];
}

/**
 * Takes the call of `kernel` with the record at `params` out of `memory`. Call it after the call was made
 * right: the outputs are what `memory` holds now, unless `status` says that it was refused.
 */
export function captureCall(
  memory: WasmMemory,
  kernel: KernelName,
  params: number,
  status: number,
  moduleSha256: Uint8Array = new Uint8Array(32),
): KernelCapture {
  const record = u32At(memory, params, PARAMS_BYTES[kernel] / 4);
  const read = (field: number): number => record[field / 4] ?? 0;
  const { inputs, outputs } = regionsOf(kernel, params, read);
  const tiles = status === STATUS.ok ? tilesOf(memory, kernel, read) : [];
  // A record that was refused may name places that do not exist.
  const isInMemory = ({ offset, bytes }: Region): boolean =>
    offset >= 0 && bytes >= 0 && offset + bytes <= memory.buffer.byteLength;
  const copy = (region: Region): CapturedRegion => ({
    ...region,
    data: u8At(memory, region.offset, region.bytes).slice(),
  });
  return {
    kernel,
    moduleSha256,
    params,
    inputs: [...inputs, ...tiles].filter(isInMemory).map(copy),
    outputs: status === STATUS.ok ? outputs.map(copy) : [],
  };
}

/**
 * The bytes of a `.kcap` file. With `deflate`, which gives a raw DEFLATE stream, long ranges are stored
 * compressed.
 */
export function writeCapture(
  capture: KernelCapture,
  deflate?: (bytes: Uint8Array) => Uint8Array,
): Uint8Array {
  const { inputs, outputs } = capture;
  const regions = [...inputs, ...outputs].map(({ offset, data }) => {
    const isPacked = deflate !== undefined && data.length >= PACKED_FROM_BYTES;
    return { offset, length: data.length, isPacked, stored: isPacked ? deflate(data) : data };
  });
  const table = HEADER_BYTES + regions.length * REGION_BYTES;
  const bytes = new Uint8Array(
    regions.reduce((sum, { stored }) => sum + stored.length, table) + TRAILER_BYTES,
  );
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, HEADER_BYTES, true);
  view.setUint32(8, ABI_VERSION, true);
  view.setUint32(12, LAYOUT_HASH, true);
  bytes.set(capture.moduleSha256, 16);
  view.setUint16(48, EXPORT_NAMES.indexOf(KERNELS[capture.kernel]), true);
  view.setUint16(50, regions.length, true);
  view.setUint32(52, capture.params, true);
  let payload = table;
  regions.forEach(({ offset, length, isPacked, stored }, i) => {
    const at = HEADER_BYTES + i * REGION_BYTES;
    view.setUint32(at, offset, true);
    view.setUint32(at + 4, length, true);
    view.setUint32(at + 8, stored.length, true);
    view.setUint16(at + 12, isPacked ? STORED.deflate : STORED.raw, true);
    view.setUint16(at + 14, i < inputs.length ? 0 : 1, true);
    bytes.set(stored, payload);
    payload += stored.length;
  });
  bytes.set(outputHash(outputs.map(({ data }) => data)), payload);
  view.setUint32(payload + 32, crc32Ts(bytes.subarray(0, payload + 32)), true);
  return bytes;
}

/** Reads a `.kcap` file; the error names the first thing that is wrong. */
export function readCapture(
  bytes: Uint8Array,
): Result<KernelCapture, { readonly code: 'kernel.capture'; readonly reason: string }> {
  const refuse = (reason: string): Result<never, { code: 'kernel.capture'; reason: string }> =>
    err({ code: 'kernel.capture', reason });
  if (bytes.length < HEADER_BYTES + TRAILER_BYTES) return refuse('too short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (view.getUint32(0, true) !== MAGIC) return refuse('not a kernel capture');
  if (view.getUint16(4, true) !== VERSION) return refuse('version');
  if (view.getUint32(bytes.length - 4, true) !== crc32Ts(bytes.subarray(0, bytes.length - 4))) {
    return refuse('damaged');
  }
  if (view.getUint32(8, true) !== ABI_VERSION) return refuse('another ABI version');
  if (view.getUint32(12, true) !== LAYOUT_HASH) return refuse('another memory layout');
  const name = EXPORT_NAMES[view.getUint16(48, true)];
  const kernel = (Object.keys(KERNELS) as KernelName[]).find((key) => KERNELS[key] === name);
  const count = view.getUint16(50, true);
  if (kernel === undefined) return refuse('kernel');
  if (count > MAX_REGIONS) return refuse('regions');
  let payload = HEADER_BYTES + count * REGION_BYTES;
  const end = bytes.length - TRAILER_BYTES;
  const inputs: CapturedRegion[] = [];
  const outputs: CapturedRegion[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = HEADER_BYTES + i * REGION_BYTES;
    if (at + REGION_BYTES > end) return refuse('regions');
    const [offset, length] = [view.getUint32(at, true), view.getUint32(at + 4, true)];
    const stored = view.getUint32(at + 8, true);
    const kind = view.getUint16(at + 12, true);
    // No kernel reads or writes more than a block of the pool and the excess of a payload at once.
    if (length > 1024 * 1024 || payload + stored > end) return refuse('regions');
    const from = bytes.subarray(payload, payload + stored);
    const data = kind === STORED.raw && stored === length ? from.slice() : new Uint8Array(length);
    if (
      kind === STORED.deflate ? !inflateTs(from, data) : kind !== STORED.raw || stored !== length
    ) {
      return refuse('payload');
    }
    (view.getUint16(at + 14, true) === 0 ? inputs : outputs).push({ offset, bytes: length, data });
    payload += stored;
  }
  if (payload !== end) return refuse('regions');
  const hash = outputHash(outputs.map(({ data }) => data));
  if (hash.some((byte, i) => byte !== bytes[end + i])) return refuse('hash of the outputs');
  const moduleSha256 = bytes.slice(16, 48);
  return ok({ kernel, moduleSha256, params: view.getUint32(52, true), inputs, outputs });
}

/** The bytes of memory that a replay needs, from offset 0. */
export const captureEnd = ({ inputs, outputs }: KernelCapture): number =>
  [...inputs, ...outputs].reduce<number>(
    (end, { offset, bytes }) => (offset + bytes > end ? offset + bytes : end),
    PARTS.header.offset,
  );

/**
 * Makes the captured call again with `set`, on a memory that holds nothing else of worth. The offsets are
 * those of the capture, so `memory` has at least `captureEnd` bytes.
 */
export function replayCapture(
  capture: KernelCapture,
  memory: WasmMemory,
  set: KernelSet,
  ctx: number,
): ReplayResult {
  for (const { offset, data } of capture.inputs) u8At(memory, offset, data.length).set(data);
  if (capture.kernel === 'viewshedR2' || capture.kernel === 'viewshedR3') {
    // The call leaves cells that it does not own as the building of the window left them.
    for (const { offset, bytes } of capture.outputs) {
      u32At(memory, offset, bytes / 4).fill(REQUIRED_CM.notComputed);
    }
  }
  const status = set[capture.kernel](ctx, capture.params);
  if (capture.outputs.length === 0) return { status, isEqual: status !== STATUS.ok };
  const isEqual =
    status === STATUS.ok &&
    capture.outputs.every(({ offset, data }) =>
      u8At(memory, offset, data.length).every((byte, i) => byte === data[i]),
    );
  return { status, isEqual };
}
