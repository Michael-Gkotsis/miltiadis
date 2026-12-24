/**
 * Reading the header and the index of a grid file (M2 plan 3.2, 11).
 *
 * @remarks
 * Owns: `parseGridHeader` and `parseGridIndex`, which check everything that a file says of itself.
 * Does not own: reading the file (the caller, by range), decoding a tile (the kernels, which check the
 * payload and its CRC), or whether the file is the one that a manifest names.
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * SECURITY: a grid file comes from another person's machine. After these two checks every tile key lies
 * in the frame, every payload lies in the file and is at most 1,024 bytes longer than a pool slot, and
 * no table is larger than the frame allows. An error holds a field and a reason, no content.
 */
import {
  DataError,
  err,
  frameHashOf,
  GRID_CELL_LADDER_MM,
  GRID_MAX_CELLS,
  GRID_TILE_CELLS,
  levelCountOf,
  ok,
  tileCountOf,
  tilesAtLevel,
  toHex,
  type GridFrame,
  type Result,
} from '@miltiadis/domain';
import { crc32Ts } from '../kernels/ts/crc32.ts';
import { isCodecOf } from '../kernels/ts/tile-codec.ts';
import {
  ENTRY_AT,
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  GRID_MAGIC,
  GRID_VERSION,
  HEADER_AT,
  LAYER_KINDS,
  newGridIndex,
  PAYLOAD_EXCESS_BYTES,
  PLANE,
  TILE_FLAG,
  tileBytesOf,
  tileOfKey,
  type GridHeader,
  type GridIndex,
} from './format.ts';

/** The lowest and highest height that a tile may start at, in centimetres (M2 plan 3.1). */
const BASE_MIN_CM = -100_000;
const BASE_MAX_CM = 900_000;

/** The largest shift: 10,000 m of relief in one tile need 4. */
const MAX_SHIFT = 4;

/** The most sources that a manifest lists. */
const MAX_SOURCES = 64;

const invalid = (field: string, reason = 'value'): Result<never, DataError> =>
  err(new DataError('grid.invalid', { field }, { data: { reason } }));

const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The frame that a header states, or the name of the field that cannot be. */
function frameOf(view: DataView): GridFrame | keyof typeof HEADER_AT {
  const zone = view.getUint16(HEADER_AT.zone, true);
  const utmZone = zone & 0x7fff;
  if (utmZone < 1 || utmZone > 60) return 'zone';
  const cellMm = view.getUint32(HEADER_AT.cellMm, true);
  if (!GRID_CELL_LADDER_MM.some((step) => step === cellMm)) return 'cellMm';
  const cols = view.getUint32(HEADER_AT.cols, true);
  if (cols < 1 || cols > GRID_MAX_CELLS) return 'cols';
  const rows = view.getUint32(HEADER_AT.rows, true);
  if (rows < 1 || rows > GRID_MAX_CELLS) return 'rows';
  const originEastingMm = Number(view.getBigInt64(HEADER_AT.originEastingMm, true));
  if (!Number.isSafeInteger(originEastingMm)) return 'originEastingMm';
  const originNorthingMm = Number(view.getBigInt64(HEADER_AT.originNorthingMm, true));
  if (!Number.isSafeInteger(originNorthingMm)) return 'originNorthingMm';
  const levelCount = view.getUint8(HEADER_AT.levelCount);
  if (levelCount !== levelCountOf(cols, rows)) return 'levelCount';
  const hemisphere = zone >= 0x8000 ? 'S' : 'N';
  const origin = { originEastingMm, originNorthingMm };
  return { utmZone, hemisphere, ...origin, cellMm, cols, rows, levelCount };
}

/**
 * Reads the first `GRID_HEADER_BYTES` bytes of a grid file of `fileBytes` bytes.
 *
 * @remarks
 * A `DataError` has the code `grid.newer-schema` for a later version and `grid.invalid` for every other
 * refusal, with the field at fault.
 */
export function parseGridHeader(
  bytes: Uint8Array,
  fileBytes: number,
): Result<GridHeader, DataError> {
  if (bytes.length < GRID_HEADER_BYTES) return invalid('file', 'too-short');
  const header = bytes.subarray(0, GRID_HEADER_BYTES);
  const view = viewOf(header);
  if (GRID_MAGIC.some((byte, at) => header[at] !== byte)) return invalid('magic');
  const version = view.getUint16(HEADER_AT.formatVersion, true);
  if (version > GRID_VERSION) {
    const data = { schemaVersion: version };
    return err(new DataError('grid.newer-schema', { field: 'formatVersion' }, { data }));
  }
  if (version !== GRID_VERSION) return invalid('formatVersion');
  const crc = view.getUint32(HEADER_AT.crc, true);
  if (crc !== crc32Ts(header.subarray(0, HEADER_AT.crc))) return invalid('crc', 'damaged');
  if (view.getUint16(HEADER_AT.headerBytes, true) !== GRID_HEADER_BYTES) {
    return invalid('headerBytes');
  }
  if (header.subarray(HEADER_AT.reserved).some((byte) => byte !== 0)) return invalid('reserved');

  const kind = LAYER_KINDS[view.getUint8(HEADER_AT.layerKind)];
  if (kind === undefined) return invalid('layerKind');
  if (view.getUint8(HEADER_AT.cellBytes) !== kind.cellBytes) return invalid('cellBytes');
  if (view.getUint32(HEADER_AT.valueUnitUm, true) !== kind.valueUnitUm) {
    return invalid('valueUnitUm');
  }
  if (view.getUint32(HEADER_AT.noData, true) !== kind.noData) return invalid('noData');
  const planeMask = view.getUint8(HEADER_AT.planeMask);
  const isKnown = (planeMask & ~3) === 0 && (planeMask & (1 << PLANE.value)) !== 0;
  if (!isKnown) return invalid('planeMask');
  if (view.getUint16(HEADER_AT.tileSize, true) !== GRID_TILE_CELLS) return invalid('tileSize');

  const frame = frameOf(view);
  if (typeof frame === 'string') return invalid(frame);
  const frameHash = toHex(header.subarray(HEADER_AT.frameHash, HEADER_AT.crc));
  if (frameHash !== frameHashOf(frame)) return invalid('frameHash');

  const tileCount = view.getUint32(HEADER_AT.tileCount, true);
  const most = tileCountOf(frame) * (planeMask === 3 ? 2 : 1);
  if (tileCount < 1 || tileCount > most) return invalid('tileCount');
  // Above 2^53 the conversions round, and then the sums below differ from the size of the file.
  const indexOffset = Number(view.getBigUint64(HEADER_AT.indexOffset, true));
  if (indexOffset !== GRID_HEADER_BYTES) return invalid('indexOffset');
  const dataOffset = Number(view.getBigUint64(HEADER_AT.dataOffset, true));
  if (dataOffset !== GRID_HEADER_BYTES + tileCount * GRID_ENTRY_BYTES) return invalid('dataOffset');
  const dataBytes = Number(view.getBigUint64(HEADER_AT.dataBytes, true));
  if (dataOffset + dataBytes !== fileBytes) return invalid('dataBytes', 'file-size');

  return ok({
    layer: kind.key,
    cellBytes: kind.cellBytes,
    noData: kind.noData,
    planeMask,
    frame,
    frameHash,
    tileCount,
    dataOffset,
    dataBytes,
    contentHash: toHex(header.subarray(HEADER_AT.contentHash, HEADER_AT.frameHash)),
  });
}

/** The field of entry `i` that cannot be, or undefined. */
function entryFault(
  header: GridHeader,
  index: GridIndex,
  i: number,
): keyof typeof ENTRY_AT | undefined {
  const { frame, cellBytes, noData } = header;
  const key = index.keys[i] ?? 0;
  if (i > 0 && key <= (index.keys[i - 1] ?? 0)) return 'key';
  const { plane, level, index: tile } = tileOfKey(key);
  if (plane > PLANE.max || (header.planeMask & (1 << plane)) === 0) return 'key';
  if (level >= frame.levelCount) return 'key';
  if (tile >= tilesAtLevel(frame.cols, level) * tilesAtLevel(frame.rows, level)) return 'key';

  const flags = index.flags[i] ?? 0;
  if (flags > 15) return 'flags';
  if ((index.sourceIxs[i] ?? 0) >= MAX_SOURCES) return 'sourceIx';
  const shift = index.shifts[i] ?? 0;
  const base = index.bases[i] ?? 0;
  const isHeight = header.layer === 'elevation';
  if (shift > (isHeight ? MAX_SHIFT : 0)) return 'shift';
  if (isHeight ? base < BASE_MIN_CM || base > BASE_MAX_CM : base !== 0) return 'base';
  const minQ = index.minQs[i] ?? 0;
  const maxQ = index.maxQs[i] ?? 0;
  if (minQ > maxQ) return 'minQ';
  if (maxQ > noData) return 'maxQ';

  const bytes = index.payloadBytes[i] ?? 0;
  const isConstant = (flags & TILE_FLAG.constant) !== 0;
  if (isConstant) {
    if (minQ !== maxQ) return 'maxQ';
    return bytes === 0 ? undefined : 'payloadBytes';
  }
  // The no-data code is a value of a cell, never the smallest or largest of a tile that has others.
  if (maxQ === noData) return 'maxQ';
  if (!isCodecOf(index.codecs[i] ?? 0, cellBytes)) return 'codec';
  if (bytes < 1 || bytes > tileBytesOf(cellBytes) + PAYLOAD_EXCESS_BYTES) return 'payloadBytes';
  const end = (index.payloadOffsets[i] ?? 0) + bytes;
  return end > header.dataBytes ? 'payloadOffset' : undefined;
}

/** Reads the index, the `tileCount` entries that follow the header in the file. */
export function parseGridIndex(
  header: GridHeader,
  bytes: Uint8Array,
): Result<GridIndex, DataError> {
  const { tileCount } = header;
  if (bytes.length !== tileCount * GRID_ENTRY_BYTES) return invalid('index', 'too-short');
  const index = newGridIndex(tileCount);
  const view = viewOf(bytes);
  for (let i = 0; i < tileCount; i += 1) {
    const at = i * GRID_ENTRY_BYTES;
    index.keys[i] = view.getUint32(at + ENTRY_AT.key, true);
    index.flags[i] = view.getUint8(at + ENTRY_AT.flags);
    index.codecs[i] = view.getUint8(at + ENTRY_AT.codec);
    index.shifts[i] = view.getUint8(at + ENTRY_AT.shift);
    index.sourceIxs[i] = view.getUint8(at + ENTRY_AT.sourceIx);
    index.payloadOffsets[i] = Number(view.getBigUint64(at + ENTRY_AT.payloadOffset, true));
    index.payloadBytes[i] = view.getUint32(at + ENTRY_AT.payloadBytes, true);
    index.bases[i] = view.getInt32(at + ENTRY_AT.base, true);
    index.minQs[i] = view.getUint16(at + ENTRY_AT.minQ, true);
    index.maxQs[i] = view.getUint16(at + ENTRY_AT.maxQ, true);
    index.crcs[i] = view.getUint32(at + ENTRY_AT.crc, true);
    const fault = entryFault(header, index, i);
    if (fault !== undefined) {
      const data = { reason: 'entry', entry: i };
      return err(new DataError('grid.invalid', { field: fault }, { data }));
    }
  }
  return ok(index);
}
