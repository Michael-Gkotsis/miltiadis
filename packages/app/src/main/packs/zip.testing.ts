/**
 * Writes zips for the tests of main, true ones and ones that lie. Imported by tests only, so no build
 * holds it.
 *
 * @remarks
 * Owns: `zipOf`, which writes what it is told, also sizes, modes and names that no honest zip has.
 * Does not own: reading a zip (`../storage/zip.ts`) or the packs in it (`pack-folder.testing.ts`).
 * Runs in: Node 24 and 26 (tests).
 */
import { writeFileSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';

/** An entry as a test wants it; what is not stated is true to the bytes. */
export interface Part {
  readonly name: string;
  readonly data?: Uint8Array;
  readonly isStored?: boolean;
  readonly mode?: number;
  readonly bytes?: number;
  readonly crc?: number;
  readonly flags?: number;
}

/** Writes a zip to `file`, with 64-bit fields when `wide`; gives `file` back. */
export function zipOf(file: string, parts: readonly Part[], wide = false): string {
  const bodies: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;
  for (const part of parts) {
    const { data = new Uint8Array(), isStored = false, mode = 0o10_0644, flags = 0 } = part;
    const packed = isStored ? data : deflateRawSync(data);
    const label = Buffer.from(part.name);
    const sizes = [part.bytes ?? data.length, packed.length, at] as const;
    const extra = Buffer.alloc(wide ? 28 : 0);
    if (wide) {
      extra.writeUInt16LE(1, 0);
      extra.writeUInt16LE(24, 2);
      sizes.forEach((size, i) => extra.writeBigUInt64LE(BigInt(size), 4 + 8 * i));
    }
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x0403_4b50, 0);
    local.writeUInt16LE(label.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x0201_4b50, 0);
    central.writeUInt8(3, 5);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(isStored ? 0 : 8, 10);
    central.writeUInt32LE(part.crc ?? crc32(data), 16);
    [24, 20, 42].forEach((field, i) => {
      central.writeUInt32LE(wide ? 0xffff_ffff : (sizes[i] ?? 0), field);
    });
    central.writeUInt16LE(label.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt32LE((mode << 16) >>> 0, 38);
    bodies.push(local, label, packed);
    list.push(central, label, extra);
    at += local.length + label.length + packed.length;
  }
  const listBytes = Buffer.concat(list).length;
  const ends: Buffer[] = [];
  if (wide) {
    const end64 = Buffer.alloc(56);
    end64.writeUInt32LE(0x0606_4b50, 0);
    [parts.length, listBytes, at].forEach((n, i) => end64.writeBigUInt64LE(BigInt(n), 32 + 8 * i));
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x0706_4b50, 0);
    locator.writeBigUInt64LE(BigInt(at + listBytes), 8);
    ends.push(end64, locator);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x0605_4b50, 0);
  end.writeUInt16LE(wide ? 0xffff : parts.length, 10);
  end.writeUInt32LE(wide ? 0xffff_ffff : listBytes, 12);
  end.writeUInt32LE(wide ? 0xffff_ffff : at, 16);
  writeFileSync(file, Buffer.concat([...bodies, ...list, ...ends, end]));
  return file;
}
