/**
 * Points in records of one length, as PLY and PCD hold them: which bytes are the coordinates and the class.
 *
 * @remarks
 * Owns: the types of numbers, the names of the columns, and the loops over binary and written records.
 * Does not own: the headers of the formats (`ply.ts`, `pcd.ts`, `text-points.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { setImmediate as afterMessages } from 'node:timers/promises';
import { DataError } from '@miltiadis/domain';
import type { Bytes } from '../open-file.ts';
import { UNSORTED, type AddPoint } from './las-writer.ts';

/** A type of number in a record. */
export type NumberType = 'i1' | 'u1' | 'i2' | 'u2' | 'i4' | 'u4' | 'f4' | 'f8';
export const sizeOf = (type: NumberType): number => Number(type[1]);

/** Reads one number at a byte. */
export type ReadNumber = (view: DataView, at: number) => number;
export function readerOf(type: NumberType, isLittle: boolean): ReadNumber {
  switch (type) {
    case 'i1':
      return (view, at) => view.getInt8(at);
    case 'u1':
      return (view, at) => view.getUint8(at);
    case 'i2':
      return (view, at) => view.getInt16(at, isLittle);
    case 'u2':
      return (view, at) => view.getUint16(at, isLittle);
    case 'i4':
      return (view, at) => view.getInt32(at, isLittle);
    case 'u4':
      return (view, at) => view.getUint32(at, isLittle);
    case 'f4':
      return (view, at) => view.getFloat32(at, isLittle);
    case 'f8':
      return (view, at) => view.getFloat64(at, isLittle);
  }
}

/** Where x, y, the height and the class stand among the columns; the class may be missing (-1). */
export type Columns = readonly [x: number, y: number, z: number, kind: number];

const NAMES = [
  ['x', 'χ', 'easting', 'east', 'e', 'point_x', 'x_coord'],
  ['y', 'υ', 'northing', 'north', 'n', 'point_y', 'y_coord'],
  [
    'z',
    'ζ',
    'height',
    'elevation',
    'elev',
    'altitude',
    'alt',
    'h',
    'point_z',
    'z_coord',
    'υψομετρο',
    'υψος',
  ],
  // `label` is a number of any meaning in PLY and PCD, not a class of ASPRS.
  ['classification', 'class', 'scalar_classification', 'scalar_class'],
] as const;

/** `"X"`, `//X` and `x[m]` are all x. */
const plainOf = (names: readonly string[]): string[] =>
  names.map((name) =>
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/^[^\p{L}]+/u, '')
      .replace(/[^\p{L}_].*$/u, ''),
  );

/** Names of degrees: a table with them is no cloud of points, but its header is one all the same. */
const DEGREES = [
  ['lon', 'lng', 'long', 'longitude'],
  ['lat', 'latitude'],
] as const;

/** Whether `names` say where a point lies, also when none of them is known as a height. */
export function hasPlace(names: readonly string[]): boolean {
  const plain = plainOf(names);
  const isIn = (known: readonly string[]): boolean => known.some((name) => plain.includes(name));
  return NAMES.slice(0, 2).every(isIn) || DEGREES.every(isIn);
}

/** The places among `names` of those that are known as a height. */
export const heightsAmong = (names: readonly string[]): number[] =>
  plainOf(names).flatMap((name, i) => (NAMES[2].some((one) => one === name) ? [i] : []));

/** The columns by their names, or null without coordinates. */
export function columnsOf(names: readonly string[]): Columns | null {
  const plain = plainOf(names);
  const [x = -1, y = -1, z = -1, kind = -1] = NAMES.map((known) =>
    // The likeliest name counts first: in `n, x, y, z` the first column is a number.
    known.reduce((found, name) => (found < 0 ? plain.indexOf(name) : found), -1),
  );
  if (x < 0 || y < 0 || z < 0) return null;
  // `h` and `H`, or `height` and `elevation`, count from two places: nothing says which one is wanted.
  const isTwice =
    heightsAmong(names).length > 1 ||
    [x, y].some((column) => plain.lastIndexOf(plain[column] ?? '') !== column);
  return isTwice ? null : [x, y, z, kind];
}

/** The error of a file whose points cannot be read. */
export const damaged = (message = 'damaged points'): DataError =>
  new DataError('pack.input-invalid', { field: 'elevation' }, { message });

/** Bytes that are read at once. */
const CHUNK_BYTES = 8 * 1024 * 1024;

/** Reads `count` binary records from `start`, of which the columns `at` lie at bytes of the record. */
export async function readRecords(
  file: Bytes,
  { start, count, recordBytes }: { start: number; count: number; recordBytes: number },
  columns: readonly { readonly at: number; readonly read: ReadNumber }[],
  add: AddPoint,
): Promise<void> {
  const [x, y, z, kind] = columns;
  if (x === undefined || y === undefined || z === undefined) throw damaged();
  if (start + count * recordBytes > file.length) throw damaged('the file ends too early');
  const most = Math.max(1, Math.floor(CHUNK_BYTES / recordBytes));
  for (let done = 0; done < count; done += most) {
    const records = Math.min(most, count - done);
    const bytes = file.read(start + done * recordBytes, records * recordBytes);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (let i = 0, at = 0; i < records; i += 1, at += recordBytes) {
      add(
        x.read(view, at + x.at),
        y.read(view, at + y.at),
        z.read(view, at + z.at),
        kind === undefined ? UNSORTED : kind.read(view, at + kind.at),
      );
    }
    await afterMessages();
  }
}

/** Calls `each` with the lines of `file` from the byte `start`, until it says false. */
export async function eachLine(
  file: Bytes,
  start: number,
  each: (line: string) => boolean,
): Promise<void> {
  let rest = '';
  for (let at = start; at < file.length; at += CHUNK_BYTES) {
    // Numbers are plain letters, and only they matter: no letter of two bytes can be cut.
    const text = file.read(at, Math.min(CHUNK_BYTES, file.length - at)).toString('latin1');
    const lines = (rest + text).split(/\r\n|\n|\r/);
    rest = lines.pop() ?? '';
    // One line cannot be longer than a chunk: this is no text.
    if (rest.length > CHUNK_BYTES) throw damaged('no lines');
    for (const line of lines) if (!each(line)) return;
    await afterMessages();
  }
  if (rest !== '') each(rest);
}

/** Reads `count` lines of numbers from the byte `start`. */
export async function readWritten(
  file: Bytes,
  { start, count }: { start: number; count: number },
  [x, y, z, kind]: Columns,
  add: AddPoint,
): Promise<void> {
  let left = count;
  if (left === 0) return;
  await eachLine(file, start, (line) => {
    if (line.trim() === '') return true;
    const parts = line.trim().split(/\s+/);
    const number = (column: number): number => Number(parts[column] ?? 'none');
    // `nan` stands for a point without a place; anything else that is no number is damage.
    const [east, north, up] = [number(x), number(y), number(z)];
    if (Number.isNaN(east + north + up) && !/nan/i.test(line)) throw damaged();
    add(east, north, up, kind < 0 ? UNSORTED : number(kind));
    left -= 1;
    return left > 0;
  });
  if (left > 0) throw damaged('the file ends too early');
}
