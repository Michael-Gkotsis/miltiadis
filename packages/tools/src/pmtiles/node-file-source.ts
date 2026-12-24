/**
 * A `Source` of the `pmtiles` reader over a file, so the builder reads an archive back with the same
 * reader as the application (M1 plan 2.4, 4.9).
 *
 * @remarks
 * Owns: `NodeFileSource`.
 * Does not own: the format (the `pmtiles` reader); the application's source over `app://`.
 * Runs in: Node 24 and 26 only.
 */
import { open, type FileHandle } from 'node:fs/promises';
import type { RangeResponse, Source } from 'pmtiles';

/** Ranged reads of one archive file. Open it with `open`, close it when done. */
export class NodeFileSource implements Source {
  readonly #path: string;
  readonly #file: FileHandle;

  private constructor(path: string, file: FileHandle) {
    this.#path = path;
    this.#file = file;
  }

  /** Opens the archive at `path` for reading. */
  static async open(path: string): Promise<NodeFileSource> {
    return new NodeFileSource(path, await open(path, 'r'));
  }

  /** The key under which the reader caches the header and directories of this file: its path. */
  getKey(): string {
    return this.#path;
  }

  /**
   * The bytes from `offset`, `length` of them or as many as the file still has: the reader asks for
   * 16,384 bytes at the start, also of a shorter archive.
   */
  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    signal?.throwIfAborted();
    const bytes = new Uint8Array(length);
    let filled = 0;
    while (filled < length) {
      const { bytesRead } = await this.#file.read(bytes, filled, length - filled, offset + filled);
      if (bytesRead === 0) break;
      filled += bytesRead;
    }
    return { data: bytes.buffer.slice(0, filled) };
  }

  /** Closes the file. */
  async close(): Promise<void> {
    await this.#file.close();
  }
}
