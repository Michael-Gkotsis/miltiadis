/**
 * The bytes of protocol buffer messages, as far as a vector tile uses them.
 *
 * @remarks
 * Owns: `WireReader` and `WireWriter`: varints and parts with their length.
 * Does not own: what the fields mean (`join-vector.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a tile is data of a pack that somebody else may have made. Every read stays in its bytes, and
 * one that would not is a `DataError`.
 */
import { DataError } from '../core/errors.ts';
import { floor, max } from '../det-math/exact.ts';

/** How a field is written: a number, or bytes after their length. */
export const WIRE = { varint: 0, wide: 1, part: 2 } as const;

/** What a negative whole number takes as a varint, and nothing takes more. */
const MOST_BYTES = 10;

/** Reads the fields of one message. */
export class WireReader {
  readonly #bytes: Uint8Array;
  #at = 0;

  /** @param bytes - The message, whole. */
  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  /** Whether anything is left to read. */
  get isMore(): boolean {
    return this.#at < this.#bytes.length;
  }

  /**
   * A whole number from 0.
   *
   * @throws DataError `pack.tile-unknown` when it does not end within the message.
   */
  varint(): number {
    let value = 0;
    let scale = 1;
    for (let count = 0; count < MOST_BYTES; count += 1) {
      const byte = this.#bytes[this.#at];
      if (byte === undefined) break;
      this.#at += 1;
      value += (byte & 0x7f) * scale;
      scale *= 128;
      if (byte < 0x80) return value;
    }
    throw new DataError('pack.tile-unknown');
  }

  /** The bytes of a part, after their length. */
  part(): Uint8Array {
    return this.take(this.varint());
  }

  /** Passes over a field of the wire type `wire`. */
  skip(wire: number): void {
    if (wire === WIRE.varint) this.varint();
    else if (wire === WIRE.part) this.part();
    else this.take(wire === WIRE.wide ? 8 : 4);
  }

  /**
   * The next `length` bytes.
   *
   * @throws DataError `pack.tile-unknown` when the message has fewer.
   */
  take(length: number): Uint8Array {
    const start = this.#at;
    this.#at += length;
    if (this.#at > this.#bytes.length) throw new DataError('pack.tile-unknown');
    return this.#bytes.subarray(start, this.#at);
  }
}

/** Calls `onField` with each field of `bytes`; it reads the field, or answers false to pass over it. */
export function eachField(
  bytes: Uint8Array,
  onField: (field: number, message: WireReader) => boolean,
): void {
  const message = new WireReader(bytes);
  while (message.isMore) {
    const key = message.varint();
    if (!onField(key >>> 3, message)) message.skip(key & 7);
  }
}

/** Writes the fields of one message. */
export class WireWriter {
  #bytes = new Uint8Array(256);
  #length = 0;

  /** What was written. A view: it stands until the next write. */
  get bytes(): Uint8Array<ArrayBuffer> {
    return this.#bytes.subarray(0, this.#length);
  }

  /** A whole number from 0. */
  varint(value: number): void {
    this.#reserve(10);
    let rest = value;
    while (rest >= 0x80) {
      this.#bytes[this.#length] = (rest % 128) + 128;
      this.#length += 1;
      rest = floor(rest / 128);
    }
    this.#bytes[this.#length] = rest;
    this.#length += 1;
  }

  /** A whole number with its sign. */
  signed(value: number): void {
    this.varint(value < 0 ? -2 * value - 1 : 2 * value);
  }

  /** A field that is a whole number from 0. */
  number(field: number, value: number): void {
    this.varint(field * 8 + WIRE.varint);
    this.varint(value);
  }

  /** A field of bytes. */
  part(field: number, bytes: Uint8Array): void {
    this.varint(field * 8 + WIRE.part);
    this.varint(bytes.length);
    this.#reserve(bytes.length);
    this.#bytes.set(bytes, this.#length);
    this.#length += bytes.length;
  }

  #reserve(more: number): void {
    if (this.#length + more <= this.#bytes.length) return;
    const grown = new Uint8Array(max(2 * this.#bytes.length, this.#length + more));
    grown.set(this.#bytes.subarray(0, this.#length));
    this.#bytes = grown;
  }
}
