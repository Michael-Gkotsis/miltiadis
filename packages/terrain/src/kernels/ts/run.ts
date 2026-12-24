/**
 * What a TypeScript kernel call is before its frame: a function of the record alone.
 *
 * @remarks
 * Owns: `Run`, `Done`.
 * Does not own: the frame, which checks the record, writes `lastError` and adds the counters
 * (`kernel-set.ts`).
 * Runs in: every runtime. Types only.
 */
import type { ReadField } from '../regions.ts';

/** What a kernel did: its status, and by slot what it adds to the counters. */
export type Done = readonly [
  status: number,
  counts?: readonly (readonly [slot: number, n: number])[],
];

/** Runs the kernel on the record that `read` reads. */
export type Run = (read: ReadField) => Done;
