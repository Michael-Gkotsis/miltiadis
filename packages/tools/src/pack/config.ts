/**
 * The configuration of one pack build: its schema and the one way to read it (M1 plan 3.6).
 *
 * @remarks
 * Owns: `PackBuildConfig`, `parsePackBuildConfig`, the rules across its fields, and turning its input
 * paths into absolute ones.
 * Does not own: whether an input file exists or can be read (the `validate` step).
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: an input is a file on this machine. A path into GDAL's virtual file systems (`/vsi…`, which
 * reach the network and archives) is refused, and every path is made absolute, so GDAL cannot take one
 * for a driver's connection string.
 *
 * The SQL of a layer is run by GDAL as written. It is the text of the person who builds the pack.
 */
import { resolve } from 'node:path';
import { DataError, err, ok, PackManifestV1, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';

/** The layer of the frame outline, which the builder writes itself (M1 plan 3.4). */
export const BOUNDARY_LAYER = 'boundary';

/** The zooms of the basemap archive (M1 plan 3.4). */
export const BASEMAP_ZOOMS = { min: 8, max: 15 } as const;

const text = (most: number, description: string) =>
  z.string().check(z.maxLength(most), z.describe(description));

const path = z
  .string()
  .check(z.minLength(1), z.describe('File, absolute or from the folder of the configuration.'));

const isoDate = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));

const source = {
  path,
  title: text(200, 'Title of the source.'),
  licence: text(120, 'Licence of the source.'),
  attribution: text(300, 'Notice that the licence asks to show.'),
};

const number = (least: number, most: number) => z.number().check(z.gte(least), z.lte(most));

const positiveInt = z.number().check(z.int(), z.positive());

/** The configuration of one build, version 1. */
export const PackBuildConfig = z.strictObject({
  kind: z.literal('pack-build-config'),
  schemaVersion: z.literal(1),
  id: PackManifestV1.shape.id,
  name: PackManifestV1.shape.name,
  description: PackManifestV1.shape.description,
  fictional: PackManifestV1.shape.fictional,
  builtOn: isoDate.check(z.describe('Date of the build; also the magnetic evaluation date.')),
  extent: z
    .strictObject({
      minLon: number(-180, 180),
      minLat: number(-80, 84),
      maxLon: number(-180, 180),
      maxLat: number(-80, 84),
    })
    .check(z.describe('The area of the pack, WGS 84 degrees.')),
  utmZone: z
    .union([z.literal('auto'), z.number().check(z.int(), z.gte(1), z.lte(60))])
    .check(z.describe('The working zone; auto takes the zone of the centre of the extent.')),
  elevation: z
    .array(
      z.strictObject({
        ...source,
        verticalDatum: PackManifestV1.shape.verticalDatum,
        acquiredOn: z.nullable(isoDate),
      }),
    )
    .check(z.minLength(1), z.describe('Elevation rasters; a later one lies over an earlier one.')),
  vector: z.strictObject({
    ...source,
    layers: z
      .record(
        z.string().check(z.regex(/^[a-z][a-z0-9_]{0,31}$/)),
        z.strictObject({
          sql: z.string().check(z.describe('SQLite SELECT over the input, with ORDER BY.')),
          minZoom: z.number().check(z.int(), z.gte(BASEMAP_ZOOMS.min), z.lte(BASEMAP_ZOOMS.max)),
        }),
      )
      .check(z.describe('The layers of the basemap, by name.')),
  }),
  imagery: z.nullable(z.strictObject({ ...source, format: z.enum(['webp', 'jpeg', 'png']) })),
  contours: z.strictObject({
    intervalM: positiveInt.check(z.describe('Height between two contours, in metres.')),
    indexEvery: positiveInt.check(z.describe('Every how many contours one is an index contour.')),
    fromCellM: z
      .number()
      .check(z.positive(), z.describe('Cell of the smoothed raster the contours are cut from, m.')),
  }),
  demStepInv: z._default(positiveInt, 64),
  licence: PackManifestV1.shape.licence,
});

/** A parsed build configuration; its paths are absolute. */
export type PackBuildConfig = z.infer<typeof PackBuildConfig>;

/** At most this many layers from the source: the manifest names 16, one of them the boundary. */
const MAX_SOURCE_LAYERS = 15;

/** Why a configuration is `pack.config-invalid`, with the field at fault. */
function invalid(field: string, message: string): Result<never, DataError> {
  return err(new DataError('pack.config-invalid', { field }, { message: `${field}: ${message}` }));
}

/** The first rule across fields that `config` breaks, as given to the builder. */
function brokenRule(config: PackBuildConfig): Result<never, DataError> | undefined {
  const { extent, elevation, vector, imagery } = config;
  if (extent.minLon >= extent.maxLon || extent.minLat >= extent.maxLat) {
    return invalid('extent', 'the minimum of each axis must be below its maximum');
  }
  const datums = new Set(elevation.map((input) => input.verticalDatum));
  if (datums.size > 1) {
    const named = [...datums].join(' and ');
    return invalid('elevation', `one pack has one vertical datum, not ${named}`);
  }
  const layers = Object.entries(vector.layers);
  if (layers.length > MAX_SOURCE_LAYERS) return invalid('vector.layers', 'too many layers');
  for (const [name, { sql }] of layers) {
    if (name === BOUNDARY_LAYER) {
      return invalid(`vector.layers.${name}`, 'the builder writes this layer itself');
    }
    // Without it the order of the features, and so the bytes of the tiles, is not fixed.
    if (!/\border\s+by\b/i.test(sql)) {
      return invalid(`vector.layers.${name}.sql`, 'ORDER BY is required');
    }
  }
  const step = config.demStepInv;
  // The elevation encoding has 256 steps in a metre, so only a power of two keeps a height a whole step.
  if (step > 256 || !Number.isInteger(Math.log2(step))) {
    return invalid('demStepInv', 'a power of two from 1 to 256');
  }
  const paths = [...elevation, vector, ...(imagery === null ? [] : [imagery])];
  const notices = new Set(paths.map((input) => input.attribution));
  if ([...notices].join('; ').length > 400) {
    return invalid(
      'attribution',
      'the notices of all sources together take at most 400 characters',
    );
  }
  const virtual = paths.find((input) => /^[\\/]+vsi/i.test(input.path));
  return virtual === undefined ? undefined : invalid('path', 'a /vsi path is not a file');
}

/**
 * Reads the text of a configuration file.
 *
 * @param json - The text of the file.
 * @param folder - The folder of the file: a relative input path starts there.
 */
export function parsePackBuildConfig(
  json: string,
  folder: string,
): Result<PackBuildConfig, DataError> {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return invalid('(file)', 'not JSON');
  }
  const parsed = PackBuildConfig.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    // A rule about the whole object, such as an unknown key, has an empty path.
    const field = issue?.path.join('.') ?? '';
    return invalid(field === '' ? '(file)' : field, issue?.message ?? 'does not fit the schema');
  }
  const config = parsed.data;
  const broken = brokenRule(config);
  if (broken !== undefined) return broken;
  const absolute = <T extends { readonly path: string }>(input: T): T => ({
    ...input,
    path: resolve(folder, input.path),
  });
  return ok({
    ...config,
    elevation: config.elevation.map(absolute),
    vector: absolute(config.vector),
    imagery: config.imagery === null ? null : absolute(config.imagery),
  });
}
