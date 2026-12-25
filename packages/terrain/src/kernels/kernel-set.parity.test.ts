import { abs, max, min } from '@miltiadis/domain';
import {
  CLASSIFY_PARAMS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  COUNTERS,
  FIXED_BYTES,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  PYRAMID_PARAMS,
  SAMPLE_PARAMS,
  SIZES,
  SLOPE_PARAMS,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
  VIEWSHED_PARAMS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { scratchOffset, u32At, u8At, writeRecord } from '../memory/views.ts';
import { builtKernels, putFrame } from '../testing/index.ts';
import { sharedTables } from '../cache/page-table.ts';
import { STATUS } from './abi.generated.ts';
import { wasmKernelSet, type KernelName } from './kernel-set.ts';
import { claimWorkerBlock, instantiateKernels } from './load.ts';
import { NO_TARGET, PARAMS_BYTES } from './regions.ts';
import { tsKernelSet } from './ts/kernel-set.ts';

const NAMES = [
  'tileDecode',
  'tileFilter',
  'pyramidReduce',
  'tileUpsample',
  'losBatch',
  'losProfile',
  'windowBuild',
  'viewshedR2',
  'viewshedR3',
  'classify',
  'slope',
  'profile',
  'samplePoints',
  'exposure',
] as const;
/** The frame that the sight lines cross: four tiles without cells of their own. */
const FRAME = { cols: 700, rows: 600 };
/** Bytes of the pool in which all tiles of the test lie. */
const ARENA = 16 * 1024;

test(
  'on 6,500 calls, many with a wrong parameter, the TypeScript set does and refuses what the module does, with the same bytes and counters',
  // It takes some 3 s; the limit is against a hang, and the time itself is the test budget's.
  { tags: ['determinism', 'slow'], timeout: 30_000 },
  async () => {
    const [left, right] = [createSmallestMemory(), createSmallestMemory()];
    const module = instantiateKernels(await builtKernels(), left);
    const block = claimWorkerBlock(right);
    if (!module.ok || !block.ok) throw new Error('attach');
    const { ctx } = module.value;
    const sets = [wasmKernelSet(module.value), tsKernelSet(right)] as const;
    const ints = seededInts(0x7365_7473);
    const params = scratchOffset(0);
    const slot = (n: number): number => FIXED_BYTES + n * 2048;

    const pages = [left, right].map((memory) => {
      const made = putFrame(memory, { ...FRAME, ground: { fill: 5000, spots: [] }, ranks: [1] });
      const { base } = sharedTables(memory);
      for (let tile = 0; tile < 4; tile += 1) base[made.groundPage + tile] = 4000 + 700 * tile;
      return made;
    })[0];

    const marginsOf = (): number => {
      u32At(left, params + 512, 16).fill(ints.below(5000));
      return params + 512;
    };

    /** A record for one to four pairs, now and then with an end outside the frame. */
    const losRecord = (name: 'losBatch' | 'losProfile'): void => {
      const count = name === 'losProfile' ? 1 : 1 + ints.below(4);
      const [margins, pairs] = [params + 512, params + 256];
      u32At(left, margins, 16).fill(ints.below(5000));
      let steps = 0;
      for (let i = 0; i < count; i += 1) {
        const [ax, ay] = [ints.below(701), ints.below(601)];
        const [bx, by] = [ints.below(700), ints.below(600)];
        steps = max(abs(bx - ax), abs(by - ay));
        writeRecord(left, pairs + i * LOS_PAIR.BYTES, LOS_PAIR, {
          ax,
          ay,
          bx,
          by,
          eyeAMm: ints.below(30_000),
          tgtBMm: ints.below(30_000),
          eyeBMm: ints.below(30_000) - 10_000,
          tgtAMm: ints.below(30_000),
        });
      }
      const outBytes = name === 'losProfile' ? 8 * (steps + 1) : 2 * count * LOS_OUT.BYTES;
      const out = slot(5);
      const call = { ...pages, ...FRAME, count, pairs, margins, out, outBytes };
      writeRecord(left, params, LOS_PARAMS, { ...call, cellMm: 5000, flags: ints.below(4) });
    };

    /** A record for a small window somewhere on the frame, whole or a part of its rows or sectors. */
    const viewRecord = (name: 'windowBuild' | 'viewshedR2' | 'viewshedR3'): void => {
      const radius = 1 + ints.below(7);
      const [obsCol, obsRow] = [ints.below(FRAME.cols), ints.below(FRAME.rows)];
      const [winCol, winRow] = [max(obsCol - radius, 0), max(obsRow - radius, 0)];
      const winCols = min(FRAME.cols, obsCol + radius + 1) - winCol;
      const winRows = min(FRAME.rows, obsRow + radius + 1) - winRow;
      const sectorsPerOctant = 1 + ints.below(3);
      const all = name === 'viewshedR2' ? 8 * sectorsPerOctant : winRows;
      const first = ints.below(3) === 0 ? ints.below(all) : 0;
      writeRecord(left, params, VIEWSHED_PARAMS, {
        ...pages,
        ...FRAME,
        meanPage: pages?.groundPage ?? 0,
        cellMm: 5000,
        flags: ints.below(name === 'viewshedR3' ? 5 : 8),
        targetMm: ints.below(3) === 0 ? NO_TARGET : ints.below(9000),
        margins: marginsOf(),
        obsCol,
        obsRow,
        winCol,
        winRow,
        winCols,
        winRows,
        sectorsPerOctant,
        eyeMm: ints.below(30_000),
        radiusCells: radius,
        innerRadiusCells: ints.below(3) === 0 ? ints.below(radius + 1) : 0,
        limLx: ints.below(2000) - 1000,
        limLy: 1 + ints.below(1000),
        limRx: ints.below(2000) - 1000,
        limRy: -1 - ints.below(1000),
        blk: slot(4) + (ints.below(20) === 0 ? 2 : 0),
        out: slot(5),
        obj: slot(6),
        ranks: slot(7),
        first,
        end: first + ints.below(all - first + 1),
      });
    };

    /** A record for one tile of the frame, or for points on it, now and then one beyond its edge. */
    const surfaceRecord = (name: 'slope' | 'profile' | 'samplePoints'): void => {
      if (name === 'slope') {
        const tileRow = ints.below(2);
        // The frame ends within the first rows of the tile, which keeps the test quick.
        const place = { tileCol: ints.below(2), tileRow, rows: 512 * tileRow + 1 + ints.below(12) };
        const level = { groundPage: pages?.groundPage ?? 0, cols: FRAME.cols, ...place };
        const to = { dst: slot(5), result: slot(4) };
        writeRecord(left, params, SLOPE_PARAMS, {
          ...level,
          cellMm: 1 + ints.below(90_000),
          ...to,
        });
        return;
      }
      const count = 2 + ints.below(2048 / 16 - 2);
      const points = u32At(left, params + 256, 64);
      for (let i = 0; i < 64; i += 1) points[i] = ints.below(5000 * (i % 2 === 0 ? 700 : 600) + 9);
      writeRecord(left, params, SAMPLE_PARAMS, {
        ...pages,
        ...FRAME,
        cellMm: 5000,
        points: params + 256,
        out: slot(5),
        count: name === 'profile' ? count : ints.below(33),
      });
    };

    /** A record for a small area with up to three viewsheds, inside it, over its edge or beside it. */
    const exposureRecord = (): void => {
      const [cols, rows, viewCount] = [1 + ints.below(16), 1 + ints.below(12), ints.below(4)];
      for (let i = 0; i < viewCount; i += 1) {
        const texels = slot(ints.below(4)) + (ints.below(20) === 0 ? 2 : 0);
        const size = { cols: ints.below(15), rows: 1 + ints.below(14) };
        const place = { col: ints.below(24) - 12, row: ints.below(24) - 12 };
        writeRecord(left, params + 256 + i * EXPOSURE_VIEW.BYTES, EXPOSURE_VIEW, {
          texels,
          ...size,
          ...place,
        });
      }
      const first = ints.below(rows);
      writeRecord(left, params, EXPOSURE_PARAMS, {
        views: params + 256,
        viewCount,
        out: slot(5),
        cols,
        rows,
        first,
        end: first + ints.below(rows - first + 1),
        targetMm: ints.below(9000),
        margins: marginsOf(),
      });
    };

    /** The record, every other time with one or two of its words spoiled. */
    const spoiled = (name: KernelName): Uint32Array => {
      const words = u32At(left, params, PARAMS_BYTES[name] / 4);
      for (let i = ints.below(3); i > 0 && ints.below(2) === 0; i -= 1) {
        const strange = [
          0,
          1,
          3,
          255,
          slot(0) + 1,
          slot(5) + 2,
          slot(6),
          0xffff_fff0,
          SIZES.poolBlockBytes + 2,
          0xffff_ffff,
          params,
        ];
        words[ints.below(words.length)] = strange[ints.below(strange.length)] ?? 0;
      }
      return words;
    };

    /** A sound record for a kernel; then every other time one or two of its words are spoiled. */
    const recordOf = (name: KernelName): Uint32Array => {
      if (name === 'losBatch' || name === 'losProfile') {
        losRecord(name);
        return spoiled(name);
      }
      if (name === 'classify') {
        writeRecord(left, params, CLASSIFY_PARAMS, {
          texels: slot(ints.below(4)),
          count: ints.below(512),
          out: slot(5),
          result: slot(6),
          targetMm: ints.below(9000),
          margins: marginsOf(),
        });
        return spoiled(name);
      }
      if (name === 'exposure') {
        exposureRecord();
        return spoiled(name);
      }
      if (name === 'windowBuild' || name === 'viewshedR2' || name === 'viewshedR3') {
        viewRecord(name);
        return spoiled(name);
      }
      if (name === 'slope' || name === 'profile' || name === 'samplePoints') {
        surfaceRecord(name);
        return spoiled(name);
      }
      const cellBytes = 1 + ints.below(2);
      const cols = 2 * (1 + ints.below(8));
      const bytes = cols * cols * cellBytes;
      const base = (): number => (cellBytes === 2 ? ints.below(9000) - 1000 : ints.below(256));
      const source = (): number => (ints.below(5) === 0 ? 0 : slot(ints.below(4)));
      if (name === 'tileDecode' || name === 'tileFilter') {
        const at = {
          src: slot(0),
          srcBytes: bytes,
          dst: slot(5),
          dstBytes: bytes,
          staging: slot(6),
        };
        const codec = ints.below(cellBytes + 1);
        writeRecord(left, params, TILE_CODEC_PARAMS, { ...at, cols, cellBytes, codec });
      } else if (name === 'pyramidReduce') {
        const rule = cellBytes === 1 ? 1 : ints.below(2);
        const four = { swSrc: source(), seSrc: source(), nwSrc: source(), neSrc: source() };
        const bases = { swBase: base(), seBase: base(), nwShift: ints.below(5), neBase: base() };
        const to = { dst: slot(5), result: slot(6) };
        writeRecord(left, params, PYRAMID_PARAMS, {
          ...to,
          cols,
          cellBytes,
          rule,
          ...four,
          ...bases,
        });
      } else {
        const place = {
          steps: 1 + ints.below(3),
          col0: ints.below(cols),
          row0: ints.below(cols),
          lastCol: ints.below(2 * cols),
          lastRow: ints.below(2 * cols),
        };
        const four = { swSrc: source(), seSrc: source(), nwSrc: source(), neShift: 255 };
        const bases = { swBase: base(), seBase: base(), nwBase: base() };
        const to = { dst: slot(5), result: slot(6), cols, cellBytes };
        writeRecord(left, params, UPSAMPLE_PARAMS, { ...to, ...place, ...four, ...bases });
      }
      return spoiled(name);
    };

    const seen = new Map<string, number>();
    for (let run = 0; run < 6500; run += 1) {
      const name = NAMES[run % NAMES.length] ?? 'tileDecode';
      const arena = u8At(left, FIXED_BYTES, ARENA);
      if (run % 40 === 0) for (let i = 0; i < ARENA; i += 1) arena[i] = ints.below(256);
      recordOf(name);
      u8At(right, params, 1024).set(u8At(left, params, 1024));
      u8At(right, FIXED_BYTES, ARENA).set(arena);
      const [wasm, ts] = [sets[0][name](ctx, params), sets[1][name](ctx, params)];
      const record = [...u32At(left, params, PARAMS_BYTES[name] / 4)].join();
      // Which of several faults is named first is not part of the bargain; damaged data is told apart.
      const kind = (status: number): string =>
        status === STATUS.ok ? 'done' : status === STATUS.corrupt ? 'corrupt' : 'refused';
      expect(kind(ts), `${name} ${record}: ${String(ts)}, ${String(wasm)}`).toBe(kind(wasm));
      seen.set(`${name} ${String(wasm)}`, (seen.get(`${name} ${String(wasm)}`) ?? 0) + 1);
      if (wasm === STATUS.ok) {
        // The kernel's staging, which follows the tile, is its own affair.
        const end = name === 'tileDecode' ? slot(6) - FIXED_BYTES : ARENA;
        const [mine, its] = [right, left].map((memory) => u32At(memory, FIXED_BYTES, end / 4));
        let same = true;
        for (let i = 0; i < end / 4; i += 1) same &&= mine?.[i] === its?.[i];
        expect(same, `${name} ${record}`).toBe(true);
      }
      const counters = [left, right].map((memory) =>
        u32At(memory, ctx + WORKER_CONTEXT.counters, 48).join(),
      );
      expect(counters[1]).toBe(counters[0]);
    }
    // Each kernel worked often and was refused often, for more than one reason.
    for (const name of NAMES) {
      const statuses = [...seen.keys()].filter((key) => key.startsWith(name));
      expect(seen.get(`${name} 0`), name).toBeGreaterThan(150);
      expect(statuses.length, name).toBeGreaterThan(3);
    }
    expect(module.value.counters[COUNTERS.pyramidCells]).toBeGreaterThan(0);
  },
);
