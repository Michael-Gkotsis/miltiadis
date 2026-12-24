/**
 * Finished layers kept in the work heap, so that a request that was answered before runs no kernel (M2 plan
 * 4.15; IMP-07).
 *
 * @remarks
 * Owns: `LayerCache`: which key has which bytes, who holds them, and giving the oldest back when the heap
 * is full.
 * Does not own: the keys (`key.ts`); the heap itself (`../memory/work-heap.ts`); keeping layers on disk (M6).
 * Runs in: the thread of the service.
 *
 * INVARIANT: bytes that somebody holds are never given back. A key covers every tile that was read, so a
 * changed tile gives another key and never an old layer.
 */
import { InvariantError } from '@miltiadis/domain';
import type { HeapLease, WorkHeap } from '../memory/work-heap.ts';

interface Entry {
  readonly lease: HeapLease;
  holders: number;
}

/** The numbers of the consumers in the table of the heap. */
export const HEAP_OWNER = { work: 1, layer: 2 } as const;

/** The layers in one work heap. */
export class LayerCache {
  readonly #heap: WorkHeap;
  /** The least recently used first. */
  readonly #entries = new Map<string, Entry>();

  /** An empty cache on `heap`. */
  constructor(heap: WorkHeap) {
    this.#heap = heap;
  }

  /** Holds the layer of `key` until `release`; undefined when it is not here. */
  hold(key: string): HeapLease | undefined {
    const entry = this.#entries.get(key);
    if (entry === undefined) return undefined;
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    entry.holders += 1;
    return entry.lease;
  }

  /**
   * Takes over a finished layer, which the caller holds from now on.
   *
   * @throws InvariantError `layers.key` for a key that is here already.
   */
  add(key: string, lease: HeapLease): void {
    if (this.#entries.has(key)) throw new InvariantError('layers.key');
    this.#entries.set(key, { lease, holders: 1 });
  }

  /**
   * Ends a hold.
   *
   * @throws InvariantError `layers.hold` for a layer that nobody holds.
   */
  release(key: string): void {
    const entry = this.#entries.get(key);
    if (entry === undefined || entry.holders === 0) throw new InvariantError('layers.hold');
    entry.holders -= 1;
  }

  /** Bytes of the heap; gives back the oldest layers that nobody holds until there is room. */
  allocate(bytes: number, owner: number): HeapLease | undefined {
    for (;;) {
      const lease = this.#heap.allocate(bytes, owner);
      if (lease !== undefined || !this.#dropOldest()) return lease;
    }
  }

  /** Ends the lease of bytes that never became a layer. */
  free(lease: HeapLease): void {
    this.#heap.release(lease);
  }

  /** Gives back every layer that nobody holds. */
  clear(): void {
    while (this.#dropOldest());
  }

  /** How many layers there are, and their bytes. */
  usage(): { readonly layers: number; readonly bytes: number } {
    let bytes = 0;
    for (const { lease } of this.#entries.values()) bytes += lease.bytes;
    return { layers: this.#entries.size, bytes };
  }

  #dropOldest(): boolean {
    for (const [key, { lease, holders }] of this.#entries) {
      if (holders > 0) continue;
      this.#entries.delete(key);
      this.#heap.release(lease);
      return true;
    }
    return false;
  }
}
