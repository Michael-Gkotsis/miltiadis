import { fromHex } from '@miltiadis/domain';
import { FIXED_BYTES, SIZES, TILE_CODEC_PARAMS, WORKER_CONTEXT } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { createSmallestMemory } from '../../memory/create-memory.ts';
import { scratchOffset, u32At, u8At } from '../../memory/views.ts';
import { builtKernels } from '../../testing/index.ts';
import { STATUS } from '../abi.generated.ts';
import { instantiateKernels } from '../load.ts';
import { crc32Ts } from './crc32.ts';
import type { TileCells } from './predictor.ts';
import { decodeTileTs, filterTileTs } from './tile-codec.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/tile-codec.json`, written by Python's zlib. */
    katTileCodecText: string;
  }
}

interface Vectors {
  readonly cases: readonly {
    readonly name: string;
    readonly codec: number;
    readonly cellBytes: 1 | 2;
    readonly cols: number;
    readonly tileBytes: number;
    readonly tileCrc: number;
    readonly payloadHex: string;
  }[];
  readonly refused: readonly { readonly name: string; readonly payloadHex: string }[];
}

const bytesOfHex = (hex: string): Uint8Array => {
  const bytes = fromHex(hex);
  if (!bytes.ok) throw bytes.error;
  return bytes.value;
};

const bytesOf = (cells: TileCells): Uint8Array =>
  new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);

/** A byte that must still stand around a tile after a call. */
const FENCE = 0x5a;
const FENCE_BYTES = 64;

/** The kernel on one worker: source and staging in its scratch, the tile in the pool between fences. */
async function kernel() {
  const memory = createSmallestMemory();
  const attached = instantiateKernels(await builtKernels(), memory);
  if (!attached.ok) throw new Error(attached.error.code);
  const { ctx, exports, counters } = attached.value;
  const scratch = scratchOffset(attached.value.workerIndex);
  const params = scratch;
  const src = scratch + 1024;
  const staging = src + SIZES.poolBlockBytes + 4096;
  const dst = FIXED_BYTES + FENCE_BYTES;
  const call = (
    run: (ctx: number, params: number) => number,
    input: Uint8Array,
    out: { bytes: number; cols: number; cellBytes: number; codec: number; crc?: number },
  ): { status: number; tile: Uint8Array; fenced: boolean } => {
    const fences = [dst - FENCE_BYTES, dst + out.bytes].map((at) =>
      u8At(memory, at, FENCE_BYTES).fill(FENCE),
    );
    u8At(memory, src, input.length).set(input);
    const words = u32At(memory, params, TILE_CODEC_PARAMS.BYTES / 4).fill(0);
    const set = (field: number, value: number): void => {
      words[field / 4] = value;
    };
    set(TILE_CODEC_PARAMS.src, src);
    set(TILE_CODEC_PARAMS.srcBytes, input.length);
    set(TILE_CODEC_PARAMS.dst, dst);
    set(TILE_CODEC_PARAMS.dstBytes, out.bytes);
    set(TILE_CODEC_PARAMS.staging, staging);
    set(TILE_CODEC_PARAMS.cols, out.cols);
    set(TILE_CODEC_PARAMS.cellBytes, out.cellBytes);
    set(TILE_CODEC_PARAMS.codec, out.codec);
    set(TILE_CODEC_PARAMS.checkCrc, out.crc === undefined ? 0 : 1);
    set(TILE_CODEC_PARAMS.crc, out.crc ?? 0);
    const status = run(ctx, params) >>> 0;
    expect(u32At(memory, ctx + WORKER_CONTEXT.lastError, 1)[0]).toBe(status);
    return {
      status,
      tile: u8At(memory, dst, out.bytes).slice(),
      fenced: fences.every((fence) => fence.every((byte) => byte === FENCE)),
    };
  };
  const crc32 = (bytes: Uint8Array): number => {
    u8At(memory, src, bytes.length).set(bytes);
    return exports.tk_crc32(ctx, src, bytes.length) >>> 0;
  };
  const decode = (at: number, record: number): number => exports.tk_tile_decode(at, record);
  const filter = (at: number, record: number): number => exports.tk_tile_filter(at, record);
  return { call, crc32, counters, decode, filter };
}

test(
  'tk_tile_decode and its twin give the tiles that zlib packed, and refuse what zlib refuses',
  { tags: ['hot:formats'] },
  async () => {
    const k = await kernel();
    const { cases, refused } = JSON.parse(inject('katTileCodecText')) as Vectors;
    const digits = Uint8Array.from('123456789', (digit) => digit.charCodeAt(0));
    expect.soft(k.crc32(digits).toString(16)).toBe('cbf43926');
    expect.soft(crc32Ts(digits).toString(16)).toBe('cbf43926');
    for (const { name, codec, cellBytes, cols, tileBytes, tileCrc, payloadHex } of cases) {
      const payload = bytesOfHex(payloadHex);
      const out = { bytes: tileBytes, cols, cellBytes, codec };
      const wasm = k.call(k.decode, payload, { ...out, crc: tileCrc });
      expect.soft(wasm, name).toMatchObject({ status: STATUS.ok, fenced: true });
      const wrong = k.call(k.decode, payload, { ...out, crc: tileCrc ^ 1 });
      expect.soft(wrong.status, `${name}: another CRC`).toBe(STATUS.corrupt);
      const cells = cellBytes === 2 ? new Uint16Array(tileBytes / 2) : new Uint8Array(tileBytes);
      expect.soft(decodeTileTs(payload, codec, cells, cols), name).toBe(true);
      expect.soft(crc32Ts(bytesOf(cells)), name).toBe(tileCrc);
    }
    for (const { name, payloadHex } of refused) {
      const payload = bytesOfHex(payloadHex);
      const out = { bytes: 5, cols: 5, cellBytes: 1, codec: 0x10 };
      expect.soft(k.call(k.decode, payload, out).status, name).toBe(STATUS.corrupt);
      expect.soft(decodeTileTs(payload, 0x10, new Uint8Array(5), 5), name).toBe(false);
    }
  },
);

test(
  'on 100 random tiles and 1,000 damaged payloads the kernel and its twin agree and nothing is written past the tile',
  { tags: ['hot:formats', 'slow'] },
  async () => {
    const k = await kernel();
    const ints = seededInts(0x5eed0027);
    for (let run = 0; run < 100; run += 1) {
      const cellBytes = run % 2 === 0 ? 2 : 1;
      const cols = 1 + ints.below(70);
      const count = cols * (1 + ints.below(40));
      const cells = cellBytes === 2 ? new Uint16Array(count) : new Uint8Array(count);
      for (let i = 0; i < count; i += 1) cells[i] = ints.nextU32();
      const predictor = ints.below(cellBytes + 1);
      const out = { bytes: cells.byteLength, cols, cellBytes, codec: predictor };
      const filtered = k.call(k.filter, bytesOf(cells), out);
      expect
        .soft(filtered, `run ${String(run)}`)
        .toMatchObject({ status: STATUS.ok, fenced: true });
      expect.soft(filterTileTs(cells, predictor, cols)).toEqual(filtered.tile);
      expect.soft(k.call(k.decode, filtered.tile, out).tile).toEqual(bytesOf(cells));
      const back = cells.slice().fill(0);
      expect.soft(decodeTileTs(filtered.tile, predictor, back, cols)).toBe(true);
      expect.soft(back).toEqual(cells);
    }

    const { cases } = JSON.parse(inject('katTileCodecText')) as Vectors;
    const packed = cases.filter(({ payloadHex }) => payloadHex.length < 2000);
    let refused = 0;
    for (let run = 0; run < 1000; run += 1) {
      const from = packed[ints.below(packed.length)];
      if (from === undefined) throw new Error('no case');
      const { codec, cellBytes, cols, tileBytes } = from;
      let payload = bytesOfHex(from.payloadHex);
      if (run % 4 === 0) payload = payload.map(() => ints.below(256));
      else if (run % 4 === 1) payload = payload.subarray(0, ints.below(payload.length));
      else payload[ints.below(payload.length)] = ints.below(256);
      const wasm = k.call(k.decode, payload, { bytes: tileBytes, cols, cellBytes, codec });
      const cells = cellBytes === 2 ? new Uint16Array(tileBytes / 2) : new Uint8Array(tileBytes);
      const isRead = decodeTileTs(payload, codec, cells, cols);
      expect.soft(wasm.fenced, `run ${String(run)}`).toBe(true);
      expect.soft(wasm.status, `run ${String(run)}`).toBe(isRead ? STATUS.ok : STATUS.corrupt);
      if (isRead) expect.soft(wasm.tile).toEqual(bytesOf(cells));
      else refused += 1;
    }
    expect(refused).toBeGreaterThan(500);
  },
);

test(
  'a call with parameters that contradict each other is refused before a byte is written',
  { tags: ['security'] },
  async () => {
    const k = await kernel();
    const good = { bytes: 80, cols: 10, cellBytes: 2, codec: 1 };
    const status = (change: object, length = 80): number =>
      k.call(k.decode, new Uint8Array(length), { ...good, ...change }).status;
    expect(status({})).toBe(STATUS.ok);
    expect.soft(status({ codec: 3 }), 'no such predictor').toBe(STATUS.badParams);
    expect.soft(status({ codec: 0x20 }), 'Zstandard, reserved').toBe(STATUS.badParams);
    expect.soft(status({ codec: 2, cellBytes: 1 }), 'split bytes').toBe(STATUS.badParams);
    expect.soft(status({ cols: 0 }), 'no columns').toBe(STATUS.badParams);
    expect.soft(status({ cols: 7 }), 'part of a row').toBe(STATUS.badParams);
    expect.soft(status({ cellBytes: 4 }), 'cells of 32 bits').toBe(STATUS.badParams);
    expect.soft(status({}, 79), 'plain and too short').toBe(STATUS.corrupt);
    expect
      .soft(status({ bytes: SIZES.poolBlockBytes + 20 }), 'larger than a slot')
      .toBe(STATUS.countAboveLimit);
    expect.soft(k.counters.length).toBe(48);
  },
);
