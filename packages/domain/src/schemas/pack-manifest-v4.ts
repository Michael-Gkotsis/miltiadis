/**
 * The terrain pack manifest, version 4 (ADR-0094; `docs/formats/terrain-pack-manifest-v4.md`): version 3
 * with what is estimated in a pack, and with the packs that it was joined from or cut with.
 *
 * @remarks
 * Owns: `PackManifestV4` and what is new in it: the mark of an estimate, the buildings and woods of the
 * analysis grid, their archive for the map in 3D, `joinedFrom` and `area` (M16), and heights as shapes (M18).
 * Does not own: the fields of version 3 (`pack-manifest-v3.ts`), the step from 3 to 4
 * (`../formats/migrations/pack-manifest-v3-to-v4.ts`) or the rules across fields
 * (`../formats/pack-manifest.ts`, which a reader of a pack calls).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. Every object is strict.
 *
 * @see docs/design/buildings-and-woods.md
 */
import * as z from 'zod/mini';
import {
  PACK_ORIGINALS_MAX,
  PACK_SHAPES,
  PackLayerV3,
  PackManifestV3,
  PackOriginalV3,
  SaidV3,
  TerrainSourceV3,
} from './pack-manifest-v3.ts';

/** The most packs that one is joined from, and the most that a large area is cut into. */
const PARTS_MAX = 1024;

/** The highest object that the analysis grid holds, in millimetres. */
const OBJECT_MAX_MM = 63_500;

const Count = z.number().check(z.int(), z.gte(0));
const PositiveInt = z.number().check(z.int(), z.positive());
const ObjectHeight = z.nullable(PositiveInt.check(z.lte(OBJECT_MAX_MM)));
const { id: PackId, name: PackName, contentHash: PackContentHash } = PackManifestV3.shape;

/** An archive of map tiles, as in version 3, with the blocks of buildings and woods. */
export const PackLayerV4 = z.extend(PackLayerV3, {
  key: z
    .enum(['basemap', 'contours', 'elevation', 'surface', 'imagery', 'objects'])
    .check(
      z.describe(
        'What the archive holds; each key at most once in a pack. `surface`: the ground with trees and buildings, for the map in 3D. `objects`: buildings and woods of estimated height as blocks, for the map in 3D.',
      ),
    ),
});

/** A source of a pack, as in version 3, with whether it was measured. */
export const TerrainSourceV4 = z.extend(TerrainSourceV3, {
  isEstimate: z
    .boolean()
    .check(
      z.describe('Whether its heights were worked out by a model or a rule and not measured.'),
    ),
});

/** Where the heights of the estimated buildings of a pack came from. */
const EstimatedObjects = z.strictObject({
  withHeight: Count.check(z.describe('Buildings whose height the map data gives.')),
  withFloors: Count.check(z.describe('Buildings with a number of floors and no height.')),
  withTypical: Count.check(z.describe('Buildings with neither, which got the typical height.')),
  floorMm: ObjectHeight.check(
    z.describe('Height of one floor, in millimetres; null when joined packs differ.'),
  ),
  typicalMm: ObjectHeight.check(
    z.describe('The typical height, in millimetres; null when joined packs differ.'),
  ),
});

const Shapes = z.nullable(z.enum([...PACK_SHAPES, 'height']));

/** The most layers of one drawing of which something is said. */
export const DRAWING_LAYERS_MAX = 1024;

/** What the planner said of a file, as in version 3; its shapes may also be heights, and those of a layer. */
const SaidV4 = z.extend(SaidV3, {
  layers: z
    .optional(
      z
        .array(
          z.strictObject({
            name: z
              .string()
              .check(z.minLength(1), z.maxLength(255), z.describe('Name of the layer.')),
            shapes: Shapes.check(z.describe('What it shows; null for one that is not used.')),
          }),
        )
        .check(z.minLength(1), z.maxLength(DRAWING_LAYERS_MAX)),
    )
    .check(z.describe('What single layers of a drawing show; left out when nothing was said.')),
  shapes: Shapes.check(
    z.describe('What its shapes are; `height`: points or lines that give heights.'),
  ),
});

const OriginalV4 = z.extend(PackOriginalV3, {
  said: z
    .nullable(SaidV4)
    .check(z.describe('What the planner said of it; null when the file says everything itself.')),
});

const GridV3 = PackManifestV3.shape.analysisGrid.def.innerType;

/** The terrain pack manifest, version 4. */
export const PackManifestV4 = z.extend(PackManifestV3, {
  schemaVersion: z.literal(4).check(z.describe('Format version; this schema reads only 4.')),
  sources: z
    .array(TerrainSourceV4)
    .check(z.minLength(1), z.maxLength(64), z.describe('The input data of the build.')),
  layers: z
    .array(PackLayerV4)
    .check(
      z.minLength(1),
      z.maxLength(8),
      z.describe('The archives of the map; `basemap` and `elevation` are required.'),
    ),
  analysisGrid: z
    .nullable(
      z.extend(GridV3, {
        objects: z
          .nullable(EstimatedObjects)
          .check(
            z.describe(
              'The buildings and woods of estimated height in `surface` and `canopy`; null when there are none.',
            ),
          ),
      }),
    )
    .check(
      z.describe(
        'The heights that analysis reads; null for a pack that only shows a map, whose analysis tools stay off.',
      ),
    ),
  originals: z
    .array(OriginalV4)
    .check(
      z.maxLength(PACK_ORIGINALS_MAX),
      z.describe('The files the pack was made of; empty when they were left out.'),
    ),
  joinedFrom: z
    .array(
      z.strictObject({
        id: PackId.check(z.describe('Identifier of the pack.')),
        name: PackName.check(z.describe('Its name.')),
        contentHash: PackContentHash.check(z.describe('Its content hash.')),
      }),
    )
    .check(
      z.maxLength(PARTS_MAX),
      z.describe('The packs that this one was joined from; empty for any other.'),
    ),
  area: z
    .nullable(
      z.strictObject({
        id: PackId.check(z.describe('Identifier that all packs of the area share.')),
        name: PackName.check(z.describe('Name of the whole area.')),
        part: PositiveInt.check(z.describe('Which of the packs this one is, from 1.')),
        parts: PositiveInt.check(
          z.lte(PARTS_MAX),
          z.describe('How many packs the area was cut into.'),
        ),
      }),
    )
    .check(z.describe('The large area that was cut into packs, of which this is one; or null.')),
});

/** A layer of map tiles of a parsed pack manifest. */
export type PackLayer = z.infer<typeof PackLayerV4>;

/** A layer of the analysis grid of a parsed pack manifest. */
export type GridLayer = NonNullable<PackManifest['analysisGrid']>['layers'][number];

/** A parsed terrain pack manifest, in the current version whichever version the file has. */
export type PackManifest = z.infer<typeof PackManifestV4>;
