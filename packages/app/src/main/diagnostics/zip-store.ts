/**
 * A zip file in store mode, written by hand: no compression, no package (M0 plan 2.5, 3.5).
 *
 * @remarks
 * Owns: the bytes of the archive: local headers, central directory and end record.
 * Does not own: what goes into it (`export.ts`) or where it is written.
 * Runs in: Electron main.
 *
 * UNITS: all numbers are little-endian; sizes and offsets are 32-bit, so an archive is under 4 GiB
 * (the log is at most 10 MiB). Names are UTF-8 (flag bit 11).
 */
import { crc32 } from 'node:zlib';

/** One file of the archive. */
export interface ZipEntry {
  /** A relative name with `/` between folders. */
  readonly name: string;
  readonly data: Uint8Array;
}

const VERSION = 20; // 2.0: the version that reads store mode and folders
const UTF8_NAMES = 0x0800;

/** The MS-DOS time and date of `ms`, in local time, as a zip holds them. */
function dosTime(ms: number): number {
  const at = new Date(ms);
  const year = Math.max(1980, at.getFullYear());
  const date = ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  return date * 0x10000 + time;
}

/** Builds the archive of `entries`, each dated `modifiedMs`. */
export function zipStore(entries: readonly ZipEntry[], modifiedMs: number): Buffer {
  const modified = dosTime(modifiedMs);
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    // The fields that the local header and the directory entry share, from "version needed" on.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(VERSION, 0);
    shared.writeUInt16LE(UTF8_NAMES, 2);
    shared.writeUInt32LE(modified, 6); // method 0 (store) lies before it
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(data.length, 14); // compressed size
    shared.writeUInt32LE(data.length, 18); // size
    shared.writeUInt16LE(nameBytes.length, 22);

    const local = Buffer.alloc(4);
    local.writeUInt32LE(0x04034b50);
    files.push(local, shared, nameBytes, Buffer.from(data));

    const central = Buffer.alloc(6);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(VERSION, 4); // version made by
    const tail = Buffer.alloc(14); // no comment, disk 0, no attributes
    tail.writeUInt32LE(offset, 10);
    directory.push(central, shared, tail, nameBytes);
    offset += local.length + shared.length + nameBytes.length + data.length;
  }
  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); // entries on this disk
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, directoryBytes, end]);
}
