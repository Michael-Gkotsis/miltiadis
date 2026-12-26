/**
 * The channels that save what the planner exports (M2 plan, T60 and T102).
 *
 * @remarks
 * Owns: `export:saveFile` for a file in one message and `export:video` for one in pieces, the kinds of
 * files they take and their largest sizes.
 * Does not own: the save dialog and the writing (`../main/export/`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: main asks the person where to save with its own dialog, so no path crosses IPC. The renderer
 * proposes a name, from which main takes out whatever could lead elsewhere, and main sets the extension.
 */
import * as z from 'zod/mini';
import { defineChannel, type RequestOf } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** What can be saved: a picture of dots or of shapes, a table that a spreadsheet opens, drawings for other map programs, or the points of a map sheet for QGIS. */
export const EXPORT_KINDS = ['png', 'svg', 'csv', 'geojson', 'kml', 'gpx', 'points'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** UNITS: bytes. A picture of the map with 3,840 x 2,160 dots has about 15 million, at most four to a dot. */
export const MAX_EXPORT_BYTES = 64 * 1024 * 1024;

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

/** What is saved in pieces: a video, or a ZIP file with a picture for each of its steps. */
export const VIDEO_KINDS = ['webm', 'mp4', 'zip'] as const;
export type VideoKind = (typeof VIDEO_KINDS)[number];

/** UNITS: bytes. One piece of a video; the page cuts what is longer. */
export const MAX_VIDEO_PIECE_BYTES = 8 * 1024 * 1024;

/** Which saving a step is of: the page numbers them, and a step of an earlier one does nothing to a later one. */
const id = z.int().check(z.minimum(1));
const piece = z
  .instanceof(Uint8Array)
  .check(z.refine(({ byteLength }) => byteLength > 0 && byteLength <= MAX_VIDEO_PIECE_BYTES));

/**
 * `export:video`: writes a video in pieces while it is made. `begin` asks where to save, `append` adds
 * at the end, `patch` writes again what is there already (sizes that only the end tells), and the file
 * has its name only after `finish`. One video at a time: `begin` gives up an unfinished one.
 */
export const exportVideo = defineChannel({
  name: CHANNEL_NAMES.exportVideo,
  request: z.strictObject({
    step: z.discriminatedUnion('do', [
      z.strictObject({
        do: z.literal('begin'),
        id,
        kind: z.enum(VIDEO_KINDS),
        /** The proposed name, without an extension. */
        name: z.string().check(z.minLength(1), z.maxLength(200)),
      }),
      z.strictObject({ do: z.literal('append'), id, bytes: piece }),
      z.strictObject({
        do: z.literal('patch'),
        id,
        offset: z.int().check(z.minimum(0)),
        bytes: piece,
      }),
      z.strictObject({ do: z.literal('finish'), id }),
      z.strictObject({ do: z.literal('abort'), id }),
    ]),
  }),
  /** Whether it was done; false for a `begin` that the person cancelled. */
  response: z.strictObject({ done: z.boolean() }),
});

/** One step of saving a video. */
export type VideoSaveStep = RequestOf<typeof exportVideo>['step'];
