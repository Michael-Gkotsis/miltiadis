/**
 * The manifest of a terrain patch, version 1 (M2 plan 3.3; `docs/formats/terrain-patch-v1.md`): better
 * heights for a part of a pack, which the planner added.
 *
 * @remarks
 * Owns: `TerrainPatchV1`, the shape of `patch.json`.
 * Does not own: the byte limit and the rules across fields (`parseTerrainPatch` in
 * `../formats/terrain-patch.ts`), or whether the patch belongs to the pack that is open: its `packId`
 * and `frameHash` are compared by whoever has the pack.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a patch comes from another person's machine. Every object is strict, and the file of a layer
 * is a fixed name.
 *
 * @see docs/plans/M02-terrain-analysis.md section 3.3
 */
import * as z from 'zod/mini';
import { GRID_MAX_CELLS, GridLayerV2, TerrainSourceV2 } from './pack-manifest-v2.ts';
import { PackManifestV1 } from './pack-manifest.ts';
import { Sha256Hex } from './primitives.ts';

const Int = z.number().check(z.int());
const Count = z.number().check(z.int(), z.gte(0));
const Start = z.number().check(z.int(), z.gte(0), z.lt(GRID_MAX_CELLS));
const Cells = z.number().check(z.int(), z.gte(1), z.lte(GRID_MAX_CELLS));

/** The manifest of a terrain patch, version 1. */
export const TerrainPatchV1 = z.strictObject({
  kind: z.literal('terrain-patch').check(z.describe('File kind; always terrain-patch.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  patchId: z
    .string()
    .check(z.regex(/^p\d{4}$/), z.describe('Name of the patch in its pack, and of its folder.')),
  packId: PackManifestV1.shape.id.check(z.describe('Identifier of the pack it belongs to.')),
  frameHash: Sha256Hex.check(z.describe('Frame hash of the analysis grid of that pack.')),
  name: z
    .string()
    .check(z.minLength(1), z.maxLength(120), z.describe('Name shown to the planner.')),
  source: TerrainSourceV2.check(z.describe('The file it was made from; its error is stated.')),
  madeFrom: z
    .strictObject({
      crs: z
        .string()
        .check(z.maxLength(200), z.describe('Name of the coordinate system of the file.')),
      verticalDatum: z
        .nullable(PackManifestV1.shape.verticalDatum)
        .check(z.describe('Vertical datum that the file states; null when it states none.')),
      files: Cells.check(z.describe('How many files were put together.')),
    })
    .check(
      z.describe('What the file held before its heights were brought to the cells of the pack.'),
    ),
  verticalDatum: PackManifestV1.shape.verticalDatum.check(
    z.describe('Vertical datum of the heights; the same as that of the pack.'),
  ),
  footprint: z
    .strictObject({
      col0: Start.check(z.describe('First column, in cells of level 0.')),
      row0: Start.check(z.describe('First row, in cells of level 0.')),
      cols: Cells.check(z.describe('Columns, in cells of level 0.')),
      rows: Cells.check(z.describe('Rows, in cells of level 0.')),
    })
    .check(z.describe('The rectangle that the source covers.')),
  layers: z
    .array(GridLayerV2)
    .check(
      z.minLength(1),
      z.maxLength(1),
      z.describe('The files in the folder of the patch; one, `elevation`, in this version.'),
    ),
  contentHash: Sha256Hex.check(
    z.describe('SHA-256 of the decoded tiles, equal to that of the one layer.'),
  ),
  seam: z
    .strictObject({
      samples: Count.check(z.describe('Points compared along the edge.')),
      meanOffsetMm: Int.check(z.describe('Mean of patch minus pack, in millimetres.')),
      rmsOffsetMm: Count.check(z.describe('Root mean square of the offsets, in millimetres.')),
      p95AbsOffsetMm: Count.check(
        z.describe('Offset that 95 % of the points do not exceed, in millimetres.'),
      ),
      maxAbsOffsetMm: Count.check(z.describe('Largest offset, in millimetres.')),
    })
    .check(z.describe('How the heights of the patch meet those of the pack.')),
  noDataCells: Count.check(z.describe('Cells inside the footprint that have no height.')),
  terrainModelVersion: Count.check(z.describe('Version of the calculation that made the patch.')),
});

/** A parsed manifest of a terrain patch. */
export type TerrainPatch = z.infer<typeof TerrainPatchV1>;
