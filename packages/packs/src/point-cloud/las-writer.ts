/**
 * Writes points of any format as plain LAS 1.4, so that everything after it reads one format.
 *
 * @remarks
 * Owns: `LasWriter`.
 * Does not own: the formats the points come from (`other-points.ts`) or reading them again (`las.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * UNITS: coordinates keep three decimals of the unit of the file, 1 mm for metres.
 */
import { closeSync, openSync, writeSync } from 'node:fs';
import { DataError } from '@miltiadis/domain';

const [HEADER_BYTES, NOTE_BYTES, RECORD_BYTES] = [375, 60, 20];
const PER_UNIT = 1000;
/** What programs write for a height that was not measured. */
const NO_HEIGHT = new Set([-999, -9999, -9999.9, -10_000, -32_767, -32_768, -99_999]);
const RECORDS_AT_ONCE = 100_000;
/** The class of a point that nobody sorted. */
export const UNSORTED = 1;

/** Takes a point: x, y, height, and its class after ASPRS. */
export type AddPoint = (x: number, y: number, z: number, kind: number) => void;

/** A LAS file that grows point by point. */
export class LasWriter {
  readonly #file: number;
  readonly #records = Buffer.alloc(RECORDS_AT_ONCE * RECORD_BYTES);
  readonly #offset = [0, 0, 0];
  readonly #least = [Infinity, Infinity, Infinity];
  readonly #most = [-Infinity, -Infinity, -Infinity];
  #waiting = 0;
  count = 0;

  constructor(path: string) {
    this.#file = openSync(path, 'w');
    writeSync(this.#file, Buffer.alloc(HEADER_BYTES));
  }

  /** Adds a point; one without a place or a height, or at 0 and 0 as scanners write for no echo, is left out. */
  readonly add: AddPoint = (x, y, z, kind) => {
    if (!Number.isFinite(x + y + z) || (x === 0 && y === 0) || NO_HEIGHT.has(z)) return;
    const point = [x, y, z];
    if (this.count === 0)
      for (const axis of [0, 1, 2]) this.#offset[axis] = Math.floor(point[axis] ?? 0);
    const at = this.#waiting * RECORD_BYTES;
    for (const axis of [0, 1, 2]) {
      const value = point[axis] ?? 0;
      const whole = Math.round((value - (this.#offset[axis] ?? 0)) * PER_UNIT);
      if (Math.abs(whole) > 0x7f_ff_ff_ff) {
        const message = 'points lie more than 2,000 km apart';
        throw new DataError('pack.input-invalid', { field: 'elevation' }, { message });
      }
      this.#records.writeInt32LE(whole, at + 4 * axis);
      this.#least[axis] = Math.min(this.#least[axis] ?? value, value);
      this.#most[axis] = Math.max(this.#most[axis] ?? value, value);
    }
    this.#records.writeUInt8(kind >= 0 && kind < 32 ? kind : UNSORTED, at + 15);
    this.count += 1;
    this.#waiting += 1;
    if (this.#waiting === RECORDS_AT_ONCE) this.#flush();
  };

  #flush(): void {
    writeSync(this.#file, this.#records, 0, this.#waiting * RECORD_BYTES);
    this.#waiting = 0;
  }

  /** Writes what is left, the coordinate system `wkt` where one is known, and the header. */
  finish(wkt: string | null): void {
    this.#flush();
    const text = Buffer.from(`${wkt ?? ''}\0`);
    const note = Buffer.alloc(NOTE_BYTES);
    note.write('LASF_Projection', 2, 'latin1');
    note.writeUInt16LE(2112, 18);
    note.writeBigUInt64LE(BigInt(text.length), 20);
    writeSync(this.#file, Buffer.concat([note, text]));

    const head = Buffer.alloc(HEADER_BYTES);
    head.write('LASF', 'latin1');
    head.writeUInt8(1, 24);
    head.writeUInt8(4, 25);
    head.writeUInt16LE(HEADER_BYTES, 94);
    head.writeUInt32LE(HEADER_BYTES, 96);
    head.writeUInt16LE(RECORD_BYTES, 105);
    for (const axis of [0, 1, 2]) {
      head.writeDoubleLE(1 / PER_UNIT, 131 + 8 * axis);
      head.writeDoubleLE(this.#offset[axis] ?? 0, 155 + 8 * axis);
      head.writeDoubleLE(this.#most[axis] ?? 0, 179 + 16 * axis);
      head.writeDoubleLE(this.#least[axis] ?? 0, 187 + 16 * axis);
    }
    head.writeBigUInt64LE(BigInt(HEADER_BYTES + this.count * RECORD_BYTES), 235);
    head.writeUInt32LE(1, 243);
    head.writeBigUInt64LE(BigInt(this.count), 247);
    if (this.count === 0) head.fill(0, 179, 227);
    writeSync(this.#file, head, 0, head.length, 0);
  }

  close(): void {
    closeSync(this.#file);
  }
}
