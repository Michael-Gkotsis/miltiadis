/**
 * The hardware probe channels (M0 plan 2.7, 7.4).
 *
 * @remarks
 * Owns: `probe:begin`, `probe:sample`, `probe:finish` and the partial profile they carry.
 * Does not own: the probe itself or answering the channels (M00-T22).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * The plan calls the two parts partial profiles without giving their fields. `UtilityProbePart` is what
 * main and its utility process knew before the window began, and what the window needs from it.
 * `RendererProbePart` is every entry that the window measures; main adds the rest of the profile.
 */
import { HardwareProfile } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

const profile = HardwareProfile.shape;
const buffers = profile.buffers.shape;
const rangedRead = profile.rangedRead.shape;
const workers = profile.workers.shape;

/** What `probe:begin` already knows. */
const UtilityProbePart = z.strictObject({
  /** The sustained run needs mains power (M0 plan 4.9). */
  onBattery: z.boolean(),
  nodeReadIntoShared: rangedRead.nodeReadIntoShared,
  utilityWorkerThreads: workers.utilityWorkerThreads,
});

/** What the window measured. */
export const RendererProbePart = z.strictObject({
  isolation: profile.isolation,
  buffers: z.strictObject({
    maxSingleSharedBytes: buffers.maxSingleSharedBytes,
    maxTotalSharedBytes: buffers.maxTotalSharedBytes,
    maxWasmSharedPages: buffers.maxWasmSharedPages,
    atLimit: buffers.atLimit,
  }),
  rangedRead: z.strictObject({
    fileBytes: rangedRead.fileBytes,
    sequentialMbPerS: rangedRead.sequentialMbPerS,
    range64kP50Ms: rangedRead.range64kP50Ms,
    range64kP95Ms: rangedRead.range64kP95Ms,
  }),
  workers: z.strictObject({ scaling: workers.scaling, knee: workers.knee }),
  graphics: profile.graphics,
  webgpu: profile.webgpu,
  frame: profile.frame,
  calibration: profile.calibration,
  kernelLoops: profile.kernelLoops,
  sustained: profile.sustained,
});
/** The window's part of a hardware profile. */
export type RendererProbePart = z.infer<typeof RendererProbePart>;

/**
 * `probe:begin`. `probeUrl` is the one probe file under `app://bundle`, never a path on disk. A probe that
 * was left unfinished is dropped; a marker of an attempt that ended the process lowers `capBytes`.
 */
export const probeBegin = defineChannel({
  name: CHANNEL_NAMES.probeBegin,
  request: z.strictObject({}),
  response: z.strictObject({
    probeUrl: z.literal('~probe/probe.bin'),
    fileBytes: z.number().check(z.int(), z.gte(0)),
    capBytes: z.number().check(z.int(), z.gte(0)),
    utilityPart: UtilityProbePart,
  }),
});

/**
 * `probe:sample`: memory figures of the running processes at a named step of the probe worker. Main
 * leaves a marker for the step, so that an attempt that ends the process is known at the next start;
 * the label `clear` removes it, after the last attempt and when the probe is cancelled.
 * `rendererPrivateBytes` is 0 where the system does not give the figure (Linux).
 */
export const probeSample = defineChannel({
  name: CHANNEL_NAMES.probeSample,
  request: z.strictObject({ label: z.string().check(z.maxLength(120)) }),
  response: z.strictObject({
    rendererPrivateBytes: z.number().check(z.int(), z.gte(0)),
    freeBytes: z.number().check(z.int(), z.gte(0)),
  }),
});

/** `probe:finish`: the renderer hands over its part and gets the whole, validated profile. */
export const probeFinish = defineChannel({
  name: CHANNEL_NAMES.probeFinish,
  request: z.strictObject({ rendererPart: RendererProbePart }),
  response: HardwareProfile,
});
