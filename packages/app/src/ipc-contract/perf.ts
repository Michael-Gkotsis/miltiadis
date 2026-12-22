/**
 * The performance mark channel (M0 plan 7.4).
 *
 * @remarks
 * Owns: `perf:mark`.
 * Does not own: answering it (`../main/ipc/handlers/perf.ts`) or sending it (the renderer's `app/map-host`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 */
import { z } from 'zod';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** `perf:mark`. `tMs` is the renderer's own clock at the mark, in milliseconds. */
export const perfMark = defineChannel({
  name: CHANNEL_NAMES.perfMark,
  request: z.strictObject({
    name: z.enum(['first-map-frame', 'shell-mounted']),
    tMs: z.number().nonnegative(),
  }),
  response: z.strictObject({ sinceProcessStartMs: z.number().nonnegative() }),
});
