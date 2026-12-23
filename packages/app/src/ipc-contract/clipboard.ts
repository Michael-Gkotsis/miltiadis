/**
 * The clipboard channel (M1 plan 7.4, 11).
 *
 * @remarks
 * Owns: `clipboard:writeText`.
 * Does not own: writing to the clipboard (`../main/ipc/handlers/clipboard.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the clipboard is written and never read: there is no channel that reads it. A request is
 * text alone, at most 200 characters, which holds a reference or a short figure and no document.
 */
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** `clipboard:writeText`: puts plain text on the clipboard. */
export const clipboardWriteText = defineChannel({
  name: CHANNEL_NAMES.clipboardWriteText,
  request: z.strictObject({ text: z.string().check(z.minLength(1), z.maxLength(200)) }),
  response: z.strictObject({}),
});
