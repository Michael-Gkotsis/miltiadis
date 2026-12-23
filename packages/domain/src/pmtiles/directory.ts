/**
 * PMTiles v3 directories: their encoding and their split into a root and leaves (specification
 * section 4).
 *
 * @remarks
 * Owns: `PmEntry`, `encodeDirectory` and `buildDirectories`, which keeps the header and the root
 * directory inside the first 16,384 bytes, the one read a reader starts with.
 * Does not own: which entries there are (the writer merges runs and stores equal payloads once);
 * decoding (the `pmtiles` reader); the compression itself (`DeflatePort`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: a directory is a sequence of varints (LEB128, 7 bits a byte, low bits first): the number of
 * entries; then for all entries the tile ids, each as its difference to the one before; then the run
 * lengths; then the lengths; then the offsets, each as offset + 1, or 0 when the payload follows the
 * one of the entry before.
 *
 * DETERMINISM: ids and offsets pass 2^32, so varints are cut with `%` and `/`, which are exact for
 * integers below 2^53, and never with bit operations. Test: `encoding.test.ts`.
 */
import { InvariantError } from '../core/errors.ts';
import { max, trunc } from '../det-math/exact.ts';
import type { DeflatePort } from '../ports/deflate.ts';
import { PM_HEADER_BYTES } from './header.ts';

/** One directory entry: a run of tiles that share a payload, or a leaf directory. */
export interface PmEntry {
  /** The id of the first tile of the run, or of the first tile under the leaf. */
  readonly tileId: number;
  /** Bytes from the start of the tile data, or for a leaf of the leaf directories. */
  readonly offset: number;
  /** Bytes of the payload or of the compressed leaf; above 0. */
  readonly length: number;
  /** Tiles with consecutive ids that have this payload; 0 marks a leaf directory. */
  readonly runLength: number;
}

/** A compressed root that may not be longer: what is left of the first 16,384 bytes. */
const ROOT_LIMIT = 16_384 - PM_HEADER_BYTES;
/** The smallest leaf tried; a longer directory starts with `entries / 3500` to a leaf. */
const LEAF_ENTRIES = 4096;

/** Appends `value`, an integer from 0 to 2^53 - 1, to `out` as a varint. */
function pushVarint(out: number[], value: number): void {
  let rest = value;
  while (rest >= 128) {
    const low = rest % 128;
    out.push(low + 128);
    rest = (rest - low) / 128;
  }
  out.push(rest);
}

/**
 * Checks one entry against the one before it.
 *
 * @throws InvariantError `pmtiles.bad-entry` for a number that is not a safe integer in its range, or
 *   a tile id that does not rise.
 */
function check(entry: PmEntry, previous: PmEntry | undefined, index: number): void {
  const { tileId, offset, length, runLength } = entry;
  const whole = [tileId, offset, length, runLength].every((v) => Number.isSafeInteger(v) && v >= 0);
  if (!whole || length === 0 || (previous !== undefined && tileId <= previous.tileId)) {
    throw new InvariantError('pmtiles.bad-entry', { data: { index, tileId, offset, length } });
  }
}

/**
 * The entries of one directory as its bytes, before compression.
 *
 * @throws InvariantError `pmtiles.empty-directory` for no entry, `pmtiles.bad-entry` for an entry
 *   that the format cannot hold or a tile id that does not rise.
 */
export function encodeDirectory(entries: readonly PmEntry[]): Uint8Array {
  if (entries.length === 0) throw new InvariantError('pmtiles.empty-directory');
  const out: number[] = [];
  pushVarint(out, entries.length);
  let lastId = 0;
  for (const [i, entry] of entries.entries()) {
    check(entry, entries[i - 1], i);
    pushVarint(out, entry.tileId - lastId);
    lastId = entry.tileId;
  }
  for (const { runLength } of entries) pushVarint(out, runLength);
  for (const { length } of entries) pushVarint(out, length);
  let following = -1; // the offset just past the entry before; none before the first
  for (const { offset, length } of entries) {
    pushVarint(out, offset === following ? 0 : offset + 1);
    following = offset + length;
  }
  return Uint8Array.from(out);
}

/** The directories of an archive, gzip-compressed. */
export interface PmDirectories {
  /** The root directory, at most 16,257 bytes. */
  readonly root: Uint8Array;
  /** The leaf directories one after another in tile-id order; empty when the root holds all. */
  readonly leaves: Uint8Array;
}

/**
 * Compresses the entries into a root directory alone, or, when that would not fit in the first
 * 16,384 bytes with the header, into leaf directories and a root that points at them.
 *
 * @remarks
 * Leaves grow by a fifth until the root fits. The same entries and the same port give the same bytes.
 *
 * @param entries - The tile entries of the whole archive, in ascending tile id.
 * @throws InvariantError as `encodeDirectory` does.
 */
export async function buildDirectories(
  entries: readonly PmEntry[],
  deflate: DeflatePort,
): Promise<PmDirectories> {
  const whole = await deflate.gzip(encodeDirectory(entries));
  if (whole.length <= ROOT_LIMIT) return { root: whole, leaves: new Uint8Array(0) };
  for (let size = max(LEAF_ENTRIES, trunc(entries.length / 3500)); ; size = trunc((size * 6) / 5)) {
    const leaves: Uint8Array[] = [];
    const pointers: PmEntry[] = [];
    let offset = 0;
    for (let start = 0; start < entries.length; start += size) {
      const part = entries.slice(start, start + size);
      const leaf = await deflate.gzip(encodeDirectory(part));
      pointers.push({ tileId: part[0]?.tileId ?? 0, offset, length: leaf.length, runLength: 0 });
      leaves.push(leaf);
      offset += leaf.length;
    }
    const root = await deflate.gzip(encodeDirectory(pointers));
    if (root.length <= ROOT_LIMIT) {
      const joined = new Uint8Array(offset);
      leaves.forEach((leaf, i) => {
        joined.set(leaf, pointers[i]?.offset);
      });
      return { root, leaves: joined };
    }
  }
}
