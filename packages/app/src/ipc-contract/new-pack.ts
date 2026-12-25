/**
 * The channels of "New pack from files" (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the `newPack:*` channels, the event `newPack:progress` and what the window learns of a file.
 * Does not own: reading files or building (`../main/pack-builder/`), the finished pack (`packs.ts`) or the
 * folder it goes into, which `library:addRoot` adds (`library.ts`); adding heights to the open pack, which
 * takes files that these channels read (`packs:addHeights`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the window names a file by the number that main gave it, never by a path. Main shows its own
 * dialog, and for what was dropped the preload asks Electron where it lies; the page neither chooses a
 * path nor sees one. The one text that comes from a program, `details`, has every path cut out by main.
 */
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';

const Count = z.number().check(z.int(), z.gte(0));
/** The number that main gave a file. */
export const FileId = z.number().check(z.int(), z.positive());
const Millimetres = z.number().check(z.int(), z.positive());

/** The most files of one pack. */
export const MAX_FILES = 200;

/** West, south, east and north, in WGS 84 degrees. */
const Box = z.tuple([
  z.number().check(z.gte(-180), z.lte(180)),
  z.number().check(z.gte(-90), z.lte(90)),
  z.number().check(z.gte(-180), z.lte(180)),
  z.number().check(z.gte(-90), z.lte(90)),
]);

/** What is said about the origin of a file. The person may change every text. */
export const SourceText = z.strictObject({
  title: z.string().check(z.maxLength(200)),
  licence: z.string().check(z.maxLength(120)),
  attribution: z.string().check(z.maxLength(300)),
});

const facts = {
  id: FileId,
  /** The name of the file; for one from a zip, the name of the zip first. */
  name: z.string(),
};
const usable = { ...facts, box: Box, source: SourceText };

/** What the window learns of one file. */
const NewPackFile = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('heights'),
    ...usable,
    crs: z.string(),
    cellMm: Millimetres,
    minM: z.number(),
    maxM: z.number(),
    /** Such as `EPSG:3855`; `null` when the file does not say from where its heights are measured. */
    verticalDatum: z.nullable(z.string()),
    /** The error that the publisher states; `null` when nothing is known. */
    verticalErrorMm: z.nullable(Count),
  }),
  z.strictObject({
    kind: z.literal('features'),
    ...usable,
    isOpenStreetMap: z.boolean(),
    holds: z.array(z.enum(['building', 'landcover', 'place', 'road', 'water', 'waterway'])),
  }),
  z.strictObject({
    kind: z.literal('picture'),
    ...usable,
    crs: z.string(),
    cellMm: Millimetres,
  }),
  z.strictObject({
    kind: z.literal('unusable'),
    ...facts,
    reason: z.enum(['unreadable', 'no-position', 'unknown-features', 'empty', 'finished-pack']),
  }),
]);

/** What the window learns of one file. */
export type NewPackFile = z.infer<typeof NewPackFile>;

/**
 * What the files are for: a new pack, or better heights for the pack that is open. Each has its own files
 * in main, and stopping the one leaves the other alone.
 */
const Purpose = z.enum(['pack', 'heights']);
/** What the files are for. */
export type FilesPurpose = z.infer<typeof Purpose>;

/** The files that were added now; one that was there before comes with the number it has. */
const AddedFiles = z.strictObject({ files: z.array(NewPackFile).check(z.maxLength(MAX_FILES)) });

/** `newPack:chooseFiles`: main asks for files and reads what they hold. */
export const newPackChooseFiles = defineChannel({
  name: CHANNEL_NAMES.newPackChooseFiles,
  request: z.strictObject({ purpose: Purpose }),
  response: AddedFiles,
});

/** `newPack:addDropped`: reads what the files and folders hold that were dropped on the window. */
export const newPackAddDropped = defineChannel({
  name: CHANNEL_NAMES.newPackAddDropped,
  request: z.strictObject({
    purpose: Purpose,
    paths: z
      .array(z.string().check(z.minLength(1), z.maxLength(32_767)))
      .check(z.minLength(1), z.maxLength(MAX_FILES)),
  }),
  response: AddedFiles,
});

const FileIds = z.array(FileId).check(z.maxLength(MAX_FILES));

/**
 * `newPack:preview`: what a pack of these files would be in this area, and on request a shaded picture
 * of their heights.
 */
export const newPackPreview = defineChannel({
  name: CHANNEL_NAMES.newPackPreview,
  request: z.strictObject({
    purpose: Purpose,
    files: FileIds,
    area: Box,
    /** The library folder that the pack goes into; `null` is the application's own. */
    rootId: z.nullable(FileId),
    picture: z.nullable(
      z.strictObject({ box: Box, width: z.number().check(z.int(), z.gte(16), z.lte(1024)) }),
    ),
  }),
  response: z.strictObject({
    /** `null` for an area that no pack can have: too large, or without heights. */
    size: z.nullable(
      z.strictObject({
        utmZone: z.number().check(z.int()),
        widthM: Count,
        heightM: Count,
        packBytes: Count,
        /** Needed while it is built, the pack included. */
        workBytes: Count,
        seconds: Count,
      }),
    ),
    freeBytes: Count,
    /** Rows from the north, 4 bytes a pixel: red, green, blue, alpha. */
    picture: z.nullable(
      z.strictObject({ width: Count, height: Count, rgba: z.instanceof(Uint8Array) }),
    ),
  }),
});

/** The steps of a build that the window shows, in their order. */
export const BUILD_STEPS = [
  'files',
  'heights',
  'grid',
  'contours',
  'features',
  'map',
  'check',
] as const;

/** What may keep a pack, or better heights for one, from being built. */
export const BuildFailureCode = z.enum([
  'no-space',
  'no-heights',
  'datums-apart',
  'too-large',
  'tools-missing',
  'failed',
]);
/** Why a pack was not built. */
export type BuildFailureCode = z.infer<typeof BuildFailureCode>;

/** `newPack:build`: answers when the pack is in the library, or with why it is not. */
export const newPackBuild = defineChannel({
  name: CHANNEL_NAMES.newPackBuild,
  request: z.strictObject({
    name: z.string().check(z.minLength(1), z.maxLength(100)),
    area: Box,
    files: z
      .array(z.strictObject({ id: FileId, source: SourceText }))
      .check(z.minLength(1), z.maxLength(MAX_FILES)),
    /** From where the heights of the files are measured that do not say so. */
    verticalDatum: z.string().check(z.maxLength(40)),
    verticalErrorMm: z.number().check(z.int(), z.gte(1), z.lte(100_000)),
    /** Whether that error is the publisher's or the person's own. */
    isPublishedError: z.boolean(),
    rootId: z.nullable(FileId),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({ outcome: z.literal('built'), item: z.number().check(z.int(), z.positive()) }),
    z.strictObject({
      outcome: z.literal('failed'),
      code: BuildFailureCode,
      /** What the programs said, without a path; for copying. */
      details: z.string(),
    }),
  ]),
});

/**
 * `newPack:cancel`: stops what is under way for one purpose and, with `forget`, forgets its files. Nothing
 * under way is not an error.
 */
export const newPackCancel = defineChannel({
  name: CHANNEL_NAMES.newPackCancel,
  request: z.strictObject({ purpose: Purpose, forget: z.boolean() }),
  response: z.strictObject({}),
});

/** The event main sends while it reads files or builds. */
export const newPackProgress = Object.freeze({
  name: EVENT_NAMES.newPackProgress,
  payload: z.strictObject({
    purpose: Purpose,
    progress: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('reading'), done: Count, total: Count }),
      z.strictObject({ kind: z.literal('building'), step: z.enum(BUILD_STEPS) }),
    ]),
  }),
});

/** How far main is. */
export type NewPackProgress = z.infer<typeof newPackProgress.payload>['progress'];
/** A step of a build. */
export type BuildStep = (typeof BUILD_STEPS)[number];
