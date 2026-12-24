/**
 * The channels about the application itself (M0 plan 7.4).
 *
 * @remarks
 * Owns: `app:getBuildInfo`: the build manifest plus what the running application adds: the versions
 * of its runtime, the version of its catalogue and its data folder, all shown in the diagnostics dialog;
 * and `app:restart`, the way out of a background fault.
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
  response: z.strictObject({
    ...BuildManifest.shape,
    runtime: HardwareProfile.shape.runtime,
    /** The migration the catalogue is at; `null` when the database did not open. */
    catalogueVersion: z.nullable(z.number().check(z.int(), z.gte(0))),
    /** SECURITY: for the screen only; it can hold the person's account name (STD-LOG-02). */
    dataFolder: z.string(),
  }),
});

/** `app:restart`: main quits by its normal path and starts the application again. */
export const appRestart = defineChannel({
  name: CHANNEL_NAMES.appRestart,
  request: z.strictObject({}),
  response: z.strictObject({}),
});
