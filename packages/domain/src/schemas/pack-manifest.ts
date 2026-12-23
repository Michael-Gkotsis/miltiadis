/**
 * The terrain pack manifest, version 1 (M1 plan 3.2; `docs/formats/terrain-pack-manifest-v1.md`).
 *
 * @remarks
 * Owns: `PackManifestV1` and `PackLayerV1`, the shape of `manifest.json` in a `.tpack` folder. The
 * fields of the format page are generated from these schemas (STD-CMT-21).
 * Does not own: the byte limit, the newer-version outcome and the rules across fields
 * (`parsePackManifest` in `../formats/pack-manifest.ts`, which a reader of a pack calls), or the
 * hashes that the fields hold.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. Every object is strict, and the file of a
 * layer is a flat name of lower-case letters, digits and hyphens, so a manifest cannot name a file
 * outside its pack folder.
 *
 * @see docs/plans/M01-offline-map.md section 3.2
 */
import * as z from 'zod/mini';
import { Sha256Hex } from './primitives.ts';

/** A calendar date as text; the digits are checked, not the calendar. */
const IsoDate = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));

/** A whole number; `z.int()` also keeps it in the safe integer range. */
const Int = z.number().check(z.int());

const PositiveInt = z.number().check(z.int(), z.positive());

/** The longest edge of a frame, in metres: its grid millimetres fit an int32 (M1 plan 4.4). */
const FRAME_MAX_M = 100_000;

const Zoom = z.number().check(z.int(), z.gte(0), z.lte(22));

/** One PMTiles archive of a pack. */
export const PackLayerV1 = z.strictObject({
  key: z
    .enum(['basemap', 'contours', 'elevation', 'imagery'])
    .check(z.describe('What the archive holds; each key at most once in a pack.')),
  format: z.literal('pmtiles').check(z.describe('Container format; always PMTiles version 3.')),
  encoding: z
    .enum(['mvt', 'terrarium-png', 'png', 'webp', 'jpeg'])
    .check(z.describe('Encoding of each tile.')),
  path: z
    .string()
    .check(
      z.regex(/^[a-z0-9-]+\.pmtiles$/),
      z.describe('File name of the archive in the pack folder; no folder separators.'),
    ),
  bytes: PositiveInt.check(z.describe('Size of the archive, in bytes.')),
  fileSha256: Sha256Hex.check(z.describe('SHA-256 of the bytes of the archive file.')),
  contentHash: Sha256Hex.check(z.describe('SHA-256 of the decoded tiles of the layer.')),
  minZoom: Zoom.check(z.describe('Lowest zoom the archive holds.')),
  maxZoom: Zoom.check(z.describe('Highest zoom the archive holds; not below `minZoom`.')),
  tileSizePx: z
    .nullable(z.union([z.literal(256), z.literal(512)]))
    .check(z.describe('Edge of a raster tile, in pixels; null for vector tiles.')),
  tileCount: PositiveInt.check(z.describe('Number of tiles the archive addresses.')),
  sourceCellMm: z
    .nullable(PositiveInt)
    .check(z.describe('Finest source cell behind a raster layer, in millimetres, or null.')),
  vectorLayers: z
    .array(z.string().check(z.maxLength(32)))
    .check(
      z.maxLength(16),
      z.describe('Names of the layers inside the vector tiles; empty for raster.'),
    ),
  demStepInv: z
    .nullable(PositiveInt)
    .check(
      z.describe('Elevation only: heights are multiples of 1/demStepInv metres; otherwise null.'),
    ),
  noDataFilled: z
    .boolean()
    .check(z.describe('Elevation only: cells with no data were filled for display.')),
});

/** The terrain pack manifest, version 1. */
export const PackManifestV1 = z.strictObject({
  kind: z.literal('terrain-pack').check(z.describe('File kind; always terrain-pack.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  id: z
    .string()
    .check(
      z.minLength(3),
      z.maxLength(48),
      z.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
      z.describe('Identifier of the pack; stays the same when the pack is rebuilt.'),
    ),
  name: z
    .string()
    .check(z.minLength(1), z.maxLength(120), z.describe('Name shown to the planner.')),
  description: z.string().check(z.maxLength(2000), z.describe('Free text about the pack.')),
  fictional: z
    .boolean()
    .check(z.describe('Synthetic terrain; the status bar says so while the pack is open.')),
  contentHash: Sha256Hex.check(
    z.describe('SHA-256 over the frame and the content hash and zooms of every layer.'),
  ),
  inputsHash: Sha256Hex.check(
    z.describe('SHA-256 over the build configuration, the input files and the tool versions.'),
  ),
  builtOn: IsoDate.check(
    z.describe('Date of the build, YYYY-MM-DD, as given to the builder; never read from a clock.'),
  ),
  builder: z
    .strictObject({
      version: z.string().check(z.describe('Version of the pack builder.')),
      gdal: z.string().check(z.describe('GDAL version of the build.')),
      proj: z.string().check(z.describe('PROJ version of the build.')),
    })
    .check(z.describe('The tools that made the pack.')),
  frame: z
    .strictObject({
      utmZone: z
        .number()
        .check(z.int(), z.gte(1), z.lte(60), z.describe('The one working UTM zone of the pack.')),
      hemisphere: z.enum(['N', 'S']).check(z.describe('Hemisphere of the working zone.')),
      originEastingM: Int.check(
        z.multipleOf(512),
        z.describe('Easting of the south-west corner, in metres; a multiple of 512.'),
      ),
      originNorthingM: Int.check(
        z.multipleOf(512),
        z.describe('Northing of the south-west corner, in metres; a multiple of 512.'),
      ),
      widthM: PositiveInt.check(
        z.lte(FRAME_MAX_M),
        z.multipleOf(512),
        z.describe('Width of the frame, in metres; a multiple of 512.'),
      ),
      heightM: PositiveInt.check(
        z.lte(FRAME_MAX_M),
        z.multipleOf(512),
        z.describe('Height of the frame, in metres; a multiple of 512.'),
      ),
    })
    .check(z.describe('The rectangle of the pack in its working zone.')),
  extentE7: z
    .strictObject({
      minLonE7: Int.check(z.describe('West edge, WGS 84 degrees times 10^7.')),
      minLatE7: Int.check(z.describe('South edge, WGS 84 degrees times 10^7.')),
      maxLonE7: Int.check(z.describe('East edge, WGS 84 degrees times 10^7.')),
      maxLatE7: Int.check(z.describe('North edge, WGS 84 degrees times 10^7.')),
    })
    .check(z.describe('WGS 84 box around the frame, rounded outward.')),
  grid: z
    .strictObject({
      maxScaleErrorPpm: Int.check(
        z.describe('Largest difference of the grid scale factor from 1 in the frame, times 10^6.'),
      ),
      convergence: z
        .strictObject({
          c0: Int.check(
            z.describe('Convergence at the south-west corner of the frame, in micro-degrees.'),
          ),
          cE: Int.check(z.describe('Change per kilometre east, in micro-degrees.')),
          cN: Int.check(z.describe('Change per kilometre north, in micro-degrees.')),
          maxFitError: Int.check(z.describe('Largest residual of the fit, in micro-degrees.')),
        })
        .check(
          z.describe(
            'Plane fit of the grid convergence over the frame; true bearing = grid bearing + convergence.',
          ),
        ),
    })
    .check(z.describe('How the grid of the working zone differs from true ground.')),
  magnetic: z
    .strictObject({
      model: z.literal('WMM2025').check(z.describe('Geomagnetic model.')),
      validUntil: IsoDate.check(z.describe('Last date for which the model is valid.')),
      evaluatedOn: IsoDate.check(z.describe('Date for which the values were computed.')),
      declinationMicroDeg: Int.check(
        z.describe('Declination at the frame centre, in micro-degrees, east positive.'),
      ),
      annualChangeMicroDeg: Int.check(
        z.describe('Change of the declination per year, in micro-degrees.'),
      ),
    })
    .check(z.describe('Magnetic declination of the pack.')),
  resolution: z
    .strictObject({
      finestCellMm: PositiveInt.check(z.describe('Finest source cell, in millimetres.')),
    })
    .check(z.describe('Detail of the source data.')),
  verticalDatum: z
    .string()
    .check(
      z.regex(/^[A-Za-z0-9:._-]{2,40}$/),
      z.describe('Vertical datum of every height in the pack.'),
    ),
  sources: z
    .array(
      z.strictObject({
        id: z.string().check(z.maxLength(40), z.describe('Identifier of the source in this pack.')),
        title: z.string().check(z.maxLength(200), z.describe('Title of the source.')),
        role: z
          .enum(['elevation', 'vector', 'imagery'])
          .check(z.describe('What the source gave to the pack.')),
        licence: z.string().check(z.maxLength(120), z.describe('Licence of the source.')),
        attribution: z
          .string()
          .check(z.maxLength(300), z.describe('Notice that the licence asks to show.')),
        acquiredOn: z
          .nullable(IsoDate)
          .check(z.describe('Date the source was obtained, YYYY-MM-DD, or null.')),
        fileSha256: Sha256Hex.check(z.describe('SHA-256 of the input file.')),
      }),
    )
    .check(z.minLength(1), z.maxLength(64), z.describe('The input data of the build.')),
  licence: z.string().check(z.maxLength(200), z.describe('Licence of the pack as a whole.')),
  attribution: z
    .string()
    .check(z.maxLength(400), z.describe('Notice shown with the map of the pack.')),
  layers: z
    .array(PackLayerV1)
    .check(
      z.minLength(1),
      z.maxLength(8),
      z.describe('The archives of the pack; `basemap` and `elevation` are required.'),
    ),
});

/** A layer of a parsed pack manifest. */
export type PackLayer = z.infer<typeof PackLayerV1>;

/** A parsed terrain pack manifest, version 1. */
export type PackManifest = z.infer<typeof PackManifestV1>;
