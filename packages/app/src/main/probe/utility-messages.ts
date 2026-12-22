/**
 * The messages of the probe utility process and its threads (M0 plan 2.4, 7.6).
 *
 * @remarks
 * Owns: `UtilityRequest`, parsed as it arrives (STD-TS-17), `UtilityReply` and `ThreadReport`.
 * Does not own: the work (`utility-entry.ts`, `utility-thread.ts`) or starting the process
 * (`utility-client.ts`).
 * Runs in: Electron main, the utility process and its threads.
 */
import type { ErrorFacts } from '@miltiadis/domain';
import type { GoldenResult } from '@miltiadis/sim';
import * as z from 'zod/mini';

const count = z.int().check(z.gte(0));

/** The one request a probe utility process answers. */
export const UtilityRequest = z.discriminatedUnion('kind', [
  // Threads that attach the kernels to one shared memory (S-04).
  z.strictObject({ kind: z.literal('threads'), kernelsFile: z.string(), threads: count }),
  // Ranges of the probe file read straight into a shared Wasm memory (S-10).
  z.strictObject({
    kind: z.literal('read-into-shared'),
    file: z.string(),
    fileBytes: count,
    seed: count,
  }),
]);
/** A parsed request. */
export type UtilityRequest = z.infer<typeof UtilityRequest>;

/** What one thread of the utility process found. */
export type ThreadReport =
  | {
      readonly ok: true;
      readonly workerIndex: number;
      readonly selfTestOk: boolean;
      readonly golden: GoldenResult;
    }
  | { readonly ok: false; readonly code: string };

/** The answer; `fault` is what nothing in the process caught, after which it ends. */
export type UtilityReply =
  | {
      readonly kind: 'threads';
      readonly reports: readonly ThreadReport[];
      /** One per thread; 0 for a thread that ended by itself with nothing left to do. */
      readonly exitCodes: readonly number[];
    }
  | {
      readonly kind: 'read-into-shared';
      /** Ranges whose every byte was right. */
      readonly right: number;
      readonly ranges: number;
    }
  | { readonly kind: 'fault'; readonly facts: ErrorFacts };
