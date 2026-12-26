/**
 * Checked reads of a planner's file, for the formats that this package reads by itself.
 *
 * @remarks
 * Owns: `withFile` and the check that every read lies inside the file.
 * Does not own: what the bytes mean (`jpeg2000/`, `point-cloud/`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { DataError } from '@miltiadis/domain';

/** The bytes of an open file. */
export interface Bytes {
  readonly length: number;
  /** Exactly `length` bytes from `at`; throws `DataError` when the file is shorter. */
  readonly read: (at: number, length: number) => Buffer;
}

/** Opens the file at `path` for `use`, and closes it. */
export async function withFile<T>(path: string, use: (file: Bytes) => T | Promise<T>): Promise<T> {
  const own = openSync(path, 'r');
  try {
    const { size } = fstatSync(own);
    return await use({
      length: size,
      read: (at, length) => {
        if (at < 0 || at + length > size) {
          throw new DataError('pack.file-ends', {}, { message: 'the file ends too early' });
        }
        const bytes = Buffer.alloc(length);
        if (readSync(own, bytes, 0, length, at) !== length) {
          throw new DataError('pack.file-ends', {}, { message: 'the file ends too early' });
        }
        return bytes;
      },
    });
  } finally {
    closeSync(own);
  }
}
