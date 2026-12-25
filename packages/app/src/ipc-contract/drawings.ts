/**
 * The channel that opens a file with drawings of another map program (M2 plan, T128).
 *
 * @remarks
 * Owns: `drawings:openFile`, and why a file is not opened.
 * Does not own: the dialog and the reading (`../main/exchange/drawing-file.ts`), or what the file says,
 * which the window reads (`@miltiadis/domain/exchange`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: main asks the person for the file with its own dialog, so no path crosses IPC; the answer has
 * the name of the file without its folder. The owner approved the channel, 25 December 2026, 13:41 UTC.
 */
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** Why the file was not opened: `no-kml` is a zip without a KML file in it. */
export const DRAWING_FILE_FAULTS = ['too-large', 'damaged', 'no-kml'] as const;
export type DrawingFileFault = (typeof DRAWING_FILE_FAULTS)[number];

/** `drawings:openFile`: asks for a file and gives its bytes, those of the KML for a KMZ. */
export const drawingsOpenFile = defineChannel({
  name: CHANNEL_NAMES.drawingsOpenFile,
  request: z.strictObject({}),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({ outcome: z.literal('cancelled') }),
    z.strictObject({
      outcome: z.literal('refused'),
      name: z.string(),
      fault: z.enum(DRAWING_FILE_FAULTS),
    }),
    z.strictObject({
      outcome: z.literal('opened'),
      /** Without the folder. */
      name: z.string(),
      bytes: z.instanceof(Uint8Array),
    }),
  ]),
});
