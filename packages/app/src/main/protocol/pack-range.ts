/**
 * The range service of `~pack/<mountId>/<file>`: one byte range of a file of a mounted pack,
 * read from the handle that opening the pack made (M1 plan 4.10).
 *
 * @remarks
 * Owns: which requests of a pack are answered (one range of at most `PACK_RANGE_MAX_BYTES`), the
 * positional read and the two counters of what was sent.
 * Does not own: the URL rules (`request-path.ts`), the range syntax (`range.ts`), the response and
 * its headers (`handler.ts`) or which packs are mounted (`../packs/mounts.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: a request names a mount and a file, never a path. Only the archives that the manifest
 * of the mounted pack lists have a handle, and nothing here touches the file system by name, so a
 * file that is added, renamed or turned into a link after the pack was opened is not reached. No
 * request can ask for a whole large archive.
 *
 * PERF: one positional read on an open handle for each request, with no `open` or `stat`, the
 * pattern that the probe times. Bench: probe.ranged-read.64k-p50
 */
import { parseRange } from './range.ts';

/** The first segment of a pack request. It is the one root with a second segment, the mount id. */
export const PACK_ROOT = '~pack';

/** The most bytes one request may take. */
export const PACK_RANGE_MAX_BYTES = 8 * 1024 * 1024;

/** The positional read of a Node `FileHandle`. */
export interface PositionalReader {
  read(
    into: Uint8Array,
    offset: number,
    length: number,
    position: number,
  ): Promise<{ readonly bytesRead: number }>;
}

/** An archive of a mounted pack. */
export interface PackArchive {
  /** The size the manifest gives, which the file had when the pack was opened. */
  readonly bytes: number;
  readonly handle: PositionalReader;
}

/** The mounted packs, as this service reads them. */
export interface PackArchives {
  /** The archives of the mount by file name, or `undefined` when the id is not mounted. */
  find(mountId: string): ReadonlyMap<string, PackArchive> | undefined;
}

/** What to answer for a pack request. */
export type PackRangeAnswer =
  | { readonly kind: 'refused'; readonly reason: 'unknown-mount' | 'not-found' | 'read-failed' }
  | { readonly kind: 'unsatisfiable'; readonly size: number }
  | {
      readonly kind: 'partial';
      readonly start: number;
      /** Inclusive, as in `Content-Range`. */
      readonly end: number;
      readonly size: number;
      /** `null` for a `HEAD` request, which reads nothing. */
      readonly body: Uint8Array<ArrayBuffer> | null;
    };

/** The slots of `PackRange.counters`. */
export const PackCounter = { Requests: 0, Bytes: 1 } as const;

/** The range service. */
export interface PackRange {
  /** Answers for the segments below `~pack` (`<mountId>`, then the path of a file) and the `Range` header. */
  answer(
    segments: readonly string[],
    range: string | null,
    head: boolean,
  ): Promise<PackRangeAnswer>;
  /**
   * UNITS: two unsigned 32-bit counters since the start, at the slots of `PackCounter`: the ranges
   * sent and their bytes. Both wrap at 2^32; a reader takes differences.
   */
  readonly counters: Uint32Array;
}

/**
 * Fills `into` from `position`, and answers how many bytes there were: fewer than `into.length`
 * only at the end of the file.
 */
export async function readAt(
  handle: PositionalReader,
  into: Uint8Array,
  position: number,
): Promise<number> {
  let done = 0;
  while (done < into.length) {
    const { bytesRead } = await handle.read(into, done, into.length - done, position + done);
    if (bytesRead === 0) break;
    done += bytesRead;
  }
  return done;
}

/** Makes the range service over the mounted packs. */
export function createPackRange(archives: PackArchives): PackRange {
  const counters = new Uint32Array(2);

  return {
    counters,
    async answer(segments, range, head) {
      const [mountId = '', ...below] = segments;
      // The path as a whole is looked up among the files that the pack's manifest lists.
      const file = below.join('/');
      if (file === '') return { kind: 'refused', reason: 'not-found' };
      const mounted = archives.find(mountId);
      if (mounted === undefined) return { kind: 'refused', reason: 'unknown-mount' };
      const archive = mounted.get(file);
      if (archive === undefined) return { kind: 'refused', reason: 'not-found' };

      const size = archive.bytes;
      const wanted = parseRange(range, size);
      // `parseRange` answers `full` for no range, several ranges and a header it cannot read.
      if (wanted.kind !== 'partial') return { kind: 'unsatisfiable', size };
      const { start, end } = wanted;
      const length = end - start + 1;
      if (length > PACK_RANGE_MAX_BYTES) return { kind: 'unsatisfiable', size };
      if (head) return { kind: 'partial', start, end, size, body: null };

      const body = new Uint8Array(length);
      try {
        // The first read starts before any other work of this thread, so a close that comes later
        // waits for it.
        if ((await readAt(archive.handle, body, start)) !== length) {
          return { kind: 'refused', reason: 'read-failed' };
        }
      } catch {
        // The disk failed, or the pack was closed between two reads.
        return { kind: 'refused', reason: 'read-failed' };
      }
      counters[PackCounter.Requests] = (counters[PackCounter.Requests] ?? 0) + 1;
      counters[PackCounter.Bytes] = (counters[PackCounter.Bytes] ?? 0) + length;
      return { kind: 'partial', start, end, size, body };
    },
  };
}
