/**
 * A ZIP file whose files are stored as they are, written from its start to its end.
 *
 * @remarks
 * Owns: `createStoredZip`: the headers, the checksum of each file and the list at the end.
 * Does not own: the bytes of the files or where the pieces go.
 * Runs in: every runtime. No DOM.
 *
 * Pictures are compressed already, so nothing is compressed again. The layout is APPNOTE.TXT 6.3.10, sections
 * 4.3.7, 4.3.12 and 4.3.16; the dates are the format's first day, so that the same pictures give the same file.
 */
const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
/** Version 2.0 of the format reads it. */
const VERSION = 20;
/** The names are UTF-8. */
const UTF8 = 0x0800;
/** 1 January 1980. */
const FIRST_DAY = 0x21;
/** Sizes and places have 32 bits, and the number of files 16. */
const MOST_BYTES = 0xffff_ffff;
const MOST_FILES = 0xffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffff_ffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffff_ffff) >>> 0;
}

/** Numbers in the order of the format, each with its width in bytes. */
function written(...fields: readonly (readonly [width: 2 | 4, value: number])[]): Uint8Array {
  const bytes = new Uint8Array(fields.reduce((sum, [width]) => sum + width, 0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [width, value] of fields) {
    if (width === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += width;
  }
  return bytes;
}

function joined(...parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, { byteLength }) => sum + byteLength, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

export interface StoredZip {
  /**
   * The pieces that add a file; they go to the end of the ZIP in this order.
   *
   * @throws When the ZIP would hold more than its format can.
   */
  readonly add: (name: string, bytes: Uint8Array) => readonly Uint8Array[];
  /** The last piece. */
  readonly end: () => Uint8Array;
}

export function createStoredZip(): StoredZip {
  let size = 0;
  const entries: Uint8Array[] = [];
  return {
    add(name, bytes) {
      const encoded = new TextEncoder().encode(name);
      const length = bytes.byteLength;
      /** What both headers say alike. */
      const about = written(
        [2, VERSION],
        [2, UTF8],
        [2, 0],
        [2, 0],
        [2, FIRST_DAY],
        [4, crc32(bytes)],
        [4, length],
        [4, length],
        [2, encoded.byteLength],
        [2, 0],
      );
      const head = joined(written([4, LOCAL]), about, encoded);
      const next = size + head.byteLength + length;
      if (next > MOST_BYTES || entries.length >= MOST_FILES) throw new Error('zip: too large');
      entries.push(
        joined(
          written([4, CENTRAL], [2, VERSION]),
          about,
          written([2, 0], [2, 0], [2, 0], [4, 0], [4, size]),
          encoded,
        ),
      );
      size = next;
      return [head, bytes];
    },
    end() {
      const list = joined(...entries);
      const count = entries.length;
      return joined(
        list,
        written(
          [4, END],
          [2, 0],
          [2, 0],
          [2, count],
          [2, count],
          [4, list.byteLength],
          [4, size],
          [2, 0],
        ),
      );
    },
  };
}
