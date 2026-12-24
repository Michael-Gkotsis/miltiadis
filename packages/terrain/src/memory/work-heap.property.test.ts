import { FIXED_BYTES } from '@miltiadis/domain/layout';
import { ceil, min } from '@miltiadis/domain/det-math';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createTerrainMemory } from './create-memory.ts';
import { createWorkHeap, type HeapLease } from './work-heap.ts';

const PAGE = 65_536;
const PAGES = 600;

test(
  'the work heap never hands out a byte twice, fills the smallest gap that fits, and is whole again when all is released',
  { tags: ['determinism'] },
  () => {
    const memory = createTerrainMemory({ poolBlocks: 1, heapPages: PAGES });
    if (!memory.ok) throw new Error(memory.error.code);
    const heap = createWorkHeap(memory.value);
    const base = FIXED_BYTES + 8 * PAGE;
    const random = seededInts(5);
    /** The model: who holds each page, 0 for nobody. */
    const holder = new Array<number>(PAGES).fill(0);
    const held = new Map<number, HeapLease>();
    /** Lengths of the runs of free pages. */
    const gaps = (): number[] =>
      holder
        .map((id) => (id === 0 ? '.' : '#'))
        .join('')
        .split('#')
        .map((run) => run.length);
    let refused = 0;

    for (let id = 1; id <= 6000; id += 1) {
      if (random.below(100) < 52) {
        const bytes = 1 + random.below(random.below(8) === 0 ? 200 * PAGE : 3 * PAGE);
        const pages = ceil(bytes / PAGE);
        const fitting = gaps().filter((gap) => gap >= pages);
        const lease = heap.allocate(bytes, id);
        if (lease === undefined) {
          refused += 1;
          expect(fitting.length === 0 || held.size === 255).toBe(true);
          continue;
        }
        const first = (lease.offset - base) / PAGE;
        const range = holder.slice(first, first + pages);
        expect(lease.bytes).toBe(pages * PAGE);
        expect(range.length === pages && range.every((other) => other === 0)).toBe(true);
        let gap = pages;
        for (let at = first - 1; at >= 0 && holder[at] === 0; at -= 1) gap += 1;
        for (let at = first + pages; at < PAGES && holder[at] === 0; at += 1) gap += 1;
        expect(gap).toBe(min(...fitting));
        holder.fill(id, first, first + pages);
        held.set(id, lease);
      } else if (held.size > 0) {
        const [owner, lease] = [...held][random.below(held.size)] ?? [0, { offset: 0, bytes: 0 }];
        heap.release(lease);
        held.delete(owner);
        holder.forEach((other, at) => {
          if (other === owner) holder[at] = 0;
        });
      }
      const used = holder.filter((other) => other !== 0).length;
      expect(heap.usage()).toEqual({ usedBytes: used * PAGE, totalBytes: PAGES * PAGE });
    }
    expect(refused).toBeGreaterThan(0);
    for (const lease of held.values()) heap.release(lease);
    const whole = heap.allocate(PAGES * PAGE, 1);
    expect(whole).toEqual({ offset: base, bytes: PAGES * PAGE });
    expect(() => {
      heap.release({ offset: base, bytes: PAGE });
    }).toThrow('heap.lease');
  },
);
