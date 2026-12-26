/**
 * The channels of map sheets: a sheet is read, placed, kept beside the open pack and changed (M15-T04).
 *
 * @remarks
 * Owns: the `sheets:*` channels, what the window learns of a file, and the address of the view of a sheet.
 * Does not own: reading, drawing and building (`../main/sheets/`), the record of a sheet
 * (`@miltiadis/domain`) or how a project shows its sheets.
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * Main works on one sheet at a time: `sheets:choose` begins with a file, `sheets:prepare` makes what the
 * planner puts points on, and `sheets:build` puts it beside the pack.
 *
 * SECURITY: the window never learns a path. Main shows its own dialog, and for what was dropped the preload
 * asks Electron where it lies. What a program said comes without paths.
 */
import { MapSheetV1, MOST_SHEETS_SHOWN, SHEET_FORMATS } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel, type ResponseOf } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

const MountId = z.string().check(z.regex(/^[0-9a-f]{16}$/));
const { sheetId: SheetId, file, name, source, marking } = MapSheetV1.shape;
const Pixels = z.number().check(z.int(), z.positive());

/** The sheets beside a pack, in the order in which they were added. */
export const Sheets = z.array(MapSheetV1).check(z.maxLength(MOST_SHEETS_SHOWN));

/** Why a file gives no sheet, or a sheet was not built. */
export const SheetFault = z.enum([
  /** No format that a sheet can be made from. */
  'unknown',
  'damaged',
  /** A PDF with a password. */
  'locked',
  'too-large',
  /** The points give no place, or one as large as a country. */
  'no-place',
  /** The pieces of a cut sheet make no whole one. */
  'pieces',
  /** The file is not there any more. */
  'gone',
  /** The pack has as many sheets as it can take. */
  'too-many',
  'no-space',
  'tools-missing',
  'failed',
]);
/** Why a file gives no sheet, or a sheet was not built. */
export type SheetFault = z.infer<typeof SheetFault>;

const Refused = z.strictObject({
  outcome: z.literal('refused'),
  reason: SheetFault,
  /** What the programs said, without a path; for copying. */
  details: z.string(),
});

const FileFacts = z.strictObject({
  name: file.shape.name,
  format: z.enum(SHEET_FORMATS),
  bytes: file.shape.bytes,
});

/** `sheets:choose`: takes the file that a sheet is made from. `user.cancelled` when the dialog is closed. */
export const sheetsChoose = defineChannel({
  name: CHANNEL_NAMES.sheetsChoose,
  request: z.strictObject({
    from: z.discriminatedUnion('by', [
      z.strictObject({ by: z.literal('dialog') }),
      /** What the person dropped. SECURITY: the preload fills the path in, never the page. */
      z.strictObject({
        by: z.literal('drop'),
        path: z.string().check(z.minLength(1), z.maxLength(32_767)),
      }),
      /** The kept copy of a sheet that is placed anew. */
      z.strictObject({ by: z.literal('sheet'), mountId: MountId, sheetId: SheetId }),
    ]),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({ outcome: z.literal('pdf'), file: FileFacts, pages: Pixels }),
    z.strictObject({ outcome: z.literal('picture'), file: FileFacts }),
    /** A drawing that its program has to save as PDF first. */
    z.strictObject({
      outcome: z.literal('save-first'),
      program: z.enum(['coreldraw', 'opendocument']),
      name: z.string(),
    }),
    Refused,
  ]),
});

const { layersOff: LayersOff } = file.shape;
const PageNumber = z.number().check(z.int(), z.gte(1), z.lte(100_000));

/** `sheets:look`: a small picture of one page of the PDF, its size and its layers. */
export const sheetsLook = defineChannel({
  name: CHANNEL_NAMES.sheetsLook,
  request: z.strictObject({
    page: PageNumber,
    /** The layers that are left out; null for what the file itself shows. */
    layersOff: z.nullable(LayersOff),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({
      outcome: z.literal('page'),
      /** UNITS: points of 1/72 inch. */
      widthPt: z.number().check(z.positive()),
      heightPt: z.number().check(z.positive()),
      layers: z
        .array(z.strictObject({ id: z.string(), name: z.string(), isOn: z.boolean() }))
        .check(z.maxLength(1000)),
      /** A PNG. */
      picture: z.instanceof(Uint8Array),
    }),
    Refused,
  ]),
});

const Pair = z.tuple([z.number(), z.number()]);

/** `sheets:prepare`: draws the page, or reads the picture, and cuts it into tiles for the window. */
export const sheetsPrepare = defineChannel({
  name: CHANNEL_NAMES.sheetsPrepare,
  request: z.strictObject({
    /** The pack on which the sheet is to lie. */
    mountId: MountId,
    /** How a PDF is drawn; null for a picture. */
    drawing: z.nullable(
      z.strictObject({
        page: PageNumber,
        dpi: z.number().check(z.int(), z.gte(50), z.lte(1200)),
        layersOff: LayersOff,
      }),
    ),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({
      outcome: z.literal('ready'),
      widthPx: Pixels,
      heightPx: Pixels,
      /** The folder of its tiles, for `sheetTileUrl`. */
      view: z.string().check(z.regex(/^[0-9a-f]{8}$/)),
      /** The zoom of the view at which a pixel of a tile is one of the sheet. */
      lastZoom: z.number().check(z.int(), z.gte(0), z.lte(24)),
      /** Whether photographs in it were made smaller, because the memory did not reach. */
      isReduced: z.boolean(),
      own: z.nullable(
        z.discriminatedUnion('by', [
          z.strictObject({
            by: z.literal('file'),
            crs: z.string(),
            /** From the upper left one round: longitude and latitude, in degrees on WGS 84. */
            corners: z.array(Pair).check(z.length(4)),
          }),
          z.strictObject({
            by: z.literal('world-file'),
            corners: z.array(z.strictObject({ sheet: Pair, ground: Pair })).check(z.length(4)),
          }),
        ]),
      ),
    }),
    Refused,
  ]),
});

/** The edge of a tile of the view, in pixels. */
export const SHEET_VIEW_TILE_PX = 512;
/** The reserved first segment of the views of sheets. */
export const SHEET_VIEW_ROOT = '~sheet';

/** The address of one tile of the view, counted from the upper left corner of the sheet. */
export const sheetTileUrl = (view: string, zoom: number, column: number, row: number): string =>
  `app://bundle/${SHEET_VIEW_ROOT}/${view}/${String(zoom)}/${String(column)}/${String(row)}.webp`;

const Kept = { sheets: Sheets };

/** `sheets:build`: puts the prepared sheet beside the open pack, or in the place of one that is there. */
export const sheetsBuild = defineChannel({
  name: CHANNEL_NAMES.sheetsBuild,
  request: z.strictObject({
    mountId: MountId,
    /** The sheet that is placed anew; null for a new one. */
    replaces: z.nullable(SheetId),
    name,
    source,
    marking,
    placed: MapSheetV1.shape.placed,
    margin: MapSheetV1.shape.margin,
    isWhiteClear: MapSheetV1.shape.isWhiteClear,
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({ outcome: z.literal('built'), sheetId: SheetId, ...Kept }),
    Refused,
  ]),
});

/** `sheets:cancel`: stops what is under way and, with `forget`, forgets the file. */
export const sheetsCancel = defineChannel({
  name: CHANNEL_NAMES.sheetsCancel,
  request: z.strictObject({ forget: z.boolean() }),
  response: z.strictObject({}),
});

/** `sheets:change`: writes another name, source or marking into the record of a sheet. */
export const sheetsChange = defineChannel({
  name: CHANNEL_NAMES.sheetsChange,
  request: z.strictObject({ mountId: MountId, sheetId: SheetId, name, source, marking }),
  response: z.strictObject(Kept),
});

/** `sheets:remove`: takes a sheet away from the open pack. An unknown one is not an error. */
export const sheetsRemove = defineChannel({
  name: CHANNEL_NAMES.sheetsRemove,
  request: z.strictObject({ mountId: MountId, sheetId: SheetId }),
  response: z.strictObject(Kept),
});

/** The answer that names a reason. */
export type RefusedSheet = z.infer<typeof Refused>;
/** What the window learns of a file. */
export type ChosenSheet = ResponseOf<typeof sheetsChoose>;
/** A page of a PDF. */
export type SheetPage = Extract<ResponseOf<typeof sheetsLook>, { outcome: 'page' }>;
/** A sheet that points can be put on. */
export type PreparedSheet = Extract<ResponseOf<typeof sheetsPrepare>, { outcome: 'ready' }>;
/** How a page of a PDF is drawn. */
export interface SheetDrawing {
  readonly page: number;
  readonly dpi: number;
  readonly layersOff: readonly string[];
}
