/**
 * Contour lines and spot heights among a planner's files: which layers carry heights, what is known of them,
 * and the raster that the steps of a build read in their place (M18 plan, T06).
 *
 * @remarks
 * Owns: how such a layer is recognised, and bringing the shapes of several files into one surface.
 * Does not own: the surface itself (`../from-shapes/`) or files that hold a raster already (`inspect.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * INVARIANT: a number counts as a height only where the file calls it one. A road with a column `level` stays
 * a road.
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DataError, err, ok, utmZoneOf, type Result, type UserError } from '@miltiadis/domain';
import {
  cellFor,
  leftOutErrorMm,
  rasterOfTriangles,
  type TriangleOptions,
  type TriangleRaster,
  type Vertices,
} from '../from-shapes/triangles.ts';
import {
  writeVertices,
  type HeightLayer,
  type ShapesFile,
  type VertexFacts,
} from '../from-shapes/vertices.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { boundsIn, frame, utmEpsg } from '../steps/frame.ts';
import { plain, type LayerFacts } from './feature-rules.ts';
import type { BuildContext } from '../pipeline.ts';
import { METRES_PER_FOOT, unitsOf } from './file-facts.ts';
import type { Box, HeightsFile } from './inspect.ts';
import { sampledGround } from './point-files.ts';
import { rastersOfPoints } from './point-rasters.ts';

/** The shapes behind the heights of a file, and their points as the inspection wrote them. */
export interface HeightShapes extends ShapesFile {
  readonly written: Vertices & { readonly crs: string };
  /**
   * Root-mean-square error of the heights between them in millimetres, found by leaving some out; null when
   * there are too few.
   */
  readonly errorMm: number | null;
}

/** Vertices in each of the blocks in which the error is measured: a file must be looked at in seconds. */
const ERROR_POINTS = 100_000;
/** How far from a sheet others still say how its lines go on, in degrees: about 5 km. */
const BESIDE_DEG = 0.05;

/** The columns with a height, the likeliest first; the unit may follow the name. */
const HEIGHT_FIELD =
  /^(?:elev(?:ation|atio)?|contour(?:_?elev?)?|ele|height|hgt|alt(?:itude)?|z(?:_?(?:value|coord))?|point_z|ypsos|ypsometro|υψοσ|υψομετρο)(?:_?(?:m|ft|feet|metres?|meters?))?$/;
const FEET_FIELD = /(?:ft|feet)$/;
const METRES_FIELD = /(?:m|metres?|meters?)$/;
const LINE_WORDS = /contour|isoline|isohypse|hypso|isoyps|ισουψ|υψομετρ|ypsometr/;
const POINT_WORDS = /spot|height|elevation|levels|survey|trig|υψομετρ|ypsometr/;
/** The columns of a bare table of points: coordinates, a height and a number for each row. */
const BARE_FIELD =
  /^(?:x|y|lon|lng|long|longitude|lat|latitude|easting|northing|east|north|e|n|x_?coord|y_?coord|point_[xy]|id|fid|ogc_fid|nr|no|point|code|class|classification|gpkg_fid)$/;

/** Whether `name` calls lines contours, or points heights. */
export const isNamedHeights = (name: string, isLines: boolean): boolean =>
  (isLines ? LINE_WORDS : POINT_WORDS).test(plain(name));

/**
 * Where the heights of `layer` are, or null when it does not call any number a height. With `isSaid` the planner
 * says that the shapes are heights, and only the number is looked for.
 */
export function heightLayerOf(
  layer: LayerFacts,
  isSaid = false,
): Pick<HeightLayer, 'name' | 'field'> | null {
  const type = layer.geometry.toUpperCase();
  const fields = layer.fields.map((name) => ({ name, said: plain(name) }));
  const heights = fields.filter(({ said }) => HEIGHT_FIELD.test(said));
  const field = heights[0]?.name ?? null;
  const has3d = / ?Z|25D|3D/.test(type.replace(/^(?:MULTI)?(?:POINT|LINESTRING)/, ''));
  if (field === null && !has3d) return null;
  if (isSaid) return type.includes('POLYGON') ? null : { name: layer.name, field };
  const isLine = type.includes('LINE');
  // Points with two kinds of height, as above the sea and above the ground: the planner says that they are any.
  if (!isLine && heights.length > 1) return null;
  const isBare =
    type.includes('POINT') &&
    field !== null &&
    fields.every(({ name, said }) => name === field || BARE_FIELD.test(said));
  const isNamed = isNamedHeights(`${layer.name} ${layer.file}`, isLine);
  if (!isBare && !(isNamed && (isLine || type.includes('POINT')))) return null;
  return { name: layer.name, field };
}

/** The system in metres in which points are joined, that of a pack in the same place, and a box in it. */
interface Place {
  readonly crs: string;
  readonly box: VertexFacts['box'];
}

/** `box` in the zone of a pack around its middle. */
function placeOf([minLon, minLat, maxLon, maxLat]: Box): Result<Place, DataError> {
  const latDeg = (minLat + maxLat) / 2;
  const zone = utmZoneOf({ latDeg, lonDeg: (minLon + maxLon) / 2 });
  const isSouth = latDeg < 0;
  const bounds = zone.ok ? boundsIn({ minLon, minLat, maxLon, maxLat }, zone.value, isSouth) : null;
  if (!zone.ok || bounds === null) {
    const message = 'the heights lie in no UTM zone';
    return err(new DataError('pack.extent-out-of-zone', { field: 'elevation' }, { message }));
  }
  return ok({
    crs: utmEpsg({ utmZone: zone.value, hemisphere: isSouth ? 'S' : 'N' }),
    box: [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY],
  });
}

/** What a file of heights as shapes gives, besides what is known of every file. */
export type ShapesFound = Pick<HeightsFile, 'cellMm' | 'minM' | 'maxM' | 'shapes'>;

/** Whole cells around `box`, in metres of the system `crs`. */
function cellsAround(box: VertexFacts['box'], crs: string, cellM: number): TriangleRaster {
  const [west, south, east, north] = box.map((edge) => edge / cellM) as [
    number,
    number,
    number,
    number,
  ];
  const [col, row] = [Math.floor(west), Math.floor(south)];
  const [cols, rows] = [Math.ceil(east) - col, Math.ceil(north) - row];
  return {
    ...{ crs, cellM, west: col * cellM, south: row * cellM },
    ...{ cols: Math.max(1, cols), rows: Math.max(1, rows) },
  };
}

/**
 * Reads the heights of `layers` in a file that lies in `box`, and measures how well they give the ground
 * between them. A column that names no unit has that of the system `wkt` of its layer.
 *
 * @returns What is known of the heights, or null when no shape has one.
 */
export async function inspectShapes(
  { path, openWith }: Pick<ShapesFile, 'path' | 'openWith'>,
  layers: readonly (Omit<HeightLayer, 'toMetres'> & { readonly wkt: string })[],
  box: Box,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<ShapesFound | null, UserError | DataError>> {
  const place = placeOf(box);
  if (!place.ok) return place;
  const { crs } = place.value;
  const unitOf = (field: string | null, wkt: string): number => {
    const name = field === null ? '' : plain(field);
    if (FEET_FIELD.test(name)) return METRES_PER_FOOT;
    return METRES_FIELD.test(name) ? 1 : unitsOf(wkt).up;
  };
  const file: ShapesFile = {
    ...{ path, openWith },
    layers: layers.map(({ wkt, ...layer }) => ({ ...layer, toMetres: unitOf(layer.field, wkt) })),
  };
  const written = join(workDir, `points-${randomUUID().slice(0, 8)}.bin`);
  const facts = await writeVertices(file, crs, written, runner);
  if (!facts.ok) return facts;
  // Three points make the first triangle.
  if (facts.value === null || facts.value.count < 3) return ok(null);
  const vertices: Vertices = { path: written, facts: facts.value };
  const cellM = cellFor(facts.value);
  const raster = cellsAround(facts.value.box, crs, cellM);
  const error = await leftOutErrorMm([vertices], raster, runner, workDir, {
    blockPoints: ERROR_POINTS,
  });
  if (!error.ok) return error;
  return ok({
    cellMm: Math.round(cellM * 1000),
    minM: Math.round(facts.value.minM),
    maxM: Math.round(facts.value.maxM),
    shapes: { ...file, written: { ...vertices, crs }, errorMm: error.value },
  });
}

/** Files whose heights make one raster, and that raster; one file alone is its own. */
export interface ReadableHeights {
  readonly files: readonly HeightsFile[];
  readonly raster: HeightsFile;
  /** Heights with trees and buildings that the same files give, as laser points do. */
  readonly surface?: HeightsFile;
}

/** How closely the raster of shapes is worked out. */
export interface ShapeDetail extends TriangleOptions {
  /** No cell is smaller, in millimetres. */
  readonly leastCellMm: number;
}

/**
 * `files` as rasters in `area`, in their order. Contour lines and spot heights of all files with the same
 * vertical reference become one raster, which stands where the first of them stood; in an area larger than a pack
 * they become several when they lie too far apart for one zone. Those beside the area are left out.
 */
export async function readableHeights(
  files: readonly HeightsFile[],
  area: Box,
  detail: ShapeDetail,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile' | 'signal'>,
): Promise<Result<ReadableHeights[], UserError | DataError>> {
  const { runner, workDir } = context;
  const readable: ReadableHeights[] = [];
  const isDone = new Set<HeightsFile>();
  const here = files.filter(
    (file) => (file.points ?? file.shapes) === undefined || meets(file.box, area),
  );
  for (const file of here) {
    if (isDone.has(file)) continue;
    if (file.points !== undefined) {
      const same = here.filter(
        ({ points, crs, verticalDatum }) =>
          points && crs === file.crs && verticalDatum === file.verticalDatum,
      );
      for (const one of same) isDone.add(one);
      const made = await pointHeights(same, area, detail, context);
      if (!made.ok) return made;
      readable.push({ files: same, ...made.value });
      continue;
    }
    if (file.shapes === undefined) {
      readable.push({ files: [file], raster: file });
      continue;
    }
    const isAlike = (one: HeightsFile): boolean =>
      one.shapes !== undefined && one.verticalDatum === file.verticalDatum;
    const together: HeightsFile[] = [];
    for (const one of here) {
      if (!isAlike(one) || isDone.has(one)) continue;
      if (one !== file && !placeOf(placedIn(area, [...together, one])).ok) continue;
      together.push(one);
      isDone.add(one);
    }
    // The ground between two sheets lies between lines of both, also where only one of them counts here.
    const [west, south, east, north] = within(area, around(together));
    const wide: Box = [
      ...([west - BESIDE_DEG, south - BESIDE_DEG] as const),
      ...([east + BESIDE_DEG, north + BESIDE_DEG] as const),
    ];
    const beside = files.filter(
      (one) =>
        isAlike(one) &&
        !together.includes(one) &&
        meets(one.box, wide) &&
        placeOf(around([...together, one])).ok,
    );
    const raster = await rasterOf(together, beside, area, detail, runner, workDir);
    if (!raster.ok) return raster;
    if (raster.value !== null) readable.push({ files: together, raster: raster.value });
  }
  return ok(readable);
}

/** The heights that laser points give: from a part of them for a small picture, else from all. */
async function pointHeights(
  files: readonly HeightsFile[],
  area: Box,
  { leastCellMm, ...options }: ShapeDetail,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile' | 'signal'>,
): Promise<Result<Pick<ReadableHeights, 'raster' | 'surface'>, UserError | DataError>> {
  if (options.mostPoints !== undefined) {
    const raster = await sampledGround(files, leastCellMm, options, context);
    return raster.ok ? ok({ raster: raster.value }) : raster;
  }
  const rasters = await rastersOfPoints(files, area, leastCellMm, context);
  if (!rasters.ok) return rasters;
  return ok({ raster: rasters.value.ground, surface: rasters.value.surface });
}

/** Whether two boxes share ground. */
const meets = (own: Box, other: Box): boolean =>
  own[0] < other[2] && own[2] > other[0] && own[1] < other[3] && own[3] > other[1];

/** The box around `files`. */
function around(files: readonly HeightsFile[]): Box {
  const edges = ([0, 1, 2, 3] as const).map((edge) => files.map(({ box }) => box[edge]));
  const [wests = [], souths = [], easts = [], norths = []] = edges;
  return [Math.min(...wests), Math.min(...souths), Math.max(...easts), Math.max(...norths)];
}

/** The part of `own` that lies in `area`. */
const within = (area: Box, own: Box): Box => [
  Math.max(area[0], own[0]),
  Math.max(area[1], own[1]),
  Math.min(area[2], own[2]),
  Math.min(area[3], own[3]),
];

/**
 * The part of `area` that `files` are placed in. That of a pack is all of it, so that their cells lie in its zone. A
 * larger area may reach too far for one zone, and only the part that holds the files counts.
 */
function placedIn(area: Box, files: readonly HeightsFile[]): Box {
  const [minLon, minLat, maxLon, maxLat] = area;
  if (frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: 'auto' }).ok) return area;
  return within(area, around(files));
}

/**
 * One raster of the shapes of `files`, as far as they reach into `area`; null when no cell gets a height. The shapes
 * of `beside` count where they lie around it.
 */
async function rasterOf(
  files: readonly HeightsFile[],
  beside: readonly HeightsFile[],
  area: Box,
  { leastCellMm, ...options }: ShapeDetail,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<HeightsFile | null, UserError | DataError>> {
  const place = placeOf(placedIn(area, files));
  if (!place.ok) return place;
  const { crs } = place.value;
  const sources: Vertices[] = [];
  /** The boxes of `files` alone: the raster reaches no farther. */
  const boxes: VertexFacts['box'][] = [];
  for (const file of [...files, ...beside]) {
    const { shapes } = file;
    if (shapes === undefined) continue;
    if (shapes.written.crs === crs && existsSync(shapes.written.path)) {
      sources.push(shapes.written);
      if (files.includes(file)) boxes.push(shapes.written.facts.box);
      continue;
    }
    // Written in the zone beside this one when the file was inspected.
    const path = join(workDir, `points-${randomUUID().slice(0, 8)}.bin`);
    const facts = await writeVertices(shapes, crs, path, runner);
    if (!facts.ok) return facts;
    if (facts.value === null) continue;
    sources.push({ path, facts: facts.value });
    if (files.includes(file)) boxes.push(facts.value.box);
  }
  const [first] = files;
  if (first === undefined || boxes.length === 0) {
    const message = 'no shape has a height';
    return err(new DataError('pack.input-invalid', { field: 'elevation' }, { message }));
  }
  const [west, south, east, north] = place.value.box;
  const box = [
    Math.max(west, Math.min(...boxes.map((own) => own[0]))),
    Math.max(south, Math.min(...boxes.map((own) => own[1]))),
    Math.min(east, Math.max(...boxes.map((own) => own[2]))),
    Math.min(north, Math.max(...boxes.map((own) => own[3]))),
  ] as const;
  if (box[0] >= box[2] || box[1] >= box[3]) return ok(null);
  const cellMm = Math.max(leastCellMm, Math.min(...files.map((file) => file.cellMm)));
  const raster = cellsAround(box, crs, cellMm / 1000);
  const path = await rasterOfTriangles(sources, raster, runner, workDir, options);
  if (!path.ok) return path;
  if (path.value === null) return ok(null);
  return ok({
    ...{ kind: 'heights', path: path.value, shownName: first.shownName, box: first.box },
    ...{ crs, cellMm, toMetres: 1, isScaled: false, known: null },
    minM: Math.min(...files.map((one) => one.minM)),
    maxM: Math.max(...files.map((one) => one.maxM)),
    verticalDatum: first.verticalDatum,
  });
}
