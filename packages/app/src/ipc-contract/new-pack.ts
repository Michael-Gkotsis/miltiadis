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
import { DRAWING_LAYERS_MAX, PACK_ATTRIBUTION_MAX, PACK_SHAPES } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { MountId } from './mount-id.ts';
import { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';

const Count = z.number().check(z.int(), z.gte(0));
/** The number that main gave a file. */
export const FileId = z.number().check(z.int(), z.positive());
const Millimetres = z.number().check(z.int(), z.positive());

/** The most files of one pack: sheets of 1 km for an area of 45 km by 45 km. */
export const MAX_FILES = 2000;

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
  attribution: z.string().check(z.maxLength(PACK_ATTRIBUTION_MAX)),
});

/** What a planner may say that the shapes of a file are, when the file does not say it. */
const Shapes = z.enum([...PACK_SHAPES, 'height']);
/** What a file with heights shows: the ground, what stands on it too, or how high the trees stand above it. */
const HeightsRole = z.enum(['ground', 'surface', 'canopy']);
/** What a file with heights shows. */
export type HeightsRole = z.infer<typeof HeightsRole>;

/** The height of a building with only an outline and of one floor, up to what a pack can hold (63.5 m). */
const BuildingHeights = z.strictObject({
  typicalMm: Millimetres.check(z.lte(63_500)),
  floorMm: Millimetres.check(z.lte(63_500)),
});

/** What shapes may be. */
export type Shapes = z.infer<typeof Shapes>;

const facts = {
  id: FileId,
  /** The name of the file; for one from a zip, the name of the zip first. */
  name: z.string(),
};
const usable = { ...facts, box: Box, source: SourceText };

/** What is known of heights, whatever gives them. */
const heightFacts = {
  crs: z.string(),
  cellMm: Millimetres,
  minM: z.number(),
  maxM: z.number(),
  /** Such as `EPSG:3855`; `null` when the file does not say from where its heights are measured. */
  verticalDatum: z.nullable(z.string()),
  /** The error that the publisher states; `null` when nothing is known. */
  verticalErrorMm: z.nullable(Count),
  /** What gives the heights: cells, laser points, those whose ground nobody marked, lines or single points. */
  from: z.enum(['cells', 'laser', 'laser-unmarked', 'lines', 'points']),
  /** The error that was found between laser points, lines or points; `null` for cells, or when unknown. */
  foundErrorMm: z.nullable(Count),
};
/** Buildings by what a file says of their height. */
const BuildingCounts = z.strictObject({
  withHeight: Count,
  withFloors: Count,
  withNeither: Count,
});

/** What a layer of a drawing shows, as the person says it; `null` leaves it out. */
const LayerAnswer = z.strictObject({
  name: z.string().check(z.minLength(1), z.maxLength(255)),
  shapes: z.nullable(Shapes),
});
/** What a layer of a drawing shows, as the person says it. */
export type LayerAnswer = z.infer<typeof LayerAnswer>;
const LayerAnswers = z.array(LayerAnswer).check(z.maxLength(DRAWING_LAYERS_MAX));

/** What the window learns of one file. */
const NewPackFile = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('heights'),
    ...usable,
    ...heightFacts,
    /** What the person may say that lines or points are; empty for anything else. */
    mayBe: z.array(Shapes),
  }),
  z.strictObject({
    kind: z.literal('features'),
    ...usable,
    isOpenStreetMap: z.boolean(),
    holds: z.array(z.enum(['building', 'landcover', 'place', 'road', 'water', 'waterway'])),
    /** Its buildings by what it says of their height; `null` without any, or in a file too large to count. */
    buildings: z.nullable(BuildingCounts),
    /** What the person may say instead. */
    mayBe: z.array(Shapes),
    /** The layers in it that a pack has no use for, or whose shapes nothing names. */
    leftOut: z.array(z.string()),
  }),
  z.strictObject({
    kind: z.literal('picture'),
    ...usable,
    crs: z.string(),
    cellMm: Millimetres,
  }),
  z.strictObject({
    kind: z.literal('drawing'),
    ...usable,
    crs: z.string(),
    layers: z.array(
      z.strictObject({
        name: z.string(),
        /** How many of each it holds; a closed line is an area. */
        points: Count,
        lines: Count,
        areas: Count,
        hasHeights: z.boolean(),
        /** What it shows, as said or by its name; `null` when it is not used. */
        shapes: z.nullable(Shapes),
        mayBe: z.array(Shapes),
      }),
    ),
    /** Of its used layers; `null` when none gives heights. */
    heights: z.nullable(z.strictObject({ box: Box, ...heightFacts })),
    /** `null` without buildings. */
    buildings: z.nullable(BuildingCounts),
  }),
  z.strictObject({
    kind: z.literal('unusable'),
    ...facts,
    reason: z.enum([
      'unreadable',
      'no-position',
      /** It has coordinates and does not say in which system: the person can. */
      'no-system',
      'unknown-features',
      'empty',
      'finished-pack',
      /** Its pixels come in one piece that is too large to unpack. */
      'one-piece',
      /** No map is made of it, such as a 3D model or a working file of a program. */
      'no-map',
      /** A grid of something else, such as warmth or how green the plants are. */
      'no-heights',
    ]),
    /** How many more files of the same sort it stands for, such as the photographs of a survey. */
    others: Count,
    /** What its shapes may be, for the person to say; empty where that does not help. */
    mayBe: z.array(Shapes),
  }),
]);

/** What the window learns of one file. */
export type NewPackFile = z.infer<typeof NewPackFile>;
/** What the window learns of a file with heights. */
export type NewPackHeights = Extract<NewPackFile, { kind: 'heights' }>;
/** What the window learns of a drawing. */
export type NewPackDrawing = Extract<NewPackFile, { kind: 'drawing' }>;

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

/**
 * `newPack:addKept`: reads the files that an open pack kept, to make another pack of them. What was there
 * before is forgotten.
 */
export const newPackAddKept = defineChannel({
  name: CHANNEL_NAMES.newPackAddKept,
  request: z.strictObject({ mountId: MountId }),
  response: z.strictObject({
    files: z
      .array(
        z.strictObject({
          file: NewPackFile,
          role: HeightsRole,
          /** What the person said of it when the pack was made. */
          crs: z.nullable(z.string()),
          shapes: z.nullable(Shapes),
          layers: LayerAnswers,
        }),
      )
      .check(z.maxLength(MAX_FILES)),
    /** The answers with which the pack was made. */
    answers: z.strictObject({
      area: Box,
      /** From where heights count whose files do not say so; `null` when all say it. */
      verticalDatum: z.nullable(z.string()),
      /** Of the finest heights, as it was typed; `null` when the pack states none. */
      verticalErrorMm: z.nullable(Count),
      /** `null` for a pack without estimated buildings. */
      buildingHeights: z.nullable(BuildingHeights),
    }),
  }),
});

/**
 * `newPack:answer`: reads one file again with what the person says of it. A system counts only where the
 * file names none.
 */
export const newPackAnswer = defineChannel({
  name: CHANNEL_NAMES.newPackAnswer,
  request: z.strictObject({
    purpose: Purpose,
    id: FileId,
    crs: z.nullable(z.string().check(z.regex(/^EPSG:\d{4,6}$/))),
    shapes: z.nullable(Shapes),
    /** What single layers of a drawing show; those left out show what their names say. */
    layers: LayerAnswers,
  }),
  response: z.strictObject({ file: NewPackFile }),
});

const FileIds = z.array(FileId).check(z.maxLength(MAX_FILES));

/** What a pack of one quality costs. */
const Cost = z.strictObject({
  packBytes: Count,
  /** Needed while it is built, the pack included. */
  workBytes: Count,
  seconds: Count,
});

/** How much of the files a pack keeps: everything that its grid can hold, or less in less room. */
const Quality = z.enum(['exact', 'smaller']);
/** How much of the files a pack keeps. */
export type PackQuality = z.infer<typeof Quality>;

/**
 * `newPack:preview`: what a pack of these files would be in this area, and on request a shaded picture
 * of their heights.
 */
export const newPackPreview = defineChannel({
  name: CHANNEL_NAMES.newPackPreview,
  request: z.strictObject({
    purpose: Purpose,
    files: FileIds,
    /** Those that say how high trees stand: they are no ground, and are not drawn. */
    trees: FileIds,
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
        exact: Cost,
        smaller: Cost,
        /** The files themselves, which the pack may keep too. */
        originalBytes: Count,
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

/** How far heights of a pack are from those of the files; 95 of 100 are nearer than `p95Mm`. */
const Difference = z.strictObject({ p95Mm: Count, largestMm: Count });

/** A finished pack beside the files that it was made of. */
const Compared = z.strictObject({
  bytes: Count,
  /** Whether its pictures hold every pixel of the files; `null` without pictures. */
  hasEveryPixel: z.nullable(z.boolean()),
  /** Its ground. */
  heights: z.nullable(Difference),
  /** Its trees and buildings; `null` for a pack without them. */
  surface: z.nullable(Difference),
  /** Files that it keeps as they were. */
  originals: Count,
  /** Files that it does not keep although that was asked, because they only name others. */
  leftOut: z.array(z.string()),
});
/** A finished pack beside the files that it was made of. */
export type Compared = z.infer<typeof Compared>;

/** `newPack:build`: answers when the pack is in the library, or with why it is not. */
export const newPackBuild = defineChannel({
  name: CHANNEL_NAMES.newPackBuild,
  request: z.strictObject({
    name: z.string().check(z.minLength(1), z.maxLength(100)),
    area: Box,
    files: z
      .array(
        z.strictObject({
          id: FileId,
          source: SourceText,
          /** `ground` for a file without heights. */
          role: HeightsRole,
        }),
      )
      .check(z.minLength(1), z.maxLength(MAX_FILES)),
    /** From where the heights of the files are measured that do not say so. */
    verticalDatum: z.string().check(z.maxLength(40)),
    verticalErrorMm: z.number().check(z.int(), z.gte(1), z.lte(100_000)),
    buildingHeights: BuildingHeights,
    /** Whether that error is the publisher's or the person's own. */
    isPublishedError: z.boolean(),
    quality: Quality,
    /** Whether the pack keeps the files themselves. */
    isKeepingFiles: z.boolean(),
    rootId: z.nullable(FileId),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({
      outcome: z.literal('built'),
      item: z.number().check(z.int(), z.positive()),
      compared: Compared,
    }),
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
