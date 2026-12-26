/**
 * The `pmtiles` reader's way to the bytes of an archive of a mounted pack: ranged reads of
 * `app://bundle/~pack/<mountId>/<file>` (M1 plan 4.10, 7.3; PERF-IO-04).
 *
 * @remarks
 * Owns: `AppRangeSource`: the URL of an archive, its key and one `Range` request for each call.
 * Does not own: the directories and their cache (the `pmtiles` reader, `protocol.ts`) or what main
 * answers (`main/protocol/pack-range.ts`).
 * Runs in: Electron renderer.
 *
 * The URL is relative to the page, which is `app://bundle`, so nothing here can name another origin.
 */
import { DataError } from '@miltiadis/domain';
import type { RangeResponse, Source } from 'pmtiles';

/** The slots of the counters of `AppRangeSource`. */
export const RangeCounter = { Requests: 0, Bytes: 1 } as const;

export class AppRangeSource implements Source {
  readonly #key: string;
  readonly #counters: Uint32Array;
  readonly #left: AbortSignal;

  /**
   * @param key - `<mountId>/<file>`: the key inside `pmtiles://` URLs.
   * @param counters - Two counters that every source of a page adds to, at `RangeCounter`.
   * @param left - Aborted when the pack leaves the map: its mount is closed next.
   */
  constructor(key: string, counters: Uint32Array, left: AbortSignal) {
    this.#key = key;
    this.#counters = counters;
    this.#left = left;
  }

  getKey(): string {
    return this.#key;
  }

  /**
   * One range of the archive. An aborted signal cancels the read, so a tile that a zoom left behind
   * costs no more.
   *
   * @throws DataError `pack.range-refused` when the answer is not a range: the mount is closed, or
   *   the file is not one of the pack's.
   */
  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const response = await fetch(`~pack/${this.#key}`, {
      headers: { Range: `bytes=${String(offset)}-${String(offset + length - 1)}` },
      signal: signal === undefined ? this.#left : AbortSignal.any([signal, this.#left]),
    });
    if (response.status !== 206) throw new DataError('pack.range-refused');
    const data = await response.arrayBuffer();
    this.#counters[RangeCounter.Requests] = (this.#counters[RangeCounter.Requests] ?? 0) + 1;
    this.#counters[RangeCounter.Bytes] =
      (this.#counters[RangeCounter.Bytes] ?? 0) + data.byteLength;
    return { data };
  }
}
