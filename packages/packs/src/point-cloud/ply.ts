/**
 * Points in PLY files, as OpenDroneMap, Metashape, Pix4D and CloudCompare write them.
 *
 * @remarks
 * Owns: the header, and which PLY files are no points: meshes and splats.
 * Does not own: the records (`records.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import type { Bytes } from '../open-file.ts';
import type { AddPoint } from './las-writer.ts';
import {
  columnsOf,
  damaged,
  readerOf,
  readRecords,
  readWritten,
  sizeOf,
  type NumberType,
} from './records.ts';

const TYPES: Readonly<Record<string, NumberType>> = {
  ...{ char: 'i1', int8: 'i1', uchar: 'u1', uint8: 'u1' },
  ...{ short: 'i2', int16: 'i2', ushort: 'u2', uint16: 'u2' },
  ...{ int: 'i4', int32: 'i4', uint: 'u4', uint32: 'u4' },
  ...{ float: 'f4', float32: 'f4', double: 'f8', float64: 'f8' },
};
const HEAD_BYTES = 64 * 1024;

/** Reads the points of a PLY file; false for a mesh or a splat, of which no map is made. */
export async function readPly(file: Bytes, add: AddPoint): Promise<boolean> {
  const text = file.read(0, Math.min(HEAD_BYTES, file.length)).toString('latin1');
  const end = /^end_header\r?\n/m.exec(text);
  if (end === null) throw damaged('no end of the header');
  const lines = text.slice(0, end.index).split(/\r?\n/);
  const format = lines.map((line) => /^format (\w+) /.exec(line)?.[1]).find(Boolean);
  const elements: { name: string; count: number; fields: { name: string; type: string }[] }[] = [];
  for (const line of lines) {
    const [word, first = '', second = ''] = line.trim().split(/\s+/);
    if (word === 'element') elements.push({ name: first, count: Number(second), fields: [] });
    if (word === 'property') elements.at(-1)?.fields.push({ name: second, type: first });
  }
  const [vertex] = elements;
  // Points come first in every program's files; a list before them would have to be read through.
  if (vertex?.name !== 'vertex' || !Number.isSafeInteger(vertex.count)) throw damaged();
  const isMesh = elements.some(({ name, count }) => /^(?:face|tristrips)$/.test(name) && count > 0);
  if (isMesh || vertex.fields.some(({ name }) => name === 'f_dc_0')) return false;
  const columns = columnsOf(vertex.fields.map(({ name }) => name));
  if (columns === null) throw damaged('no coordinates');
  const range = { start: end.index + end[0].length, count: vertex.count };
  if (format === 'ascii') {
    await readWritten(file, range, columns, add);
    return true;
  }
  if (format !== 'binary_little_endian' && format !== 'binary_big_endian') throw damaged();
  let recordBytes = 0;
  const fields = vertex.fields.map(({ type }) => {
    const own = TYPES[type];
    if (own === undefined) throw damaged(`a property of the type ${type}`);
    const at = recordBytes;
    recordBytes += sizeOf(own);
    return { at, read: readerOf(own, format === 'binary_little_endian') };
  });
  const used = columns.flatMap((column) => fields[column] ?? []);
  await readRecords(file, { ...range, recordBytes }, used, add);
  return true;
}
