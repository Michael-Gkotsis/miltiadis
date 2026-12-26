/**
 * Laser points in LAS and LAZ files (ASPRS LAS 1.0 to 1.4): the header, and the records one run after another.
 *
 * @remarks
 * Owns: `openLas`, which reads and checks the header, and `pointsOf`, which gives the records of either format.
 * Does not own: decompression (`../decoders.ts`), what the classes of points mean for a pack
 * (`../from-files/point-files.ts`) or the coordinate system (GDAL reads it from the tags or the text).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { DataError } from '@miltiadis/domain';
import { MOST_RECORDS, type Decoders } from '../decoders.ts';
import type { Bytes } from '../open-file.ts';

/** What the header of a file says. */
export interface Las {
  readonly count: number;
  /** Bytes of one record, and the byte where the first starts. */
  readonly recordBytes: number;
  readonly start: number;
  /** The records are laid out as in LAS 1.4: more returns, and classes in a byte of their own. */
  readonly isWide: boolean;
  /** Whole numbers times `scale` plus `offset` are coordinates, for x, y and height. */
  readonly scale: readonly [number, number, number];
  readonly offset: readonly [number, number, number];
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  /** The record of LASzip; null for points that are not compressed. */
  readonly packing: Buffer | null;
  /** The coordinate system as WKT, or as the three tags of a GeoTIFF. */
  readonly wkt: string | null;
  readonly geoTags: ReadonlyMap<number, Buffer>;
}

const SIGNATURE = Buffer.from('LASF');
/** The shortest header, of version 1.0, and the longest, of 1.4. */
const HEADER_BYTES = { least: 227, most: 375 } as const;
/** The shortest record of each format of points. */
const RECORD_BYTES = [20, 28, 26, 34, 57, 63, 30, 36, 38, 59, 67];
/** The bit that LASzip sets in the number of the format. */
const PACKED = 0x80;
const MOST_NOTES = 10_000;
/** Notes that matter: the packing by LASzip, the tags of GeoTIFF and the WKT. */
const NOTE = { packing: 22_204, wkt: 2112 } as const;
const GEO_TAGS = [34_735, 34_736, 34_737];

/** Whether the file at `path` holds laser points, by its first bytes. */
export function isLas(path: string): boolean {
  if (statSync(path, { throwIfNoEntry: false })?.isFile() !== true) return false;
  const own = openSync(path, 'r');
  try {
    const start = Buffer.alloc(SIGNATURE.length);
    readSync(own, start, 0, start.length, 0);
    return start.equals(SIGNATURE);
  } finally {
    closeSync(own);
  }
}

/** Reads the header of `file`; null when it is damaged. */
export function openLas(file: Bytes): Las | null {
  try {
    return read(file);
  } catch (error) {
    if (error instanceof DataError) return null;
    throw error;
  }
}

function read(file: Bytes): Las | null {
  const short = file.read(0, HEADER_BYTES.least);
  const minor = short.readUInt8(25);
  const headerBytes = short.readUInt16LE(94);
  const isNew = minor >= 4 && headerBytes >= HEADER_BYTES.most;
  const head = isNew ? file.read(0, HEADER_BYTES.most) : short;
  const format = head.readUInt8(104);
  const kind = format & 0x3f;
  const recordBytes = head.readUInt16LE(105);
  const least = RECORD_BYTES[kind];
  if (!short.subarray(0, SIGNATURE.length).equals(SIGNATURE) || least === undefined) return null;
  const isShort = head.readUInt32LE(107);
  // Version 1.4 has room for more points; the old number may be 0 there.
  const count = isNew ? Number(head.readBigUInt64LE(247)) || isShort : isShort;
  const start = head.readUInt32LE(96);
  const three = (at: number, step: number): [number, number, number] => [
    head.readDoubleLE(at),
    head.readDoubleLE(at + step),
    head.readDoubleLE(at + 2 * step),
  ];
  const numbers = {
    scale: three(131, 8),
    offset: three(155, 8),
    max: three(179, 16),
    min: three(187, 16),
  };
  if (!Object.values(numbers).flat().every(Number.isFinite)) return null;
  if (numbers.scale.some((scale) => scale <= 0) || recordBytes < least) return null;

  const notes = new Map<number, Buffer>();
  const note = (at: number, isLong: boolean): number => {
    const [idAt, lengthAt, bytes] = isLong ? [18, 20, 60] : [18, 20, 54];
    const own = file.read(at, bytes);
    const length = isLong ? Number(own.readBigUInt64LE(lengthAt)) : own.readUInt16LE(lengthAt);
    const id = own.readUInt16LE(idAt);
    const isWanted = id === NOTE.packing || id === NOTE.wkt || GEO_TAGS.includes(id);
    if (isWanted && length <= 1024 * 1024) notes.set(id, file.read(at + bytes, length));
    return at + bytes + length;
  };
  let at = headerBytes;
  for (let i = 0; i < Math.min(head.readUInt32LE(100), MOST_NOTES); i += 1) at = note(at, false);
  if (isNew) {
    at = Number(head.readBigUInt64LE(235));
    for (let i = 0; i < Math.min(head.readUInt32LE(243), MOST_NOTES); i += 1) at = note(at, true);
  }
  const packing = (format & PACKED) === 0 ? null : (notes.get(NOTE.packing) ?? null);
  if ((format & PACKED) !== 0 && packing === null) return null;
  if (packing === null && start + count * recordBytes > file.length) return null;
  const wkt =
    notes
      .get(NOTE.wkt)
      ?.toString('utf8')
      .replace(/\0[^]*$/, '')
      .trim() ?? '';
  return {
    ...{ count, recordBytes, start, isWide: kind >= 6, ...numbers, packing },
    wkt: wkt === '' ? null : wkt,
    geoTags: new Map([...notes].filter(([id]) => GEO_TAGS.includes(id))),
  };
}

/** Points that are left out of everything: marked as withheld, or as noise below or above. */
const NOISE = [7, 18];

/** A run of points; `at` moves to one of them. */
export class PointRun {
  readonly count: number;
  readonly #view: DataView;
  readonly #las: Las;

  constructor(las: Las, view: DataView) {
    this.#las = las;
    this.#view = view;
    this.count = view.byteLength / las.recordBytes;
  }

  /** The coordinate of point `i` along the axis 0, 1 or 2, in the units of the file. */
  coordinate(i: number, axis: 0 | 1 | 2): number {
    const { recordBytes, scale, offset } = this.#las;
    const whole = this.#view.getInt32(i * recordBytes + 4 * axis, true);
    return whole * scale[axis] + offset[axis];
  }

  /** The class of point `i` after ASPRS, or -1 for one that must not be used. */
  classOf(i: number): number {
    const { recordBytes, isWide } = this.#las;
    const at = i * recordBytes;
    const byte = this.#view.getUint8(at + (isWide ? 16 : 15));
    const isWithheld = isWide ? (this.#view.getUint8(at + 15) & 4) !== 0 : (byte & 0x80) !== 0;
    const own = isWide ? byte : byte & 31;
    return isWithheld || NOISE.includes(own) ? -1 : own;
  }
}

/** Reads the points of `file`, which `las` describes, from any record on. */
export interface PointReader {
  /** The next records, as many as come at once; null at the end. Throws `DataError` for a damaged file. */
  readonly next: () => PointRun | null;
  /** Goes to a record; false when the file only reads from the start. */
  readonly seek: (record: number) => boolean;
}

/** Opens the points of `file`, decompressed by `decoders` where they are packed. */
export function pointsOf(file: Bytes, las: Las, decoders: Decoders): PointReader {
  const damaged = (): DataError =>
    new DataError('pack.input-invalid', { field: 'elevation' }, { message: 'damaged points' });
  const { count, recordBytes, start, packing } = las;
  const packed = packing === null ? null : decoders.points(file, start, packing, recordBytes);
  if (packing !== null && packed === null) throw damaged();
  let done = 0;
  return {
    next: () => {
      const wanted = Math.min(MOST_RECORDS, count - done);
      if (wanted <= 0) return null;
      if (packed !== null) {
        const view = packed.read(wanted);
        if (view === null) throw damaged();
        done += wanted;
        return new PointRun(las, view);
      }
      const bytes = file.read(start + done * recordBytes, wanted * recordBytes);
      done += wanted;
      return new PointRun(las, new DataView(bytes.buffer, bytes.byteOffset, bytes.length));
    },
    seek: (record) => {
      if (packed !== null && !packed.seek(record)) return false;
      done = record;
      return true;
    },
  };
}
