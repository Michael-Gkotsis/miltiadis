/**
 * The record of a map sheet, version 1, and the entry `sheets.json` of a project (M15-T02;
 * `docs/formats/map-sheet-v1.md`).
 *
 * @remarks
 * Owns: `MapSheetV1`, the shape of `sheet.json`, and `ProjectSheetsV1`: which sheets a project shows, in
 * which order and how strongly.
 * Does not own: the byte limit and the rules across fields (`../formats/map-sheet.ts`), the fit through the
 * points (`../georef/`), or the project around its entry (`project.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A sheet lies beside a pack, as a patch does, and is only looked at: no height, distance or sight line is
 * ever read from it.
 *
 * SECURITY: a sheet comes from another person's machine. Every object is strict and every file in its folder
 * has a fixed name.
 *
 * @see docs/progress/M15-reconcile.md
 */
import * as z from 'zod/mini';
import { PackManifestV1 } from './pack-manifest.ts';
import { Sha256Hex, text, whole } from './primitives.ts';

/** The files that a sheet can be made from; `tiles` is an MBTiles archive. */
export const SHEET_FORMATS = ['pdf', 'png', 'jpeg', 'tiff', 'bmp', 'webp', 'tiles'] as const;
/** The grids that can be printed on a sheet; `pack-frame` for one whose points were pressed on the map. */
export const SHEET_GRIDS = [
  'wgs84-utm',
  'ed50-utm',
  'ggrs87-tm87',
  'wgs84-geo',
  'pack-frame',
] as const;
/** What the paper went through: nothing, a photograph at an angle, or folds and damp. */
export const SHEET_PAPERS = ['flat', 'angled', 'bent'] as const;
/** The most points of a sheet. */
export const MOST_SHEET_POINTS = 200;
/** The longest side of a sheet, in pixels. */
export const SHEET_MAX_PX = 65_536;
/** The most sheets of a project, and of a pack. */
export const MOST_SHEETS_SHOWN = 256;

/** UNITS: thousandths of a pixel, counted from the outer corner of the first one. */
const Milli = whole(0, SHEET_MAX_PX * 1000);
const PlaceV1 = z.strictObject({
  xMilli: Milli.check(z.describe('Thousandths of a pixel from the left edge.')),
  yMilli: Milli.check(z.describe('Thousandths of a pixel from the top edge.')),
});
const E7 = (most: number): z.ZodMiniNumber => whole(-most, most);
const SheetId = z.string().check(z.regex(/^s\d{4}$/));

const PointV1 = z.strictObject({
  id: whole(1, 9999).check(z.describe('Number of the point, as the planner sees it.')),
  at: PlaceV1.check(z.describe('Where it stands on the sheet.')),
  east: whole(-1e13, 1e13).check(
    z.describe(
      'East in the grid, in millimetres; for `wgs84-geo` the longitude in 10^-8 degree. South of the equator a northing has the false northing.',
    ),
  ),
  north: whole(-1e13, 1e13).check(z.describe('North in the grid, or the latitude, in that unit.')),
  isUsed: z.boolean().check(z.describe('Whether the sheet is placed by it.')),
});

const PlacedV1 = z.discriminatedUnion('by', [
  z.strictObject({
    by: z.literal('points').check(z.describe('Placed by points.')),
    grid: z.enum(SHEET_GRIDS).check(z.describe('The grid that is printed on the sheet.')),
    utmZone: z
      .nullable(whole(1, 60))
      .check(z.describe('Zone of a grid with zones; null for the others.')),
    paper: z.enum(SHEET_PAPERS).check(z.describe('What the paper went through.')),
    points: z
      .array(PointV1)
      .check(z.minLength(2), z.maxLength(MOST_SHEET_POINTS), z.describe('The points.')),
    offMm: whole(0, 1e13).check(
      z.describe(
        'The largest distance of a point from its place, in millimetres, without one that does not fit.',
      ),
    ),
  }),
  z.strictObject({
    by: z.literal('file').check(z.describe('The file states where it lies.')),
    crs: text(200).check(z.describe('Name of the coordinate system of the file.')),
  }),
]);

/** The record of a map sheet, version 1. */
export const MapSheetV1 = z.strictObject({
  kind: z.literal('map-sheet').check(z.describe('File kind; always map-sheet.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  sheetId: SheetId.check(z.describe('Name of the sheet at its pack, and of its folder.')),
  packId: PackManifestV1.shape.id.check(z.describe('Identifier of the pack it lies beside.')),
  name: text(120).check(z.minLength(1), z.describe('Name shown to the planner.')),
  source: text(300).check(z.describe('Source and licence, as the planner typed them.')),
  marking: text(120).check(z.describe('Marking that is shown with the sheet; may be empty.')),
  file: z
    .strictObject({
      format: z.enum(SHEET_FORMATS).check(z.describe('What the file is.')),
      name: text(255).check(z.minLength(1), z.describe('Its name, without a folder.')),
      bytes: z.number().check(z.int(), z.positive(), z.describe('Its size, in bytes.')),
      sha256: Sha256Hex.check(z.describe('SHA-256 of the file.')),
      page: z.nullable(whole(1, 100_000)).check(z.describe('Page of a PDF; null for the others.')),
      dpi: z
        .nullable(whole(50, 1200))
        .check(z.describe('Dots for each inch at which a PDF was drawn; null for the others.')),
      layersOff: z
        .array(text(400))
        .check(z.maxLength(1000), z.describe('Layers of a PDF that were left out, by their ids.')),
      widthPx: whole(1, 2_147_483_647).check(z.describe('Width of the sheet, in pixels.')),
      heightPx: whole(1, 2_147_483_647).check(z.describe('Height of the sheet, in pixels.')),
      isKept: z
        .boolean()
        .check(z.describe('Whether a copy lies in the folder, as `source`, to place it anew.')),
    })
    .check(z.describe('The file that it was made from.')),
  placed: PlacedV1.check(z.describe('How it got its place.')),
  margin: z
    .nullable(z.array(PlaceV1).check(z.minLength(4), z.maxLength(4)))
    .check(z.describe('Corners of what is kept of the sheet, in turn; null for all of it.')),
  isWhiteClear: z.boolean().check(z.describe('Whether white is see-through.')),
  picture: z
    .strictObject({
      bytes: z.number().check(z.int(), z.positive(), z.describe('Size, in bytes.')),
      sha256: Sha256Hex.check(z.describe('SHA-256 of the archive.')),
      minZoom: whole(0, 24).check(z.describe('First zoom of its tiles.')),
      maxZoom: whole(0, 24).check(z.describe('Last zoom of its tiles.')),
      pixelMm: whole(1, 1e9).check(
        z.describe('Ground under one pixel of the sheet, in millimetres.'),
      ),
      extentE7: z
        .strictObject({
          minLonE7: E7(1_800_000_000).check(z.describe('West edge, in 10^-7 degree.')),
          minLatE7: E7(900_000_000).check(z.describe('South edge, in 10^-7 degree.')),
          maxLonE7: E7(1_800_000_000).check(z.describe('East edge, in 10^-7 degree.')),
          maxLatE7: E7(900_000_000).check(z.describe('North edge, in 10^-7 degree.')),
        })
        .check(z.describe('The box around it, on WGS 84.')),
    })
    .check(z.describe('The placed sheet as map tiles, in `sheet.pmtiles` beside this file.')),
});

/** A parsed record of a map sheet. */
export type MapSheet = z.infer<typeof MapSheetV1>;
/** How a sheet got its place. */
export type PlacedSheet = MapSheet['placed'];
/** A point of a sheet as its record holds it. */
export type SavedSheetPoint = z.infer<typeof PointV1>;

/** The entry `sheets.json` of a project, version 1. */
export const ProjectSheetsV1 = z
  .strictObject({
    kind: z.literal('project-sheets').check(z.describe('Entry kind; always project-sheets.')),
    schemaVersion: z
      .literal(1)
      .check(z.describe('Version of this entry; this schema reads only 1.')),
    isShown: z.boolean().check(z.describe('Whether the map shows sheets at all.')),
    sheets: z
      .array(
        z.strictObject({
          sheetId: SheetId.check(z.describe('Name of the sheet at the pack of the project.')),
          sha256: Sha256Hex.check(
            z.describe('SHA-256 of the file that it was made from, to know it on another machine.'),
          ),
          name: text(120).check(
            z.describe('Its name when it was saved, to say which sheet is missing.'),
          ),
          isShown: z.boolean().check(z.describe('Whether the map shows it.')),
          strengthPct: whole(0, 100).check(z.describe('How strongly it is shown, in percent.')),
          hidesMap: z
            .boolean()
            .check(z.describe('Whether the map under it is hidden where it lies.')),
        }),
      )
      .check(z.maxLength(MOST_SHEETS_SHOWN), z.describe('The sheets, the topmost first.')),
  })
  .check(
    z.refine(({ sheets }) => new Set(sheets.map((each) => each.sheetId)).size === sheets.length, {
      path: ['sheets'],
    }),
  );

/** The parsed entry `sheets.json`. */
export type ProjectSheets = z.infer<typeof ProjectSheetsV1>;
/** How a project shows one sheet. */
export type ShownSheet = ProjectSheets['sheets'][number];
