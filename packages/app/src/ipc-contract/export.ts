/**
 * The channel that saves what the planner exports (M2 plan, T60).
 *
 * @remarks
 * Owns: `export:saveFile`, the kinds of files it takes and their largest size.
 * Does not own: the save dialog and the writing (`../main/export/save-file.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: main asks the person where to save with its own dialog, so no path crosses IPC. The renderer
 * proposes a name, from which main takes out whatever could lead elsewhere, and main sets the extension.
 */
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** What can be saved: a picture, a table that a spreadsheet opens, or drawings for other map programs. */
export const EXPORT_KINDS = ['png', 'csv', 'geojson', 'kml', 'gpx'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** UNITS: bytes. A picture of a chart has well under one million, the longest table about one. */
export const MAX_EXPORT_BYTES = 16 * 1024 * 1024;

/** `export:saveFile`: asks where to save and writes the bytes there; `saved` is false after "Cancel". */
export const exportSaveFile = defineChannel({
  name: CHANNEL_NAMES.exportSaveFile,
  request: z.strictObject({
    kind: z.enum(EXPORT_KINDS),
    /** The proposed name, without an extension. */
    name: z.string().check(z.minLength(1), z.maxLength(200)),
    bytes: z
      .instanceof(Uint8Array)
      .check(z.refine(({ byteLength }) => byteLength > 0 && byteLength <= MAX_EXPORT_BYTES)),
  }),
  response: z.strictObject({ saved: z.boolean() }),
});
