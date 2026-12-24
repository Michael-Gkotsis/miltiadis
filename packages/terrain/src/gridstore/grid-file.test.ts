import {
  gridFrameOf,
  createSha256,
  type DataError,
  type GridFrame,
  type Result,
} from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { crc32Ts } from '../kernels/ts/crc32.ts';
import type { TileCells } from '../kernels/ts/predictor.ts';
import { decodeTileTs, filterTileTs } from '../kernels/ts/tile-codec.ts';
import {
  ENTRY_AT,
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  HEADER_AT,
  TILE_FLAG,
  tileKey,
} from './format.ts';
import { parseGridHeader, parseGridIndex } from './reader.ts';
import { createGridWriter, type PackedCells } from './writer.ts';

/** 1,030 by 1,030 cells of 1 m: nine tiles, then four, then one, though the file holds only some. */
const FRAME: GridFrame = {
  ...gridFrameOf(
    {
      utmZone: 34,
      hemisphere: 'N',
      originEastingM: 740_000,
      originNorthingM: 4_260_000,
      widthM: 1030,
      heightM: 1030,
    } as Parameters<typeof gridFrameOf>[0],
    1000,
  ),
};

const CELLS = 512 * 512;
const ramp = Uint16Array.from({ length: CELLS }, (_, i) => 5000 + (i % 512) * 3);
const holed = ramp.map((q, i) => (i % 1000 === 7 ? 0xffff : q));
const flat = new Uint16Array(CELLS).fill(1234);
const empty = new Uint16Array(CELLS).fill(0xffff);
const TILES: readonly { key: number; flags: number; cells: TileCells }[] = [
  { key: tileKey(0, 0, 0), flags: 0, cells: ramp },
  { key: tileKey(0, 0, 4), flags: TILE_FLAG.mixedSources, cells: holed },
  { key: tileKey(0, 1, 3), flags: 0, cells: flat },
  { key: tileKey(1, 2, 0), flags: TILE_FLAG.filledFromBase, cells: empty },
];

/** Raw DEFLATE that packs runs of one byte only: enough here, where no compressor may be imported. */
function deflateRuns(bytes: Uint8Array): Uint8Array {
  const out: number[] = [];
  let bits = 0b011; // The last block, with the fixed codes.
  let held = 3;
  const put = (code: number, length: number): void => {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      bits |= ((code >> bit) & 1) << held;
      held += 1;
      if (held === 8) {
        out.push(bits);
        bits = 0;
        held = 0;
      }
    }
  };
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    if (byte < 144) put(0x30 + byte, 8);
    else put(0x190 + byte - 144, 9);
    let run = 0;
    while (run < 258 && bytes[i + 1 + run] === byte) run += 1;
    if (run === 258) {
      put(0b1100_0101, 8); // Length 258.
      put(0, 5); // Distance 1.
      i += 258;
    }
  }
  put(0, 7);
  out.push(bits);
  return Uint8Array.from(out);
}

/** The file of `TILES`, packed with `predictor` or not at all. */
function fileOf(predictor: number | null) {
  const spec = {
    layer: 'elevation',
    frame: FRAME,
    planes: ['value', 'max'],
    tileCount: 4,
  } as const;
  const writer = createGridWriter(spec, createSha256());
  const payloads: Uint8Array[] = [];
  for (const { key, flags, cells } of TILES) {
    let packed: PackedCells | null = null;
    if (predictor !== null) {
      packed = { predictor, deflated: deflateRuns(filterTileTs(cells, predictor, 512)) };
    }
    payloads.push(writer.add({ key, flags, shift: 1, sourceIx: 2, base: -300, cells }, packed));
  }
  const { head, contentHash, fileBytes } = writer.finish();
  const file = new Uint8Array(fileBytes);
  file.set(head);
  let at = writer.headBytes;
  for (const payload of payloads) {
    file.set(payload, at);
    at += payload.length;
  }
  return { file, contentHash };
}

const read = (file: Uint8Array, fileBytes = file.length) => {
  const header = parseGridHeader(file, fileBytes);
  if (!header.ok) return header;
  const index = parseGridIndex(
    header.value,
    file.subarray(GRID_HEADER_BYTES, header.value.dataOffset),
  );
  return index.ok
    ? { ok: true as const, value: { header: header.value, index: index.value } }
    : index;
};

test(
  'a file reads back to the tiles that were written, and its content hash does not depend on the compression',
  { tags: ['format', 'slow'] },
  () => {
    const packed = fileOf(2);
    const plain = fileOf(null);
    expect(packed.file.length).toBeLessThan(plain.file.length / 2);
    expect(packed.contentHash).toBe(plain.contentHash);
    // A known answer, from Python's hashlib: another value is another format, which is a decision (M2 plan 3.4).
    expect(packed.contentHash).toBe(
      '0cf8f22f77139e126824539deb981b13b2f7fc51f088622c27bb6aeb78499a4c',
    );

    for (const { file, contentHash } of [packed, plain]) {
      const result = read(file);
      if (!result.ok) throw result.error;
      const { header, index } = result.value;
      expect(header).toMatchObject({ layer: 'elevation', planeMask: 3, frame: FRAME, contentHash });
      expect([...index.keys]).toEqual(TILES.map(({ key }) => key));
      expect([...index.flags]).toEqual([0, 6, 1, 11]);
      expect([...index.minQs]).toEqual([5000, 5000, 1234, 0xffff]);
      expect([...index.maxQs]).toEqual([6533, 6533, 1234, 0xffff]);
      expect([...index.bases]).toEqual([-300, -300, -300, -300]);
      for (const i of [0, 1]) {
        const at = header.dataOffset + (index.payloadOffsets[i] ?? 0);
        const cells = new Uint16Array(CELLS);
        const payload = file.subarray(at, at + (index.payloadBytes[i] ?? 0));
        expect(decodeTileTs(payload, index.codecs[i] ?? 0, cells, 512)).toBe(true);
        expect(crc32Ts(new Uint8Array(cells.buffer))).toBe(index.crcs[i]);
        expect(cells).toEqual(TILES[i]?.cells);
      }
    }
  },
);

test(
  'a damaged or hostile grid file is refused with the field at fault',
  { tags: ['security', 'slow'] },
  () => {
    const { file } = fileOf(2);
    const fault = (result: Result<unknown, DataError>): string =>
      result.ok ? 'read' : `${result.error.code} ${String(result.error.field)}`;
    /** The file after `change`, with a CRC that fits when `seal` says so. */
    const after = (change: (view: DataView) => void, seal = true): string => {
      const copy = file.slice();
      const view = new DataView(copy.buffer);
      change(view);
      if (seal) view.setUint32(HEADER_AT.crc, crc32Ts(copy.subarray(0, HEADER_AT.crc)), true);
      return fault(read(copy));
    };
    expect(after(() => undefined)).toBe('read');

    const header: [string, (view: DataView) => void, boolean?][] = [
      [
        'magic',
        (v) => {
          v.setUint8(0, 0);
        },
      ],
      [
        'crc',
        (v) => {
          v.setUint8(HEADER_AT.contentHash, 1);
        },
        false,
      ],
      [
        'headerBytes',
        (v) => {
          v.setUint16(HEADER_AT.headerBytes, 192, true);
        },
      ],
      [
        'reserved',
        (v) => {
          v.setUint8(HEADER_AT.reserved, 1);
        },
      ],
      [
        'layerKind',
        (v) => {
          v.setUint8(HEADER_AT.layerKind, 4);
        },
      ],
      [
        'cellBytes',
        (v) => {
          v.setUint8(HEADER_AT.cellBytes, 1);
        },
      ],
      [
        'valueUnitUm',
        (v) => {
          v.setUint32(HEADER_AT.valueUnitUm, 1, true);
        },
      ],
      [
        'noData',
        (v) => {
          v.setUint32(HEADER_AT.noData, 0, true);
        },
      ],
      [
        'planeMask',
        (v) => {
          v.setUint8(HEADER_AT.planeMask, 2);
        },
      ],
      [
        'tileSize',
        (v) => {
          v.setUint16(HEADER_AT.tileSize, 256, true);
        },
      ],
      [
        'zone',
        (v) => {
          v.setUint16(HEADER_AT.zone, 61, true);
        },
      ],
      [
        'cellMm',
        (v) => {
          v.setUint32(HEADER_AT.cellMm, 0, true);
        },
      ],
      [
        'cols',
        (v) => {
          v.setUint32(HEADER_AT.cols, 0xffff_ffff, true);
        },
      ],
      [
        'levelCount',
        (v) => {
          v.setUint8(HEADER_AT.levelCount, 255);
        },
      ],
      [
        'originEastingMm',
        (v) => {
          v.setUint8(HEADER_AT.originEastingMm + 7, 0x7f);
        },
      ],
      [
        'frameHash',
        (v) => {
          v.setUint32(HEADER_AT.rows, 1031, true);
        },
      ],
      [
        'tileCount',
        (v) => {
          v.setUint32(HEADER_AT.tileCount, 0xffff_ffff, true);
        },
      ],
      [
        'indexOffset',
        (v) => {
          v.setUint8(HEADER_AT.indexOffset + 7, 1);
        },
      ],
      [
        'dataOffset',
        (v) => {
          v.setUint8(HEADER_AT.dataOffset, 0);
        },
      ],
      [
        'dataBytes',
        (v) => {
          v.setUint8(HEADER_AT.dataBytes + 7, 0xff);
        },
      ],
    ];
    for (const [field, change, seal] of header) {
      expect.soft(after(change, seal), field).toBe(`grid.invalid ${field}`);
    }
    const newer = after((v) => {
      v.setUint16(HEADER_AT.formatVersion, 2, true);
    }, false);
    expect.soft(newer).toBe('grid.newer-schema formatVersion');

    const entry: [string, number, (view: DataView, at: number) => void][] = [
      [
        'key',
        1,
        (v, at) => {
          v.setUint32(at, 0, true);
        },
      ],
      [
        'key',
        3,
        (v, at) => {
          v.setUint32(at, tileKey(2, 0, 0), true);
        },
      ],
      [
        'key',
        3,
        (v, at) => {
          v.setUint32(at, tileKey(1, 3, 0), true);
        },
      ],
      [
        'key',
        3,
        (v, at) => {
          v.setUint32(at, tileKey(1, 0, 9), true);
        },
      ],
      [
        'flags',
        0,
        (v, at) => {
          v.setUint8(at + ENTRY_AT.flags, 16);
        },
      ],
      [
        'sourceIx',
        0,
        (v, at) => {
          v.setUint8(at + ENTRY_AT.sourceIx, 64);
        },
      ],
      [
        'shift',
        0,
        (v, at) => {
          v.setUint8(at + ENTRY_AT.shift, 5);
        },
      ],
      [
        'base',
        0,
        (v, at) => {
          v.setInt32(at + ENTRY_AT.base, 900_001, true);
        },
      ],
      [
        'minQ',
        0,
        (v, at) => {
          v.setUint16(at + ENTRY_AT.minQ, 7000, true);
        },
      ],
      [
        'maxQ',
        0,
        (v, at) => {
          v.setUint16(at + ENTRY_AT.maxQ, 0xffff, true);
        },
      ],
      [
        'payloadBytes',
        2,
        (v, at) => {
          v.setUint32(at + ENTRY_AT.payloadBytes, 1, true);
        },
      ],
      [
        'codec',
        0,
        (v, at) => {
          v.setUint8(at + ENTRY_AT.codec, 0x21);
        },
      ],
      [
        'payloadBytes',
        0,
        (v, at) => {
          v.setUint32(at + ENTRY_AT.payloadBytes, 525_313, true);
        },
      ],
      [
        'payloadOffset',
        1,
        (v, at) => {
          v.setUint8(at + ENTRY_AT.payloadOffset + 7, 0xff);
        },
      ],
    ];
    for (const [field, i, change] of entry) {
      const at = GRID_HEADER_BYTES + i * GRID_ENTRY_BYTES;
      const text = `entry ${String(i)}: ${field}`;
      expect
        .soft(
          after((v) => {
            change(v, at);
          }),
          text,
        )
        .toBe(`grid.invalid ${field}`);
    }

    // A file cut anywhere no longer has the size that its header states.
    const ints = seededInts(0x7465_7272);
    for (let run = 0; run < 200; run += 1) {
      const cut = file.subarray(0, ints.below(file.length));
      expect.soft(read(cut).ok).toBe(false);
      const noise = Uint8Array.from({ length: 400 }, () => ints.below(256));
      expect.soft(read(noise).ok).toBe(false);
    }
  },
);
