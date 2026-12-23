/**
 * The one message of the GPU probe worker (M0 plan 7.6).
 *
 * @remarks
 * Owns: `GpuProbeRequest`, parsed as it arrives (STD-TS-17). The reply is the `webgpu` entry of the
 * hardware profile (`GpuProbe` of `@miltiadis/domain`).
 * Does not own: the envelope around them (`protocol.ts`) or the work (`gpu-probe/`).
 * Runs in: Web Worker; the window imports the type only.
 */
import * as z from 'zod/mini';

/** A request to the GPU probe worker. */
export const GpuProbeRequest = z.strictObject({ kind: z.literal('probe') });
/** A parsed request. */
export type GpuProbeRequest = z.infer<typeof GpuProbeRequest>;
