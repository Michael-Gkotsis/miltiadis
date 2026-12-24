/**
 * The work heap: extents of 64 KiB pages for windows, results and cached layers (M2 plan 3.6).
 *
 * @remarks
 * Owns: allocating and releasing extents, and the table of used extents in the control region.
 * Does not own: what an extent holds; counting it for people (`ledger.ts`).
 * Runs in: the thread of the pool's scheduler.
 *
 * THREAD: one thread allocates and releases, so the table needs no lock. Workers receive offsets in the
 * parameters of a job and never read the table.
 */
import { ceil, InvariantError, max } from '@miltiadis/domain';
import { HEADER, HEAP_EXTENT, PARTS, SIZES } from '@miltiadis/domain/layout';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { headerWord, u32At } from './views.ts';

/** A range of the work heap that one consumer holds until it releases it. */
export interface HeapLease {
  /** Byte offset in the shared memory, a multiple of 64 KiB. */
  readonly offset: number;
  /** Bytes of the whole pages, at least what was asked for. */
  readonly bytes: number;
}

/** Allocates and releases extents of the work heap. */
export interface WorkHeap {
  /**
   * The smallest gap that holds `bytes`, or undefined when none does or 255 extents are in use. The bytes
   * are not cleared. `owner` is the consumer's number, for the table.
   */
  allocate(bytes: number, owner: number): HeapLease | undefined;
  /**
   * Ends a lease.
   *
   * @throws InvariantError `heap.lease` for one that is not held.
   */
  release(lease: HeapLease): void;
  /** Bytes in use and bytes in all. */
  usage(): { readonly usedBytes: number; readonly totalBytes: number };
}

const WORDS = HEAP_EXTENT.BYTES / 4;
const PAGE = HEAP_EXTENT.page / 4;
const PAGES = HEAP_EXTENT.pages / 4;
const OWNER = HEAP_EXTENT.owner / 4;

/** The work heap of `memory`. Create it once for each memory. */
export function createWorkHeap(memory: WasmMemory): WorkHeap {
  const table = u32At(memory, PARTS.heapExtents.offset, PARTS.heapExtents.count * WORDS);
  const base = headerWord(memory, HEADER.workHeapOffset);
  const total = headerWord(memory, HEADER.workHeapPages);
  /** Used extents, the first rows of the table, in ascending order of `page`. */
  let used = 0;
  let usedPages = 0;
  const word = (row: number, field: number): number => table[row * WORDS + field] ?? 0;

  return {
    allocate(bytes, owner) {
      const pages = max(1, ceil(bytes / SIZES.wasmPageBytes));
      // The last row stays free: it ends the list.
      if (used + 1 >= PARTS.heapExtents.count) return undefined;
      let bestRow = -1;
      let bestPage = 0;
      let bestGap = Number.POSITIVE_INFINITY;
      let end = 0;
      for (let row = 0; row <= used; row += 1) {
        const next = row === used ? total : word(row, PAGE);
        const gap = next - end;
        if (gap >= pages && gap < bestGap) {
          bestRow = row;
          bestPage = end;
          bestGap = gap;
        }
        end = next + word(row, PAGES);
      }
      if (bestRow < 0) return undefined;
      table.copyWithin((bestRow + 1) * WORDS, bestRow * WORDS, used * WORDS);
      table[bestRow * WORDS + PAGE] = bestPage;
      table[bestRow * WORDS + PAGES] = pages;
      table[bestRow * WORDS + OWNER] = owner;
      used += 1;
      usedPages += pages;
      return {
        offset: base + bestPage * SIZES.wasmPageBytes,
        bytes: pages * SIZES.wasmPageBytes,
      };
    },
    release(lease) {
      const page = (lease.offset - base) / SIZES.wasmPageBytes;
      let row = 0;
      while (row < used && word(row, PAGE) !== page) row += 1;
      if (row === used || word(row, PAGES) * SIZES.wasmPageBytes !== lease.bytes) {
        throw new InvariantError('heap.lease');
      }
      usedPages -= word(row, PAGES);
      table.copyWithin(row * WORDS, (row + 1) * WORDS, used * WORDS);
      used -= 1;
      table.fill(0, used * WORDS, (used + 1) * WORDS);
    },
    usage: () => ({
      usedBytes: usedPages * SIZES.wasmPageBytes,
      totalBytes: total * SIZES.wasmPageBytes,
    }),
  };
}
