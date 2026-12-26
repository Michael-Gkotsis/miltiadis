/**
 * The manifest of an overview pack, version 1 (M16 plan T07; `docs/formats/overview-pack-manifest-v1.md`): a
 * coarse map of a large region, drawn under and between the terrain packs of the library.
 *
 * @remarks
 * Owns: `OverviewManifestV1` and its last zoom.
 * Does not own: the fields that it shares with a terrain pack (`pack-manifest-v4.ts`) or the rules across fields
 * (`../formats/overview-manifest.ts`, which a reader calls).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * It is a kind of its own and not a terrain pack without a grid: it has no frame, no zone and no stated error, so
 * nothing that calculates can take it by mistake. A region may be wider than one zone.
 *
 * SECURITY: a pack comes from another person's machine. Every object is strict.
 *
 * @see docs/design/neighbouring-packs.md
 */
import * as z from 'zod/mini';
import { PackLayerV4, PackManifestV4 } from './pack-manifest-v4.ts';
import { TerrainSourceV3 } from './pack-manifest-v3.ts';

/** The last zoom of an overview, about 230 m of ground for a pixel; nearer in, terrain packs show more. */
export const OVERVIEW_ZOOM_MAX = 8;

const shared = PackManifestV4.shape;
const source = TerrainSourceV3.shape;
const Zoom = z.number().check(z.int(), z.gte(0), z.lte(OVERVIEW_ZOOM_MAX));

/** The overview pack manifest, version 1. */
export const OverviewManifestV1 = z.strictObject({
  kind: z.literal('overview-pack').check(z.describe('File kind; always overview-pack.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  id: shared.id,
  name: shared.name,
  description: shared.description,
  fictional: shared.fictional,
  contentHash: shared.contentHash.check(
    z.describe('SHA-256 over the box and the content hash and zooms of every layer.'),
  ),
  builtOn: shared.builtOn,
  builder: shared.builder,
  extentE7: shared.extentE7.check(z.describe('Box of the region.')),
  sources: z
    .array(
      z.strictObject({
        id: source.id,
        title: source.title,
        role: source.role,
        licence: source.licence,
        attribution: source.attribution,
        acquiredOn: source.acquiredOn,
        fileSha256: source.fileSha256,
        fileCount: source.fileCount,
      }),
    )
    .check(z.minLength(1), z.maxLength(64), z.describe('The input data of the build.')),
  licence: shared.licence,
  attribution: shared.attribution,
  layers: z
    .array(
      z.extend(PackLayerV4, {
        key: z.enum(['basemap', 'elevation']).check(z.describe('What the archive holds.')),
        minZoom: Zoom.check(z.describe('Lowest zoom the archive holds.')),
        maxZoom: Zoom.check(z.describe('Highest zoom the archive holds; not below `minZoom`.')),
      }),
    )
    .check(z.length(2), z.describe('The two archives of the map, each once.')),
  area: z
    .nullable(z.strictObject({ id: shared.id, name: shared.name }))
    .check(
      z.describe('The large area that was cut into packs, of which this is the overview; or null.'),
    ),
});

/** A parsed overview pack manifest. */
export type OverviewManifest = z.infer<typeof OverviewManifestV1>;
