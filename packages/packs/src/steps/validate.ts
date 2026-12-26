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
import { existsSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import {
  DataError,
  err,
  GRID_CELL_LADDER_MM,
  ok,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import * as z from 'zod/mini';
import { sortedJson } from '../pmtiles/writer.ts';
import { filesOfInput, gridRasters, outlinesOf, type PackBuildConfig } from '../config.ts';
import type { HeightCells, Lattice, PicturePixels } from '../quality.ts';
import { utmEpsg } from './frame.ts';
import { hashFile } from './originals.ts';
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
  /** The cells of each elevation input, in order. */
  readonly heights: readonly HeightCells[];
  /** The cells of the heights with trees and buildings; none in a pack without them. */
  readonly surfaces: readonly HeightCells[];
  /** The pixels of each picture, the one on top first; none without imagery. */
  readonly pictures: readonly PicturePixels[];
  /** The bands of the imagery without transparency. */
  readonly imageryColours: number;
  /** Whether every layer of the vector input is WGS 84 longitude and latitude. */
  readonly isVectorLonLat: boolean;
  /** The cell of each input in the order of `fileSha256`, in millimetres; null for the vector input. */
  readonly cellsMm: readonly (number | null)[];
  /**
   * SHA-256 of the first file of each input: elevation in order, then vector, then imagery, then the
   * rasters of the analysis grid, then the outlines of buildings. The sources of the manifest have the same order.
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
  bands: z.array(z.object({ colorInterpretation: z.optional(z.string()) })),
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

/** A UTM zone on WGS 84 in WKT, alone or with a reference of heights. */
const UTM_WGS84 = /^(?:COMPOUNDCRS\["[^"]*",\s*)?PROJCRS\["WGS 84 \/ UTM zone (\d{1,2})([NS])"/;

/** The cells of a raster that lie on whole cells of a UTM zone, or null. */
function latticeOf(wkt: string, transform: number[] | undefined): Lattice | null {
  const [, zone, half] = UTM_WGS84.exec(wkt) ?? [];
  if (zone === undefined || transform === undefined) return null;
  const [west = 0, across = 0, xr = 0, north = 0, yc = 0, down = 0] = transform;
  const cellMm = GRID_CELL_LADDER_MM.find((cell) => cell === across * 1000);
  if (cellMm === undefined || down !== -across || xr !== 0 || yc !== 0) return null;
  const isWhole = [west, north].every((edge) => Number.isInteger(edge / across));
  const hemisphere = half === 'N' ? 'N' : 'S';
  return isWhole ? { crs: utmEpsg({ utmZone: Number(zone), hemisphere }), cellMm } : null;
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

/** How far the edges of a raster are turned against the rows and columns of the map, from 0 to 45 degrees. */
function turnOf(corners: readonly (readonly [number, number])[]): number {
  const [upperLeft, lowerLeft, , upperRight] = corners;
  if (upperLeft === undefined || lowerLeft === undefined || upperRight === undefined) return 0;
  // UNITS: degrees of longitude; the map's y in the same unit.
  const y = (lat: number): number => (Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI;
  const turns = [upperRight, lowerLeft].map((to) => {
    const angle = Math.atan2(y(to[1]) - y(upperLeft[1]), to[0] - upperLeft[0]) / (Math.PI / 2);
    return Math.abs(angle - Math.round(angle)) * 90;
  });
  return Math.max(...turns);
}

/** The files of one vector input: a shapefile keeps its attributes and its CRS in files beside it. */
function vectorFiles(path: string): string[] {
  if (extname(path).toLowerCase() !== '.shp') return [path];
  const stem = join(dirname(path), basename(path, extname(path)));
  const beside = ['.cpg', '.dbf', '.prj', '.shx'].map((end) => `${stem}${end}`);
  return [path, ...beside.filter((file) => existsSync(file))];
}

interface CheckedRaster {
  readonly files: string[];
  readonly bands: number;
  /** The bands without transparency. */
  readonly colours: number;
  readonly cellM: number;
  readonly turnDeg: number;
  readonly lattice: Lattice | null;
}

/** A raster GDAL can place on the earth: its files, its bands and its cells. */
async function checkRaster(
  runner: GdalRunner,
  path: string,
): Promise<Result<CheckedRaster, PackError>> {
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
    colours: bands.filter((band) => band.colorInterpretation !== 'Alpha').length,
    lattice: latticeOf(coordinateSystem.wkt, geoTransform),
    turnDeg: turnOf(wgs84Extent.coordinates[0]),
    cellM:
      gridCellMetres(coordinateSystem.wkt, geoTransform) ??
      cellMetres(wgs84Extent.coordinates[0], size),
  });
}

/** The coordinate systems of the layers of a vector file; a file without one is refused. */
async function systemsOf(runner: GdalRunner, path: string): Promise<Result<string[], PackError>> {
  const vector = await info(runner, 'ogrinfo', path, VectorInfo);
  if (!vector.ok) return vector;
  const systems = vector.value.layers.flatMap((layer) =>
    layer.geometryFields.map((field) => field.coordinateSystem?.wkt),
  );
  const named = systems.filter((wkt) => wkt !== undefined);
  return named.length === 0 || named.length < systems.length
    ? invalid(path, 'no layer, or a layer that names no reference system')
    : ok(named);
}

/** Checks the GDAL and every input of `config`, and hashes them. */
export async function validate(
  config: PackBuildConfig,
  runner: GdalRunner,
): Promise<Result<Validated, PackError>> {
  const outlines = outlinesOf(config);
  // Both cut pictures and drawn outlines need the programs of `gdal`.
  const isNewer = config.imagery !== null || outlines !== null;
  const versions = await probeGdal(runner, isNewer ? MIN_GDAL_IMAGERY : MIN_GDAL);
  if (!versions.ok) return versions;

  const inMm = (cellM: number): number => Math.max(1, Math.round(cellM * 1000));
  /** The files of each input: elevation in the order given, then vector, then imagery. */
  const files: string[][] = [];
  const cells: number[] = [];
  const heights: HeightCells[] = [];
  /** What GDAL reads for each file that lies under another of its source. */
  const lower = new Map<string, string[]>();
  for (const input of config.elevation) {
    const own: number[] = [];
    for (const path of filesOfInput(input)) {
      const raster = await checkRaster(runner, path);
      if (!raster.ok) return raster;
      if (raster.value.bands !== 1) return invalid(path, 'an elevation raster has one band');
      const { cellM, lattice } = raster.value;
      if (path === input.path) files.push(raster.value.files);
      else lower.set(path, raster.value.files);
      own.push(cellM);
      heights.push({ cellMm: inMm(cellM), lattice });
    }
    cells.push(Math.min(...own));
  }

  const vector = await systemsOf(runner, config.vector.path);
  if (!vector.ok) return vector;
  const systems = vector.value;
  files.push(vectorFiles(config.vector.path));

  const pictures: PicturePixels[] = [];
  const pixelsOf = ({ cellM, turnDeg }: CheckedRaster) => ({ cellMm: inMm(cellM), turnDeg });
  let imageryColours = 0;
  if (config.imagery !== null) {
    const raster = await checkRaster(runner, config.imagery.path);
    if (!raster.ok) return raster;
    pictures.push(pixelsOf(raster.value));
    for (const path of config.imagery.under ?? []) {
      const under = await checkRaster(runner, path);
      if (!under.ok) return under;
      if (under.value.colours !== raster.value.colours) {
        return invalid(path, 'the pictures of a pack have the same number of colours');
      }
      pictures.push(pixelsOf(under.value));
      lower.set(path, under.value.files);
    }
    files.push(raster.value.files);
    imageryColours = raster.value.colours;
  }

  const extra = gridRasters(config).map(({ input }) => input);
  const extraCells: number[] = [];
  const surfaces: HeightCells[] = [];
  for (const { path, under = [] } of extra) {
    const layered: CheckedRaster[] = [];
    for (const one of [path, ...under]) {
      const raster = await checkRaster(runner, one);
      if (!raster.ok) return raster;
      if (raster.value.bands !== 1) return invalid(one, 'a raster of the grid has one band');
      layered.push(raster.value);
      if (one === path) files.push(raster.value.files);
      else lower.set(one, raster.value.files);
    }
    extraCells.push(Math.min(...layered.map(({ cellM }) => cellM)));
    if (path !== config.grid?.dsm?.path) continue;
    for (const { cellM, lattice } of layered) surfaces.push({ cellMm: inMm(cellM), lattice });
  }
  if (outlines !== null) {
    const placed = await systemsOf(runner, outlines.path);
    if (!placed.ok) return placed;
    files.push(vectorFiles(outlines.path));
  }

  const hashesOf = async (groups: readonly (readonly string[])[]): Promise<string[][]> => {
    const hashes: string[][] = [];
    for (const [first = '', ...beside] of groups) {
      hashes.push([await hashFile(first), ...(await Promise.all(beside.sort().map(hashFile)))]);
    }
    return hashes;
  };
  const hashes = await hashesOf(files);
  const lowerHashes = await hashesOf([...lower.values()]);
  const byLowerPath = new Map([...lower.keys()].map((path, index) => [path, lowerHashes[index]]));
  const imagery = config.imagery ? [config.imagery] : [];
  const drawn = outlines === null ? [] : [outlines];
  const inputs = [...config.elevation, config.vector, ...imagery, ...extra, ...drawn];
  const byPath = new Map(inputs.map((input, index) => [input.path, hashes[index]]));
  const inputsHash = createHash('sha256')
    .update(
      sortedJson({
        config: JSON.parse(
          JSON.stringify(config, (key, value: unknown) => {
            if (key === 'under' && Array.isArray(value)) {
              return value.map((path: string) => byLowerPath.get(path));
            }
            // Where the inputs came from does not change what is made of them.
            if (key === 'originals') return undefined;
            return key === 'path' && typeof value === 'string' ? byPath.get(value) : value;
          }),
        ) as unknown,
        builder: BUILDER_VERSION,
        ...versions.value,
      }),
    )
    .digest('hex');

  return ok({
    versions: versions.value,
    finestCellMm: inMm(Math.min(...cells)),
    heights,
    surfaces,
    cellsMm: [
      ...cells.map(inMm),
      null,
      ...pictures.slice(0, 1).map(({ cellMm }) => cellMm),
      ...extraCells.map(inMm),
      ...drawn.map(() => null),
    ],
    pictures,
    imageryColours,
    isVectorLonLat: systems.every(
      (wkt) => wkt.startsWith('GEOGCRS[') && /ID\["EPSG",4326\]\]\s*$/.test(wkt),
    ),
    fileSha256: hashes.map((group) => group[0] ?? ''),
    inputsHash,
  });
}
