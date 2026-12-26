/**
 * Whether a disk has room for what will be written, and whether it is full.
 *
 * @remarks
 * Owns: `hasRoom`, `isDiskFull`, `noSpace` and what is kept free. It imports nothing of `from-files/`, whose modules use it on both
 * sides of `make-pack.ts`.
 * Does not own: how large something becomes.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { statfsSync } from 'node:fs';
import { UserError } from '@miltiadis/domain';

/** Kept free of the disk that takes the pack, in bytes. */
const SPARE_BYTES = 512 * 1024 * 1024;
/** With less than this a program that failed most likely failed for want of space. */
const FULL_BYTES = 64 * 1024 * 1024;

function freeBytes(folder: string): number {
  const { bavail, bsize } = statfsSync(folder);
  return bavail * bsize;
}

/** Whether `folder` has room for `bytes` and something to spare. */
export function hasRoom(folder: string, bytes: number): boolean {
  return freeBytes(folder) >= bytes + SPARE_BYTES;
}

/** Whether the disk of `folder` has hardly any room left. */
export function isDiskFull(folder: string): boolean {
  try {
    return freeBytes(folder) < FULL_BYTES;
  } catch {
    // A folder that is not there says nothing of its disk.
    return false;
  }
}

/** `pack.no-space` when `error` is what the system says of a full disk; else null. */
export function noSpace(error: unknown): UserError | null {
  const isFull = error instanceof Error && 'code' in error && error.code === 'ENOSPC';
  return isFull
    ? new UserError('pack.no-space', { message: 'the disk is full', cause: error })
    : null;
}
