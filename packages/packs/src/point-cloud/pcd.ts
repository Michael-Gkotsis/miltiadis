/**
 * Points in PCD files of the Point Cloud Library, as DJI Terra and laser drones write them.
 *
 * @remarks
 * Owns: the header, and unpacking the kind `binary_compressed`.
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

const TYPES: readonly NumberType[] = ['i1', 'i2', 'i4', 'u1', 'u2', 'u4', 'f4', 'f8'];
const HEAD_BYTES = 64 * 1024;
/** The most bytes that packed points unpack to: they come in one piece. */
const MOST_BYTES = 2 ** 31 - 1;

/** Reads the points of a PCD file. */
export async function readPcd(file: Bytes, add: AddPoint): Promise<void> {
  const text = file.read(0, Math.min(HEAD_BYTES, file.length)).toString('latin1');
  const data = /^DATA (\w+)\s*?\r?\n/m.exec(text);
  if (data === null) throw damaged('no end of the header');
  const words = new Map(
    text
      .slice(0, data.index)
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/))
      .map(([word = '', ...values]) => [word, values]),
  );
  const names = words.get('FIELDS') ?? [];
  const numbers = (word: string): number[] => (words.get(word) ?? []).map(Number);
  const [sizes, repeats] = [numbers('SIZE'), numbers('COUNT')];
  const kinds = words.get('TYPE') ?? [];
  const [count = NaN] = numbers('POINTS');
  const columns = columnsOf(names);
  if (columns === null || !Number.isSafeInteger(count) || count < 0) throw damaged();
  const fields = names.map((_, i) => {
    const type = TYPES.find(
      (one) => one === `${(kinds[i] ?? '').toLowerCase()}${String(sizes[i])}`,
    );
    const repeat = repeats[i] ?? 1;
    if (!Number.isSafeInteger(repeat) || repeat < 1) throw damaged();
    return { type: type ?? null, bytes: (sizes[i] ?? NaN) * repeat, repeat };
  });
  const before = (column: number, of: 'bytes' | 'repeat'): number =>
    fields.slice(0, column).reduce((sum, field) => sum + field[of], 0);
  const start = data.index + data[0].length;
  if (data[1] === 'ascii') {
    const [x, y, z, kind] = columns.map((column) => (column < 0 ? -1 : before(column, 'repeat')));
    await readWritten(file, { start, count }, [x ?? 0, y ?? 0, z ?? 0, kind ?? -1], add);
    return;
  }
  const recordBytes = before(fields.length, 'bytes');
  if (!Number.isSafeInteger(recordBytes) || recordBytes <= 0) throw damaged();
  const used = columns.flatMap((column) => {
    if (column < 0) return [];
    const type = fields[column]?.type ?? null;
    if (type === null) throw damaged('a type that is not known');
    return { column, type, read: readerOf(type, true) };
  });
  if (data[1] === 'binary') {
    const own = used.map(({ column, read }) => ({ at: before(column, 'bytes'), read }));
    await readRecords(file, { start, count, recordBytes }, own, add);
    return;
  }
  if (data[1] !== 'binary_compressed') throw damaged();
  const lengths = file.read(start, 8);
  const [packed, whole] = [lengths.readUInt32LE(0), lengths.readUInt32LE(4)];
  if (whole !== count * recordBytes || whole > MOST_BYTES) throw damaged();
  const bytes = unpackLzf(file.read(start + 8, packed), whole);
  // Unpacked, all values of one field lie together.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const [x, y, z, kind] = used.map(({ column, type, read }) => {
    const [first, step] = [before(column, 'bytes') * count, fields[column]?.bytes ?? sizeOf(type)];
    return (i: number): number => read(view, first + i * step);
  });
  if (x === undefined || y === undefined || z === undefined) throw damaged();
  for (let i = 0; i < count; i += 1) add(x(i), y(i), z(i), kind?.(i) ?? -1);
}

/** Unpacks LZF: runs of plain bytes, and runs that repeat bytes from before. */
export function unpackLzf(packed: Buffer, length: number): Buffer {
  const out = Buffer.alloc(length);
  let [at, to] = [0, 0];
  const next = (): number => {
    const byte = packed[at];
    if (byte === undefined) throw damaged();
    at += 1;
    return byte;
  };
  while (at < packed.length) {
    const control = next();
    if (control < 32) {
      const run = control + 1;
      if (at + run > packed.length || to + run > length) throw damaged();
      packed.copy(out, to, at, at + run);
      at += run;
      to += run;
      continue;
    }
    let run = control >> 5;
    if (run === 7) run += next();
    const from = to - ((control & 31) << 8) - next() - 1;
    run += 2;
    if (from < 0 || to + run > length) throw damaged();
    // The bytes may overlap: what was just written is repeated.
    for (let i = 0; i < run; i += 1) out[to + i] = out[from + i] ?? 0;
    to += run;
  }
  if (to !== length) throw damaged();
  return out;
}
