/**
 * The file port of the `app://` handler and its Node adapter.
 *
 * @remarks
 * Owns: the three file operations the handler needs (`stat`, `realpath`, a ranged read stream) behind
 * one interface, so a test can prove that a refused request touched no file.
 * Does not own: which paths may be read (`handler.ts`, `request-path.ts`).
 * Runs in: Electron main. The adapter reads inside the ASAR archive through `fs`, which Electron patches.
 */
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** What the handler asks of the disk. */
export interface FilePort {
  /** The size of the regular file at `path`, or `null` when there is none (missing, or not a file). */
  size(path: string): Promise<number | null>;
  /** The path with its symbolic links resolved, or `null` when it does not exist. */
  realPath(path: string): Promise<string | null>;
  /** A stream of bytes `start` to `end` inclusive (the whole file when both are `undefined`). */
  open(path: string, start?: number, end?: number): ReadableStream<Uint8Array>;
}

const MISSING = new Set(['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG', 'EINVAL']);

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && MISSING.has(String(error.code));
}

/** The adapter over `node:fs`. */
export const nodeFilePort: FilePort = {
  async size(path) {
    try {
      const info = await stat(path);
      return info.isFile() ? info.size : null;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
  async realPath(path) {
    try {
      return await realpath(path);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
  open(path, start, end) {
    const options = start === undefined || end === undefined ? {} : { start, end };
    return Readable.toWeb(createReadStream(path, options)) as ReadableStream<Uint8Array>;
  },
};
