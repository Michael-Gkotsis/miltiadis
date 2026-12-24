/**
 * The terrain pack manifest, version 2 (M2 plan 3.3; `docs/formats/terrain-pack-manifest-v2.md`):
 * version 1 with the analysis grid and the stated error of every source.
 *
 * @remarks
 * Owns: `PackManifestV2`, the limits of the grid, and the shapes inside it that are new: the grid frame, the grid layers and the
 * surface classes. The fields of the format page are generated from these schemas (STD-CMT-21).
 * Does not own: the fields of version 1 (`pack-manifest.ts`), the step from 1 to 2
 * (`../formats/migrations/pack-manifest-v1-to-v2.ts`) or the rules across fields
 * (`../formats/pack-manifest.ts`, which a reader of a pack calls).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. Every object is strict, and the file of a grid
 * layer is one of four fixed names.
 *
 * @see docs/plans/M02-terrain-analysis.md section 3.3
 */
import * as z from 'zod/mini';
import { PackLayerV1, PackManifestV1 } from './pack-manifest.ts';
import { Sha256Hex } from './primitives.ts';

/** The most cells of level 0 on a side of a frame. */
export const GRID_MAX_CELLS = 65_536;

/** The cell sizes that level 0 may have, in millimetres. */
export const GRID_CELL_LADDER_MM = [
  250, 500, 1000, 2000, 4000, 8000, 16_000, 32_000, 64_000,
] as const;

const Int = z.number().check(z.int());
const Count = z.number().check(z.int(), z.gte(0));
const PositiveInt = z.number().check(z.int(), z.positive());
const IsoDate = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));
const Cells = z.number().check(z.int(), z.gte(1), z.lte(GRID_MAX_CELLS));

/** An archive of map tiles, as in version 1, with the error and age of its data. */
export const PackLayerV2 = z.extend(PackLayerV1, {
  verticalErrorMm: z
    .nullable(Count)
    .check(z.describe('Largest stated vertical error of its sources, in millimetres, or null.')),
  acquiredOn: z
    .nullable(IsoDate)
    .check(z.describe('Oldest date of its sources, YYYY-MM-DD, or null.')),
});

/** A source of a pack, as in version 1, with its stated error and its own cell. */
export const TerrainSourceV2 = z.extend(PackManifestV1.shape.sources.def.element, {
  verticalErrorMm: z
    .nullable(Count)
    .check(
      z.describe(
        'Stated vertical error as a root-mean-square error, in millimetres; null when not stated.',
      ),
    ),
  verticalErrorBasis: z
    .nullable(z.enum(['rmse', 'le90-converted', 'declared-by-user']))
    .check(z.describe('Where the error comes from; null exactly when the error is null.')),
  nativeCellMm: z
    .nullable(PositiveInt)
    .check(z.describe('Side of a cell of the source, in millimetres; null when not known.')),
});

/** The frame of the analysis grid as a file stores it. */
export const GridFrameV1 = z.strictObject({
  utmZone: z
    .number()
    .check(z.int(), z.gte(1), z.lte(60), z.describe('The working UTM zone of the pack.')),
  hemisphere: z.enum(['N', 'S']).check(z.describe('Hemisphere of the working zone.')),
  originEastingMm: Int.check(z.describe('Easting of the south-west corner, in millimetres.')),
  originNorthingMm: Int.check(z.describe('Northing of the south-west corner, in millimetres.')),
  cellMm: z
    .literal(GRID_CELL_LADDER_MM)
    .check(z.describe('Side of a cell of level 0, in millimetres.')),
  cols: Cells.check(z.describe('Cells of level 0 from west to east.')),
  rows: Cells.check(z.describe('Cells of level 0 from south to north.')),
  levelCount: z
    .number()
    .check(
      z.int(),
      z.gte(1),
      z.lte(8),
      z.describe('Levels of the grid; the last is the first that fits one tile.'),
    ),
  frameHash: Sha256Hex.check(
    z.describe('SHA-256 over the fields above, as the header of a grid file holds them.'),
  ),
});

/** One file of the analysis grid. */
export const GridLayerV2 = z.strictObject({
  key: z
    .enum(['elevation', 'surface', 'canopy', 'landcover'])
    .check(z.describe('What the cells hold; each key at most once.')),
  format: z.literal('gridstore').check(z.describe('File format; always the grid store.')),
  file: z
    .enum(['elevation.tgs', 'surface.tgs', 'canopy.tgs', 'landcover.tgs'])
    .check(z.describe('File name, `<key>.tgs`; the folder is not part of it.')),
  bytes: PositiveInt.check(z.describe('Size of the file, in bytes.')),
  contentHash: Sha256Hex.check(z.describe('SHA-256 of the decoded tiles, as the file states it.')),
  nativeLevel: z
    .number()
    .check(
      z.int(),
      z.gte(0),
      z.lte(7),
      z.describe('Finest level that the file holds; below it the data has no more detail.'),
    ),
  planes: z
    .array(z.enum(['value', 'max']))
    .check(z.minLength(1), z.maxLength(2), z.describe('The planes that the file holds.')),
  sourceIxs: z
    .array(Count)
    .check(
      z.minLength(1),
      z.maxLength(64),
      z.describe('Positions in `sources` of the data behind the layer.'),
    ),
  verticalErrorMm: z
    .nullable(Count)
    .check(z.describe('Largest stated vertical error of its sources, in millimetres, or null.')),
  acquiredOn: z
    .nullable(IsoDate)
    .check(z.describe('Oldest date of its sources, YYYY-MM-DD, or null.')),
  saturatedCells: Count.check(z.describe('Cells whose height was cut to the largest, 63.5 m.')),
});

/** The meaning of one code of the land cover layer. */
const SurfaceClass = z.strictObject({
  code: z.number().check(z.int(), z.gte(0), z.lte(254), z.describe('Value of a cell.')),
  key: z
    .string()
    .check(
      z.regex(/^[a-z][a-z0-9-]{0,39}$/),
      z.describe('Key of the class; `default` is reserved and refused.'),
    ),
  label: z.string().check(z.minLength(1), z.maxLength(80), z.describe('Name of the class.')),
});

/** The terrain pack manifest, version 2. */
export const PackManifestV2 = z.extend(PackManifestV1, {
  schemaVersion: z.literal(2).check(z.describe('Format version; this schema reads only 2.')),
  sources: z
    .array(TerrainSourceV2)
    .check(z.minLength(1), z.maxLength(64), z.describe('The input data of the build.')),
  layers: z
    .array(PackLayerV2)
    .check(
      z.minLength(1),
      z.maxLength(8),
      z.describe('The archives of the map; `basemap` and `elevation` are required.'),
    ),
  analysisGrid: z
    .nullable(
      z.strictObject({
        frame: GridFrameV1.check(z.describe('The cells, on the rectangle of `frame`.')),
        layers: z
          .array(GridLayerV2)
          .check(
            z.minLength(1),
            z.maxLength(4),
            z.describe('The files in the folder `grid/`; `elevation` is required.'),
          ),
        surfaceClasses: z
          .array(SurfaceClass)
          .check(
            z.maxLength(255),
            z.describe('The codes of the land cover layer; empty without one.'),
          ),
        quantisation: z
          .literal('floor(m*100+0.5)')
          .check(z.describe('How metres became whole centimetres.')),
      }),
    )
    .check(
      z.describe(
        'The heights that analysis reads; null for a pack that only shows a map, whose analysis tools stay off.',
      ),
    ),
});

/** A layer of map tiles of a parsed pack manifest. */
export type PackLayer = z.infer<typeof PackLayerV2>;

/** A layer of the analysis grid of a parsed pack manifest. */
export type GridLayer = z.infer<typeof GridLayerV2>;

/** A parsed terrain pack manifest, in the current version whichever version the file has. */
export type PackManifest = z.infer<typeof PackManifestV2>;
