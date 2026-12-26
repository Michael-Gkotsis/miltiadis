/**
 * Whether a disk has room for what will be written.
 *
 * @remarks
 * Owns: `hasRoom` and what is kept free. It imports nothing of `from-files/`, whose modules use it on both
 * sides of `make-pack.ts`.
 * Does not own: how large something becomes.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { statfsSync } from 'node:fs';

/** Kept free of the disk that takes the pack, in bytes. */
const SPARE_BYTES = 512 * 1024 * 1024;

/** Whether `folder` has room for `bytes` and something to spare. */
export function hasRoom(folder: string, bytes: number): boolean {
  const { bavail, bsize } = statfsSync(folder);
  return bavail * bsize >= bytes + SPARE_BYTES;
}
