/**
 * Reads a zip that comes from another person's machine (M2 plan 1.6; ADR-0057).
 *
 * @remarks
 * Owns: the list of entries out of the central directory, Zip64 included; the bytes of one entry as a
 * stream that is held to its stated size and CRC-32.
 * Does not own: which entries are wanted, their folder and the free space (`../packs/unpack-pack.ts`);
 * writing a zip (`../diagnostics/zip-store.ts`).
 * Runs in: Electron main. Inflating runs on the threads of Node's zlib.
 *
 * SECURITY: nothing of the file is believed before it is checked. A zip is refused whole when any name
 * in it leads out of a folder, when an entry is a link or a device, encrypted, or packed more than 200 to
 * 1, and when its list is larger than 8 MiB or 11,000 entries. Only the central directory counts: what a
 * local header says beside it is not used, so the two cannot be played against each other.
 */
import type { FileHandle } from 'node:fs/promises';
import { crc32, createInflateRaw } from 'node:zlib';
import { Readable } from 'node:stream';
import { err, ok, type Result } from '@miltiadis/domain';
import { readAt } from '../protocol/pack-range.ts';

/** `damaged`: not a zip, or cut short. `unsafe`: a zip that no pack builder makes. */
export type ZipFault = 'damaged' | 'unsafe';

/** Thrown out of the stream of an entry whose bytes are not what the list says. */
export class ZipEntryError extends Error {
  override readonly name = 'ZipEntryError';
}

/** One file of a zip. Folders are not listed: a file's name says them. */
export interface ZipEntry {
  /** Relative, with `/`; no segment is empty, `.` or `..`. */
  readonly name: string;
  /** Unpacked, in bytes. */
  readonly bytes: number;
  readonly packedBytes: number;
  readonly crc: number;
  readonly isDeflated: boolean;
  readonly headerAt: number;
}

const MAX_LIST_BYTES = 8 * 1024 * 1024;
/** Room for the 10,000 files that a pack may keep and its own. */
const MAX_ENTRIES = 11_000;
const MAX_RATIO = 200;
/** Small text files pack well; the ratio counts above this size. */
const RATIO_FROM_BYTES = 1024 * 1024;
const CHUNK = 256 * 1024;

const END = { signature: 0x0605_4b50, bytes: 22, maxComment: 0xffff };
const END64 = { signature: 0x0606_4b50, bytes: 56 };
const LOCATOR64 = { signature: 0x0706_4b50, bytes: 20 };
const CENTRAL = { signature: 0x0201_4b50, bytes: 46 };
const LOCAL = { signature: 0x0403_4b50, bytes: 30 };
const ZIP64_EXTRA = 1;
const FULL32 = 0xffff_ffff;
const FULL16 = 0xffff;

const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** A 64-bit number; one that a double cannot hold is larger than any file. */
const u64 = (view: DataView, at: number): number => Number(view.getBigUint64(at, true));

async function read(handle: FileHandle, at: number, bytes: number): Promise<DataView | null> {
  if (!Number.isSafeInteger(at) || at < 0) return null;
  const into = new Uint8Array(bytes);
  return (await readAt(handle, into, at)) === bytes ? viewOf(into) : null;
}

interface ListPlace {
  readonly at: number;
  readonly bytes: number;
  readonly entries: number;
}

/** Where the central directory lies; `null` when this is no whole zip. */
async function findList(handle: FileHandle, fileBytes: number): Promise<ListPlace | null> {
  const tailBytes = Math.min(fileBytes, END.bytes + END.maxComment);
  const tail = await read(handle, fileBytes - tailBytes, tailBytes);
  if (tail === null) return null;
  for (let at = tailBytes - END.bytes; at >= 0; at -= 1) {
    if (tail.getUint32(at, true) !== END.signature) continue;
    // The comment ends with the file, or this is no end record but bytes that look like one.
    if (at + END.bytes + tail.getUint16(at + 20, true) !== tailBytes) continue;
    const entries = tail.getUint16(at + 10, true);
    const bytes = tail.getUint32(at + 12, true);
    const listAt = tail.getUint32(at + 16, true);
    if (entries !== FULL16 && bytes !== FULL32 && listAt !== FULL32) {
      return { at: listAt, bytes, entries };
    }
    const locator = await read(
      handle,
      fileBytes - tailBytes + at - LOCATOR64.bytes,
      LOCATOR64.bytes,
    );
    if (locator?.getUint32(0, true) !== LOCATOR64.signature) return null;
    const end = await read(handle, u64(locator, 8), END64.bytes);
    if (end?.getUint32(0, true) !== END64.signature) return null;
    return { entries: u64(end, 32), bytes: u64(end, 40), at: u64(end, 48) };
  }
  return null;
}

/** Names that Windows gives to devices, with any ending. */
const DEVICE = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?:\.|$)/iu;

/** Whether a name stays below the folder it is unpacked into, on every system. */
function isSafeName(name: string): boolean {
  // A drive, a stream of NTFS, a separator of Windows, and what no name of a file may hold.
  if (name === '' || /[\\:\u0000-\u001f]/u.test(name)) return false;
  // Windows drops a dot or a space at the end, so such a name, `.` and `..` among them, is another one there.
  return name.split('/').every((part) => part !== '' && !/[. ]$/.test(part) && !DEVICE.test(part));
}

/** The kinds of the file mode of Unix: a folder, a file, or none stated. Links and devices are others. */
const PLAIN_KINDS = new Set([0, 4, 8]);

/** Sizes and place of an entry whose 32-bit fields are full: in its Zip64 field, in this order. */
function wide(
  extra: DataView,
  fields: readonly [bytes: number, packed: number, at: number],
): readonly [number, number, number] | null {
  if (!fields.includes(FULL32)) return fields;
  for (let at = 0; at + 4 <= extra.byteLength;) {
    const end = at + 4 + extra.getUint16(at + 2, true);
    if (end > extra.byteLength) return null;
    if (extra.getUint16(at, true) === ZIP64_EXTRA) {
      let next = at + 4;
      const read64 = (field: number): number => {
        if (field !== FULL32) return field;
        next += 8;
        return next <= end ? u64(extra, next - 8) : NaN;
      };
      const [bytes, packed, headerAt] = fields;
      const found = [read64(bytes), read64(packed), read64(headerAt)] as const;
      return found.every(Number.isSafeInteger) ? found : null;
    }
    at = end;
  }
  return null;
}

/** Every file of the zip behind `handle`, which is `fileBytes` long. */
export async function listZip(
  handle: FileHandle,
  fileBytes: number,
): Promise<Result<readonly ZipEntry[], ZipFault>> {
  const place = await findList(handle, fileBytes);
  if (place === null || !(place.at + place.bytes <= fileBytes)) return err('damaged');
  if (place.bytes > MAX_LIST_BYTES || place.entries > MAX_ENTRIES) return err('unsafe');
  const list = await read(handle, place.at, place.bytes);
  if (list === null) return err('damaged');
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const entries = new Map<string, ZipEntry>();
  let at = 0;
  for (let i = 0; i < place.entries; i += 1) {
    if (at + CENTRAL.bytes > list.byteLength) return err('damaged');
    if (list.getUint32(at, true) !== CENTRAL.signature) return err('damaged');
    const [nameBytes, extraBytes, commentBytes] = [28, 30, 32].map((field) =>
      list.getUint16(at + field, true),
    ) as [number, number, number];
    const nameAt = at + CENTRAL.bytes;
    const extraAt = nameAt + nameBytes;
    const next = extraAt + extraBytes + commentBytes;
    if (next > list.byteLength) return err('damaged');
    const sizes = wide(new DataView(list.buffer, list.byteOffset + extraAt, extraBytes), [
      list.getUint32(at + 24, true),
      list.getUint32(at + 20, true),
      list.getUint32(at + 42, true),
    ]);
    if (sizes === null) return err('damaged');
    const [bytes, packedBytes, headerAt] = sizes;
    const full = decoder.decode(new Uint8Array(list.buffer, list.byteOffset + nameAt, nameBytes));
    const isFolder = full.endsWith('/');
    const name = isFolder ? full.slice(0, -1) : full;
    const method = list.getUint16(at + 10, true);
    const crc = list.getUint32(at + 16, true);
    const isEncrypted = (list.getUint16(at + 8, true) & 1) !== 0;
    // The host system is the high byte of "made by"; 3 is Unix, which keeps the kind of file.
    const kind = list.getUint8(at + 5) === 3 ? list.getUint16(at + 40, true) >>> 12 : 0;
    if (
      !isSafeName(name) ||
      isEncrypted ||
      !PLAIN_KINDS.has(kind) ||
      (bytes > RATIO_FROM_BYTES && bytes > MAX_RATIO * packedBytes)
    ) {
      return err('unsafe');
    }
    at = next;
    if (isFolder) continue;
    if (method !== 0 && method !== 8) return err('unsafe');
    // Two entries of one name, also for a system that does not tell capitals apart.
    const key = name.toLowerCase();
    if (entries.has(key)) return err('unsafe');
    if (headerAt + packedBytes > fileBytes) return err('damaged');
    const isDeflated = method === 8;
    entries.set(key, { name, bytes, packedBytes, crc, isDeflated, headerAt });
  }
  return ok([...entries.values()]);
}

/**
 * The bytes of `entry`, piece by piece.
 *
 * @throws ZipEntryError when they are more or fewer than the list says, do not inflate or have another
 * CRC-32. What came before is worthless then.
 */
export async function* readEntry(
  handle: FileHandle,
  { headerAt, packedBytes, bytes, crc, isDeflated }: ZipEntry,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  const header = await read(handle, headerAt, LOCAL.bytes);
  if (header?.getUint32(0, true) !== LOCAL.signature) throw new ZipEntryError('no local header');
  const from = headerAt + LOCAL.bytes + header.getUint16(26, true) + header.getUint16(28, true);

  async function* packed(): AsyncGenerator<Uint8Array> {
    for (let done = 0; done < packedBytes;) {
      signal.throwIfAborted();
      const chunk = new Uint8Array(Math.min(CHUNK, packedBytes - done));
      if ((await readAt(handle, chunk, from + done)) < chunk.length) {
        throw new ZipEntryError('the file ends in an entry');
      }
      done += chunk.length;
      yield chunk;
    }
  }

  let total = 0;
  let sum = 0;
  const count = (chunk: Uint8Array): Uint8Array => {
    total += chunk.length;
    if (total > bytes) throw new ZipEntryError('more bytes than stated');
    sum = crc32(chunk, sum);
    return chunk;
  };
  if (isDeflated) {
    const source = Readable.from(packed());
    const inflate = createInflateRaw({ chunkSize: CHUNK });
    // An error of the source ends the reading of the inflated bytes too.
    source.on('error', (error) => inflate.destroy(error));
    source.pipe(inflate);
    try {
      for await (const chunk of inflate as AsyncIterable<Uint8Array>) yield count(chunk);
    } catch (error) {
      if (error instanceof ZipEntryError || signal.aborted) throw error;
      const isZlib =
        error instanceof Error && 'code' in error && String(error.code).startsWith('Z_');
      throw isZlib ? new ZipEntryError('the bytes do not inflate') : error;
    } finally {
      source.destroy();
      inflate.destroy();
    }
  } else {
    for await (const chunk of packed()) yield count(chunk);
  }
  if (total !== bytes) throw new ZipEntryError('fewer bytes than stated');
  if (sum !== crc) throw new ZipEntryError('another CRC-32');
}
