/**
 * The terrain pack manifest, version 3 (M2 plan 1.9; ADR-0088; `docs/formats/terrain-pack-manifest-v3.md`):
 * version 2 with what a pack kept of its files and how far its heights are from them.
 *
 * @remarks
 * Owns: `PackManifestV3` and what is new in it: the quality, the kept originals, the measured difference,
 * finer cells and zooms, and room for the notices of more sources.
 * Does not own: the fields of version 2 (`pack-manifest-v2.ts`), the step from 2 to 3
 * (`../formats/migrations/pack-manifest-v2-to-v3.ts`) or the rules across fields
 * (`../formats/pack-manifest.ts`, which a reader of a pack calls).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. Every object is strict, and an original lies in a
 * numbered folder under `originals/` by a name of plain letters, digits, dots, dashes and underscores.
 *
 * @see docs/plans/M02-terrain-analysis.md section 1.9
 */
import * as z from 'zod/mini';
import {
  GRID_CELL_LADDER_V2_MM,
  GridFrameV1,
  PackLayerV2,
  PackManifestV2,
  TerrainSourceV2,
} from './pack-manifest-v2.ts';
import { Sha256Hex } from './primitives.ts';

/** The cell sizes that level 0 may have, in millimetres. */
export const GRID_CELL_LADDER_MM = [125, ...GRID_CELL_LADDER_V2_MM] as const;

/** The last zoom of an archive: pixels of 7 mm at latitude 40, for pictures from a low drone. */
export const PACK_ZOOM_MAX = 24;

/** The most original files that a pack keeps. */
export const PACK_ORIGINALS_MAX = 10_000;

/** The longest notice of a source, and of the whole map of a pack, in characters. */
export const PACK_ATTRIBUTION_MAX = 2000;

const Count = z.number().check(z.int(), z.gte(0));
const PositiveInt = z.number().check(z.int(), z.positive());
const Zoom = z.number().check(z.int(), z.gte(0), z.lte(PACK_ZOOM_MAX));

/** An archive of map tiles, as in version 2, with finer zooms and the heights of the surface. */
export const PackLayerV3 = z.extend(PackLayerV2, {
  key: z
    .enum(['basemap', 'contours', 'elevation', 'surface', 'imagery'])
    .check(
      z.describe(
        'What the archive holds; each key at most once in a pack. `surface`: the ground with trees and buildings, for the map in 3D.',
      ),
    ),
  minZoom: Zoom.check(z.describe('Lowest zoom the archive holds.')),
  maxZoom: Zoom.check(z.describe('Highest zoom the archive holds; not below `minZoom`.')),
});

/** How far the heights of a pack are from those of a source, measured when the pack was built. */
const HeightDifference = z.strictObject({
  rmsMm: Count.check(z.describe('Root of the mean of the squared differences, in millimetres.')),
  p95Mm: Count.check(z.describe('95 of 100 differences are at most this, in millimetres.')),
  largestMm: Count.check(z.describe('Largest difference, in millimetres.')),
  places: PositiveInt.check(z.describe('Cells of the source that were compared.')),
});

/** A source of a pack, as in version 2, with its files and the difference to them. */
export const TerrainSourceV3 = z.extend(TerrainSourceV2, {
  attribution: z
    .string()
    .check(z.maxLength(PACK_ATTRIBUTION_MAX), z.describe('Notice that the licence asks to show.')),
  fileSha256: Sha256Hex.check(
    z.describe(
      'SHA-256 of the input file; of several files, of their SHA-256 values as text, one after another.',
    ),
  ),
  fileCount: PositiveInt.check(z.describe('Input files behind the source.')),
  difference: z
    .nullable(HeightDifference)
    .check(
      z.describe(
        'Heights of the analysis grid against those of the source; null when not measured.',
      ),
    ),
});

/** What the shapes of a file may be, when the planner had to say it. */
export const PACK_SHAPES = [
  'road',
  'path',
  'water',
  'waterway',
  'building',
  'wood',
  'place',
  'peak',
] as const;

/** What the planner said of a file, without which it could not be read again in the same way. */
const Said = z.strictObject({
  crs: z
    .nullable(z.string().check(z.regex(/^EPSG:\d{4,6}$/)))
    .check(z.describe('Coordinate system of a file that names none.')),
  shapes: z.nullable(z.enum(PACK_SHAPES)).check(z.describe('What its shapes are.')),
  verticalDatum: z
    .nullable(z.string().check(z.minLength(1), z.maxLength(40)))
    .check(z.describe('From where its heights are measured, for a file that does not say it.')),
});

/** A file that the pack was made of, kept byte for byte. */
const Original = z.strictObject({
  sourceIx: Count.check(
    z.describe('Position in `sources` of the source that the file belongs to.'),
  ),
  name: z
    .string()
    .check(z.minLength(1), z.maxLength(255), z.describe('Name of the file as the planner had it.')),
  path: z
    .string()
    .check(
      z.regex(/^originals\/\d{1,5}(?:\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}){1,2}$/),
      z.describe('Place in the pack folder; files that belong together share a numbered folder.'),
    ),
  bytes: Count.check(z.describe('Size of the file, in bytes.')),
  sha256: Sha256Hex.check(z.describe('SHA-256 of the bytes of the file.')),
  said: z
    .nullable(Said)
    .check(z.describe('What the planner said of it; null when the file says everything itself.')),
});

/** The analysis grid of version 2, which is null for a pack that only shows a map. */
const GridV2 = PackManifestV2.shape.analysisGrid.def.innerType;

/** The terrain pack manifest, version 3. */
export const PackManifestV3 = z.extend(PackManifestV2, {
  schemaVersion: z.literal(3).check(z.describe('Format version; this schema reads only 3.')),
  quality: z
    .nullable(z.enum(['exact', 'smaller']))
    .check(
      z.describe(
        'Whether the pack keeps every pixel and the finest worthwhile heights; null for older packs.',
      ),
    ),
  attribution: z
    .string()
    .check(z.maxLength(PACK_ATTRIBUTION_MAX), z.describe('Notice shown with the map of the pack.')),
  sources: z
    .array(TerrainSourceV3)
    .check(z.minLength(1), z.maxLength(64), z.describe('The input data of the build.')),
  layers: z
    .array(PackLayerV3)
    .check(
      z.minLength(1),
      z.maxLength(8),
      z.describe('The archives of the map; `basemap` and `elevation` are required.'),
    ),
  analysisGrid: z
    .nullable(
      z.extend(GridV2, {
        frame: z
          .extend(GridFrameV1, {
            cellMm: z
              .literal(GRID_CELL_LADDER_MM)
              .check(z.describe('Side of a cell of level 0, in millimetres.')),
          })
          .check(z.describe('The cells, on the rectangle of `frame`.')),
      }),
    )
    .check(
      z.describe(
        'The heights that analysis reads; null for a pack that only shows a map, whose analysis tools stay off.',
      ),
    ),
  originals: z
    .array(Original)
    .check(
      z.maxLength(PACK_ORIGINALS_MAX),
      z.describe('The files the pack was made of; empty when they were left out.'),
    ),
});

/** A layer of map tiles of a parsed pack manifest. */
export type PackLayer = z.infer<typeof PackLayerV3>;

/** A layer of the analysis grid of a parsed pack manifest. */
export type GridLayer = NonNullable<PackManifest['analysisGrid']>['layers'][number];

/** A parsed terrain pack manifest, in the current version whichever version the file has. */
export type PackManifest = z.infer<typeof PackManifestV3>;
