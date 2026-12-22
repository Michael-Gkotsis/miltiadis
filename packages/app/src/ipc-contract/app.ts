/**
 * The channel about the application itself (M0 plan 7.4).
 *
 * @remarks
 * Owns: `app:getBuildInfo`: the build manifest plus the versions of the running runtime.
 * Does not own: writing the manifest (`@miltiadis/tools`) or answering the channel (`../main/ipc/handlers/app.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 */
import { BuildManifest, HardwareProfile } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** `app:getBuildInfo`. */
export const getBuildInfo = defineChannel({
  name: CHANNEL_NAMES.getBuildInfo,
  request: z.strictObject({}),
  response: z.strictObject({ ...BuildManifest.shape, runtime: HardwareProfile.shape.runtime }),
});
