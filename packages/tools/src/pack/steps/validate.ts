/**
 * Step `validate`: the GDAL is new enough, every input is a file GDAL can read and place on the earth,
 * and the inputs hash of the build (M1 plan 3.3, 4.9).
 *
 * @remarks
 * Owns: the checks of the inputs, the finest source cell, the hash of each input file and the inputs
 * hash.
 * Does not own: the rules of the configuration itself (`../config.ts`, which refuses mixed vertical
 * datums).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the inputs hash holds the configuration with each path replaced by the hashes of its
 * files, so it does not depend on where the files lie. Test: `../pipeline.test.ts`.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { DataError, err, ok, type Result, type UserError } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { sortedJson } from '../../pmtiles/writer.ts';
import { gridRasters, type PackBuildConfig } from '../config.ts';
import {
  MIN_GDAL,
  MIN_GDAL_IMAGERY,
  probeGdal,
  type GdalRunner,
  type GdalVersions,
} from '../gdal/runner.ts';

/**
 * The version of the builder, which the manifest records. It changes when the same inputs would give
 * another pack.
 */
export const BUILDER_VERSION = '2';

/** A step fails because GDAL failed or because an input is wrong. */
export type PackError = UserError | DataError;

/** What the later steps need to know about the inputs. */
export interface Validated {
  readonly versions: GdalVersions;
  /** The smallest cell among the elevation inputs, in millimetres. */
  readonly finestCellMm: number;
  /** The cell of the imagery, in millimetres; null without imagery. */
  readonly imageryCellMm: number | null;
  /** Whether every layer of the vector input is WGS 84 longitude and latitude. */
  readonly isVectorLonLat: boolean;
  /** The cell of each input in the order of `fileSha256`, in millimetres; null for the vector input. */
  readonly cellsMm: readonly (number | null)[];
  /**
   * SHA-256 of the first file of each input: elevation in order, then vector, then imagery, then the
   * rasters of the analysis grid. The sources of the manifest have the same order.
   */
  readonly fileSha256: readonly string[];
  readonly inputsHash: string;
}

const Point = z.tuple([z.number(), z.number()]);

/** What the step reads of `gdalinfo -json`. */
const RasterInfo = z.object({
  files: z.array(z.string()),
  size: Point,
  coordinateSystem: z.optional(z.object({ wkt: z.string() })),
  // UNITS: of the raster's own system: [x, xPerColumn, xPerRow, y, yPerColumn, yPerRow].
  geoTransform: z.optional(z.array(z.number())),
  // UNITS: WGS 84 [longitude, latitude] of the upper left, lower left, lower right, upper right corner.
  wgs84Extent: z.optional(z.object({ coordinates: z.tuple([z.array(Point)]) })),
  bands: z.array(z.object({})),
});

/** What the step reads of `ogrinfo -json`. */
const VectorInfo = z.object({
  layers: z.array(
    z.object({
      geometryFields: z._default(
        z.array(z.object({ coordinateSystem: z.optional(z.object({ wkt: z.string() })) })),
        [],
      ),
    }),
  ),
});

/** Metres of one degree of latitude on a sphere of the earth's mean radius. */
const METRES_PER_DEGREE = 111_195;

function invalid(path: string, message: string): Result<never, DataError> {
  const file = basename(path);
  return err(new DataError('pack.input-invalid', { file }, { message: `${file}: ${message}` }));
}

/** The JSON that `program` says about `path`, checked against `schema`. */
async function info<T extends z.ZodMiniType>(
  runner: GdalRunner,
  program: 'gdalinfo' | 'ogrinfo',
  path: string,
  schema: T,
): Promise<Result<z.infer<T>, PackError>> {
  if (!existsSync(path) || !statSync(path).isFile()) return invalid(path, 'no such file');
  const output = await runner.run(program, ['-json', path]);
  if (!output.ok) return output;
  let json: unknown;
  try {
    json = JSON.parse(output.value.stdout);
  } catch {
    return invalid(path, `${program} gave no JSON`);
  }
  const parsed = schema.safeParse(json);
  return parsed.success ? ok(parsed.data) : invalid(path, `${program} could not describe it`);
}

/** The axis unit of a projected system in metres, as `gdalinfo` writes its WKT. */
const METRE_AXES = /^PROJCRS\[[^]*\bCS\[Cartesian[^]*LENGTHUNIT\["metre",1\b/;

/** The cell of a raster in a system counted in metres, or undefined for another system. */
function gridCellMetres(wkt: string, transform: number[] | undefined): number | undefined {
  if (transform === undefined || !METRE_AXES.test(wkt)) return undefined;
  const [, xc = 0, xr = 0, , yc = 0, yr = 0] = transform;
  return Math.min(Math.hypot(xc, yc), Math.hypot(xr, yr));
}

/**
 * The cell of a placed raster in metres: the shorter of its two, from the corners on a sphere. It is
 * within 1 % of the true cell, which is what a raster in degrees or in feet gets.
 */
function cellMetres(corners: readonly (readonly [number, number])[], size: [number, number]) {
  const [upperLeft, lowerLeft, , upperRight] = corners;
  if (upperLeft === undefined || lowerLeft === undefined || upperRight === undefined) return 0;
  const metres = (a: readonly [number, number], b: readonly [number, number]): number => {
    const north = (b[1] - a[1]) * METRES_PER_DEGREE;
    const middle = (((a[1] + b[1]) / 2) * Math.PI) / 180;
    return Math.hypot((b[0] - a[0]) * METRES_PER_DEGREE * Math.cos(middle), north);
  };
  return Math.min(metres(upperLeft, upperRight) / size[0], metres(upperLeft, lowerLeft) / size[1]);
}

/** SHA-256 of the bytes of a file, in hexadecimal. */
async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const block of createReadStream(path)) hash.update(block as Buffer);
  return hash.digest('hex');
}

/** The files of one vector input: a shapefile keeps its attributes and its CRS in files beside it. */
function vectorFiles(path: string): string[] {
  if (extname(path).toLowerCase() !== '.shp') return [path];
  const stem = join(dirname(path), basename(path, extname(path)));
  const beside = ['.cpg', '.dbf', '.prj', '.shx'].map((end) => `${stem}${end}`);
  return [path, ...beside.filter((file) => existsSync(file))];
}

/** A raster GDAL can place on the earth: its files, its bands and its cell. */
async function checkRaster(
  runner: GdalRunner,
  path: string,
): Promise<Result<{ files: string[]; bands: number; cellM: number }, PackError>> {
  const raster = await info(runner, 'gdalinfo', path, RasterInfo);
  if (!raster.ok) return raster;
  const { coordinateSystem, geoTransform, wgs84Extent, size, bands, files } = raster.value;
  if (!coordinateSystem?.wkt || wgs84Extent === undefined) {
    return invalid(path, 'the raster names no coordinate reference system');
  }
  // GDAL lists the file it was given and the ones beside it that it read, such as a world file.
  const beside = files.map((file) => resolve(file)).filter((file) => file !== path);
  return ok({
    files: [path, ...beside],
    bands: bands.length,
    cellM:
      gridCellMetres(coordinateSystem.wkt, geoTransform) ??
      cellMetres(wgs84Extent.coordinates[0], size),
  });
}

/** Checks the GDAL and every input of `config`, and hashes them. */
export async function validate(
  config: PackBuildConfig,
  runner: GdalRunner,
): Promise<Result<Validated, PackError>> {
  const versions = await probeGdal(runner, config.imagery === null ? MIN_GDAL : MIN_GDAL_IMAGERY);
  if (!versions.ok) return versions;

  /** The files of each input: elevation in the order given, then vector, then imagery. */
  const files: string[][] = [];
  const cells: number[] = [];
  for (const { path } of config.elevation) {
    const raster = await checkRaster(runner, path);
    if (!raster.ok) return raster;
    if (raster.value.bands !== 1) return invalid(path, 'an elevation raster has one band');
    files.push(raster.value.files);
    cells.push(raster.value.cellM);
  }

  const vector = await info(runner, 'ogrinfo', config.vector.path, VectorInfo);
  if (!vector.ok) return vector;
  const systems = vector.value.layers.flatMap((layer) =>
    layer.geometryFields.map((field) => field.coordinateSystem?.wkt),
  );
  if (systems.length === 0 || systems.includes(undefined)) {
    return invalid(config.vector.path, 'no layer, or a layer that names no reference system');
  }
  files.push(vectorFiles(config.vector.path));

  let imageryCellMm: number | null = null;
  if (config.imagery !== null) {
    const raster = await checkRaster(runner, config.imagery.path);
    if (!raster.ok) return raster;
    files.push(raster.value.files);
    imageryCellMm = Math.max(1, Math.round(raster.value.cellM * 1000));
  }

  const extra = gridRasters(config).map(({ input }) => input);
  const extraCells: number[] = [];
  for (const { path } of extra) {
    const raster = await checkRaster(runner, path);
    if (!raster.ok) return raster;
    if (raster.value.bands !== 1) return invalid(path, 'a raster of the grid has one band');
    files.push(raster.value.files);
    extraCells.push(raster.value.cellM);
  }

  const hashes: string[][] = [];
  for (const group of files) {
    const [first = '', ...rest] = group;
    hashes.push([await hashFile(first), ...(await Promise.all(rest.sort().map(hashFile)))]);
  }
  const pictures = config.imagery ? [config.imagery] : [];
  const inputs = [...config.elevation, config.vector, ...pictures, ...extra];
  const byPath = new Map(inputs.map((input, index) => [input.path, hashes[index]]));
  const inputsHash = createHash('sha256')
    .update(
      sortedJson({
        config: JSON.parse(
          JSON.stringify(config, (key, value: unknown) =>
            key === 'path' && typeof value === 'string' ? byPath.get(value) : value,
          ),
        ) as unknown,
        builder: BUILDER_VERSION,
        ...versions.value,
      }),
    )
    .digest('hex');

  const inMm = (cellM: number): number => Math.max(1, Math.round(cellM * 1000));
  return ok({
    versions: versions.value,
    finestCellMm: inMm(Math.min(...cells)),
    cellsMm: [
      ...cells.map(inMm),
      null,
      ...(imageryCellMm === null ? [] : [imageryCellMm]),
      ...extraCells.map(inMm),
    ],
    imageryCellMm,
    isVectorLonLat: systems.every(
      (wkt) => wkt?.startsWith('GEOGCRS[') === true && /ID\["EPSG",4326\]\]\s*$/.test(wkt),
    ),
    fileSha256: hashes.map((group) => group[0] ?? ''),
    inputsHash,
  });
}
