/**
 * The hardware probe channels (M0 plan 2.7, 7.4).
 *
 * @remarks
 * Owns: `probe:begin`, `probe:sample`, `probe:finish` and the partial profile they carry.
 * Does not own: the probe itself or answering the channels (M00-T22).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * The plan names the utility and renderer parts without giving their fields: each is "a partial
 * profile", which main merges and then validates whole. So a part is any set of the profile's
 * top-level entries, each held to its own schema. M00-T22 may narrow it.
 */
import { HardwareProfile } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

const ProbePart = z.partial(HardwareProfile);

/** `probe:begin`. `probeUrl` is the one probe file under `app://bundle`, never a path on disk. */
export const probeBegin = defineChannel({
  name: CHANNEL_NAMES.probeBegin,
  request: z.strictObject({}),
  response: z.strictObject({
    probeUrl: z.literal('~probe/probe.bin'),
    fileBytes: z.number().check(z.int(), z.gte(0)),
    capBytes: z.number().check(z.int(), z.gte(0)),
    utilityPart: ProbePart,
  }),
});

/** `probe:sample`: memory figures of the running processes at a named step. */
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
  request: z.strictObject({ rendererPart: ProbePart }),
  response: HardwareProfile,
});
