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
import {
  DataError,
  err,
  GRID_CELL_LADDER_MM,
  ok,
  PACK_ATTRIBUTION_MAX,
  PACK_ORIGINALS_MAX,
  PackManifestV1,
  PackManifestV2,
  PackManifestV4,
  type Result,
} from '@miltiadis/domain';
import * as z from 'zod/mini';

/** The layer of the frame outline, which the builder writes itself (M1 plan 3.4). */
export const BOUNDARY_LAYER = 'boundary';

/** The zooms of the basemap archive (M1 plan 3.4). */
export const BASEMAP_ZOOMS = { min: 5, max: 15 } as const;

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
  attribution: text(PACK_ATTRIBUTION_MAX, 'Notice that the licence asks to show.'),
};

const number = (least: number, most: number) => z.number().check(z.gte(least), z.lte(most));

const positiveInt = z.number().check(z.int(), z.positive());

const under = z
  .optional(z.array(path))
  .check(z.describe('More files of the same kind, which lie under it, the lowest first.'));

const raster = z.nullable(z.strictObject({ ...source, under }));

/** The classes of a land cover raster, as the manifest lists them. */
const { surfaceClasses } = PackManifestV2.shape.analysisGrid.def.innerType.shape;

/** The highest object that the grid holds, in millimetres. */
const OBJECT_MAX_MM = 63_500;

const objectHeight = (usual: number, description: string) =>
  z._default(positiveInt.check(z.lte(OBJECT_MAX_MM)), usual).check(z.describe(description));

/** Buildings and woods whose heights nobody surveyed (ADR-0094). */
const Objects = z.strictObject({
  buildings: z
    .nullable(
      z.strictObject({
        ...source,
        sql: z
          .string()
          .check(
            z.describe(
              'SQLite SELECT of outlines, with the columns `height` in metres and `floors`; NULL where not known.',
            ),
          ),
      }),
    )
    .check(z.describe('Outlines of buildings; null to take only the trees of `canopy`.')),
  typicalMm: objectHeight(8000, 'Height of a building with neither height nor floors.'),
  floorMm: objectHeight(3000, 'Height of one floor.'),
});

/** The heights that analysis reads (M2 plan 3.1, 13.3). */
const Grid = z.strictObject({
  verticalErrorMm: positiveInt.check(
    z.describe(
      'Vertical error of the elevation, and of `dsm`, as a root-mean-square error; the largest of several.',
    ),
  ),
  verticalErrorBasis: z.enum(['rmse', 'le90-converted', 'declared-by-user']),
  frameCellMm: z
    ._default(z.union([z.literal('auto'), z.literal(GRID_CELL_LADDER_MM)]), 'auto')
    .check(z.describe('Cell of level 0; auto takes 1 m, or the finest that fits.')),
  dsm: z
    ._default(raster, null)
    .check(z.describe('Heights of the surface, trees and buildings included, in metres.')),
  canopy: z._default(raster, null).check(z.describe('Heights of trees above ground, in metres.')),
  objects: z
    .optional(Objects)
    .check(
      z.describe(
        'Estimated buildings and, from `canopy`, woods for the surface where `dsm` has no height; none when left out.',
      ),
    ),
  landcover: z._default(raster, null).check(z.describe('Whole codes from 0 to 254.')),
  classes: z._default(surfaceClasses, []).check(z.describe('The meaning of each code.')),
});

/** The files behind the inputs, which may be converted copies of them. */
const Originals = z.strictObject({
  isKept: z.boolean().check(z.describe('Whether the pack holds a copy of each.')),
  sets: z.array(
    z.strictObject({
      of: z
        .string()
        .check(z.describe('The source they belong to: elevation-1, vector, imagery, dsm, …')),
      name: z
        .optional(z.string())
        .check(z.describe('Name of the first file as shown; that of the file when left out.')),
      said: z
        .optional(PackManifestV4.shape.originals.def.element.shape.said)
        .check(z.describe('What the planner said of the files; it goes into the manifest.')),
      files: z
        .array(path)
        .check(z.minLength(1), z.describe('Files that belong together, the main one first.')),
      isLeftOut: z
        .optional(z.boolean())
        .check(z.describe('The pack holds no copy of these, whatever `isKept` says.')),
    }),
  ),
});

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
        under,
        verticalDatum: PackManifestV1.shape.verticalDatum,
        acquiredOn: z.nullable(isoDate),
        /** The ground was worked out by a rule and not measured (ADR-0096). */
        isEstimate: z.optional(z.boolean()),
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
  imagery: z.nullable(
    z.strictObject({
      ...source,
      format: z.enum(['webp', 'jpeg', 'png']),
      under: z
        .optional(z.array(path))
        .check(
          z.describe('More pictures of the same bands, which lie under it, the lowest first.'),
        ),
    }),
  ),
  contours: z.strictObject({
    intervalM: positiveInt.check(z.describe('Height between two contours, in metres.')),
    indexEvery: positiveInt.check(z.describe('Every how many contours one is an index contour.')),
    fromCellM: z
      .number()
      .check(z.positive(), z.describe('Cell of the smoothed raster the contours are cut from, m.')),
  }),
  quality: z
    .optional(z.enum(['exact', 'smaller']))
    .check(z.describe('How much of the inputs the pack keeps; smaller when left out.')),
  demStepInv: z._default(positiveInt, 64),
  grid: z
    ._default(z.nullable(Grid), null)
    .check(z.describe('The analysis grid; null makes a pack that only shows a map.')),
  licence: PackManifestV1.shape.licence,
  originals: z
    .optional(Originals)
    .check(
      z.describe('The files that the inputs were made of; left out, the inputs stand for them.'),
    ),
});

/** A parsed build configuration; its paths are absolute. */
export type PackBuildConfig = z.infer<typeof PackBuildConfig>;

/** The configuration of an analysis grid. */
export type GridConfig = z.infer<typeof Grid>;

/** The estimated buildings and woods of a grid. */
export type ObjectsConfig = NonNullable<GridConfig['objects']>;

/** The files of one source, the lowest first. */
export const filesOfInput = ({
  path: top,
  under: lower = [],
}: {
  readonly path: string;
  readonly under?: readonly string[] | undefined;
}): string[] => [...lower, top];

/** The elevation rasters in the order in which they lie over each other. */
export const elevationFiles = (config: PackBuildConfig): string[] =>
  config.elevation.flatMap(filesOfInput);

/** A raster of the grid beside the elevation. */
type GridRaster = NonNullable<GridConfig['dsm']>;

/** The rasters of the grid beside the elevation, in the order of the manifest's sources. */
export const gridRasters = (config: PackBuildConfig) =>
  (['dsm', 'canopy', 'landcover'] as const).flatMap((key) => {
    const input = config.grid?.[key] ?? null;
    return input === null ? [] : [{ key, input }];
  });

/** The outlines of buildings that get estimated heights, or null. */
export const outlinesOf = (config: PackBuildConfig) => config.grid?.objects?.buildings ?? null;

/** The `id` of each source of the manifest, in its order. */
export const sourceIds = (config: PackBuildConfig): string[] => [
  ...config.elevation.map((_, i) => `elevation-${String(i + 1)}`),
  'vector',
  ...(config.imagery === null ? [] : ['imagery']),
  ...gridRasters(config).map(({ key }) => key),
  ...(outlinesOf(config) === null ? [] : ['buildings']),
];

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
  if (config.quality === 'exact' && imagery?.format === 'jpeg') {
    return invalid('imagery.format', 'an exact pack takes webp or png, which lose nothing');
  }
  // The elevation encoding has 256 steps in a metre, so only a power of two keeps a height a whole step.
  if (step > 256 || !Number.isInteger(Math.log2(step))) {
    return invalid('demStepInv', 'a power of two from 1 to 256');
  }
  if (config.grid !== null) {
    const { classes, landcover } = config.grid;
    if ((landcover === null) !== (classes.length === 0)) {
      return invalid('grid.classes', 'land cover needs its classes, and classes need land cover');
    }
    const { objects, canopy } = config.grid;
    if (objects?.buildings === null && canopy === null) {
      return invalid('grid.objects', 'needs outlines of buildings or heights of trees');
    }
  }
  const outlines = outlinesOf(config);
  const extra = [
    ...gridRasters(config).map(({ input }) => input),
    ...(outlines === null ? [] : [outlines]),
  ];
  const paths = [...elevation, vector, ...(imagery === null ? [] : [imagery]), ...extra];
  const notices = new Set(paths.map((input) => input.attribution));
  if ([...notices].join('; ').length > PACK_ATTRIBUTION_MAX) {
    return invalid(
      'attribution',
      `the notices of all sources together take at most ${String(PACK_ATTRIBUTION_MAX)} characters`,
    );
  }
  const sets = config.originals?.sets ?? [];
  const ids = new Set(sourceIds(config));
  const unknown = sets.find(({ of }) => !ids.has(of));
  if (unknown !== undefined) return invalid('originals.sets', `no source ${unknown.of}`);
  const originals = sets.flatMap((set) => set.files);
  if (originals.length > PACK_ORIGINALS_MAX) {
    return invalid('originals.sets', `at most ${String(PACK_ORIGINALS_MAX)} files`);
  }
  const lower = [
    ...elevation.flatMap((input) => input.under ?? []),
    ...(imagery?.under ?? []),
    ...gridRasters(config).flatMap(({ input }) => input.under ?? []),
  ];
  const files = [...paths.map((input) => input.path), ...lower, ...originals];
  const virtual = files.find((file) => /^[\\/]+vsi/i.test(file));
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
  const absoluteOrNull = (input: GridRaster | null): GridRaster | null =>
    input && {
      ...absolute(input),
      ...(input.under && { under: input.under.map((file) => resolve(folder, file)) }),
    };
  const { grid } = config;
  return ok({
    ...config,
    elevation: config.elevation.map(absolute),
    vector: absolute(config.vector),
    imagery: config.imagery && {
      ...absolute(config.imagery),
      ...(config.imagery.under && {
        under: config.imagery.under.map((file) => resolve(folder, file)),
      }),
    },
    ...(config.originals && {
      originals: {
        ...config.originals,
        sets: config.originals.sets.map((set) => ({
          ...set,
          files: set.files.map((file) => resolve(folder, file)),
        })),
      },
    }),
    grid: grid && {
      ...grid,
      dsm: absoluteOrNull(grid.dsm),
      canopy: absoluteOrNull(grid.canopy),
      landcover: absoluteOrNull(grid.landcover),
      ...(grid.objects && {
        objects: {
          ...grid.objects,
          buildings: grid.objects.buildings && absolute(grid.objects.buildings),
        },
      }),
    },
  });
}
