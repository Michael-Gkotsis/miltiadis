/**
 * The messages of the probe worker (M0 plan 7.6).
 *
 * @remarks
 * Owns: `ProbeRequest`, parsed as it arrives (STD-TS-17), and `ProbeReply`.
 * Does not own: the envelope around them (`protocol.ts`) or the work (`probe.worker.ts`, `probe/`).
 * Runs in: Web Worker; the window imports the types only.
 *
 * Beyond the plan's list: `create-memory` (the window may not run engine code, so a worker makes the
 * shared memory that the window then hands to the others) and `golden` (the digest matrix of plan
 * 10.3), `reserve` (one untouched memory of 1 GiB, held during a step, for main's commit question),
 * `loop`, `calibration` and `sustained` (4.8, 4.9). `stack-stress` also reports a trap and a bad status. A part of the profile leaves out the
 * field that only main can fill.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import type { GoldenResult } from '@miltiadis/sim';
import type { SelfTestResult, StackStressResult } from '@miltiadis/terrain/kernels';
import * as z from 'zod/mini';

const count = z.int().check(z.gte(0));

/** A request to the probe worker. `attach` comes before `golden` and `stack-stress`. */
export const ProbeRequest = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('isolation') }),
  z.strictObject({ kind: z.literal('create-memory') }),
  z.strictObject({
    kind: z.literal('attach'),
    module: z.instanceof(WebAssembly.Module),
    memory: z.instanceof(WebAssembly.Memory),
  }),
  z.strictObject({ kind: z.literal('golden') }),
  z.strictObject({
    kind: z.literal('stack-stress'),
    depth: count,
    rounds: count,
    privateStack: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('buffers'), capBytes: count }),
  z.strictObject({
    kind: z.literal('ranged-read'),
    url: z.string(),
    fileBytes: count,
    seed: count,
  }),
  z.strictObject({ kind: z.literal('scaling-step'), ms: count }),
  z.strictObject({ kind: z.literal('reserve') }),
  z.strictObject({ kind: z.literal('calibration') }),
  z.strictObject({
    kind: z.literal('loop'),
    loop: z.enum(['sightLine', 'astar', 'threefry', 'recordEncode']),
    ms: count,
    warmUpMs: count,
  }),
  z.strictObject({ kind: z.literal('sustained'), windows: count, windowMs: count }),
]);
/** A parsed request. */
export type ProbeRequest = z.infer<typeof ProbeRequest>;

/** The worker's part of the buffer measurements; main adds what only it can see. */
export type BuffersPart = Omit<HardwareProfile['buffers'], 'commitChargedOnReserve'>;
/** The worker's part of the file measurements; the utility process adds its own. */
export type RangedReadPart = Omit<HardwareProfile['rangedRead'], 'nodeReadIntoShared'>;

/** The answer to a request: the reply of the same kind, or `failed` with the step and its code. */
export type ProbeReply =
  | {
      readonly kind: 'isolation';
      readonly crossOriginIsolated: boolean;
      readonly sharedArrayBuffer: boolean;
    }
  | { readonly kind: 'create-memory'; readonly memory: WebAssembly.Memory }
  | { readonly kind: 'attach'; readonly workerIndex: number; readonly selfTest: SelfTestResult }
  | ({ readonly kind: 'golden' } & GoldenResult)
  | ({ readonly kind: 'stack-stress' } & StackStressResult)
  | { readonly kind: 'buffers'; readonly part: BuffersPart }
  | { readonly kind: 'ranged-read'; readonly part: RangedReadPart }
  | { readonly kind: 'scaling-step'; readonly blocks: number }
  /** `ok` is false when the runtime refused the memory. */
  | { readonly kind: 'reserve'; readonly ok: boolean }
  | { readonly kind: 'calibration'; readonly part: HardwareProfile['calibration'] }
  | { readonly kind: 'loop'; readonly nsPerOp: number }
  /** Per window, the rounds of the four loops (`SUSTAINED_ROUND`) that this worker did in a second. */
  | { readonly kind: 'sustained'; readonly roundsPerS: readonly number[] }
  | { readonly kind: 'failed'; readonly step: ProbeRequest['kind']; readonly code: string };
