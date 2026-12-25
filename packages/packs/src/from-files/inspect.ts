/**
 * What one of a planner's files holds: heights, a picture of the ground, map features, or nothing that a
 * pack can use.
 *
 * @remarks
 * Owns: `inspectFile`, the box of a file on the earth, the vertical reference it states, and what is known
 * of published elevation models by the names of their files.
 * Does not own: which files are looked at (`planner-files.ts`), how a layer of features is recognised
 * (`feature-rules.ts`), or the pack that is made of them (`make-config.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, join, resolve } from 'node:path';
import * as z from 'zod/mini';
import { stemOf } from '../file-names.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { addedUp, countHeights, type BuildingCounts } from './building-heights.ts';
import { pictureBands } from './colours.ts';
import {
  answersFor,
  FEATURE_KINDS,
  selectionsOf,
  SHAPE_ANSWERS,
  type FeatureKind,
  type ShapeAnswer,
} from './feature-rules.ts';
import { osmArguments, OSM_LAYERS } from './osm-tags.ts';
import { framePacked, isPackedPicture } from './packed-pictures.ts';
import { filesOfSet, type FileAnswer, type PlannerFile } from './planner-files.ts';
import type { BuildContext } from '../pipeline.ts';
import type { HeightLayer } from '../from-shapes/vertices.ts';
import { heightLayerOf, inspectShapes, type HeightShapes } from './height-shapes.ts';
import { isLas, lookAtPoints, type PointFacts } from './point-files.ts';
import {
  isInDegrees,
  isPlaceIn,
  isSystem,
  placedRaster,
  placedShapes,
  prjBeside,
  tableArguments,
} from './position.ts';

/** West, south, east and north, in WGS 84 degrees. */
export type Box = readonly [number, number, number, number];

/** Why a file is left out. */
export type UnusableReason =
  /** GDAL does not know the format, or the file is damaged. */
  | 'unreadable'
  /** The file does not say where on the earth it lies. */
  | 'no-position'
  /** It has coordinates, and does not say in which system. */
  | 'no-system'
  /** Nothing says what its features are. */
  | 'unknown-features'
  /** It holds no feature and no cell. */
  | 'empty'
  /** It is a finished pack already. */
  | 'finished-pack'
  /** Its pixels come in one piece that is too large to unpack. */
  | 'one-piece';

/** What is known of a published elevation model. */
export interface KnownSource {
  readonly title: string;
  readonly licence: string;
  readonly attribution: string;
  /** Root-mean-square error of the heights, in millimetres; null when nothing is published. */
  readonly verticalErrorMm: number | null;
}

/** A raster of heights. */
export interface HeightsFile extends PlannerFile {
  readonly kind: 'heights';
  /** The name of its coordinate system. */
  readonly crs: string;
  readonly cellMm: number;
  readonly minM: number;
  readonly maxM: number;
  readonly box: Box;
  /** The vertical reference that the file states, such as `EPSG:3855`; null when it states none. */
  readonly verticalDatum: string | null;
  /** What a height is multiplied by to give metres; 1 for nearly every file. */
  readonly toMetres: number;
  /** Its numbers have a factor or an offset that has to be applied first. */
  readonly isScaled: boolean;
  readonly known: KnownSource | null;
  /** The lines or points that give the heights, when the file holds no raster. */
  readonly shapes?: HeightShapes;
  /** What is known of the laser points that give the heights, when the file holds no raster. */
  readonly points?: PointFacts;
  /** What else the lines or points may be, for the planner to say. */
  readonly mayBe?: readonly ShapeAnswer[];
  /** The corners in degrees, as those of a picture. */
  readonly corners?: PictureFile['corners'];
}

/**
 * A change to a picture: the colours of its table written out, its numbers brought to 8 bits, or the bands
 * picked that make its colours and its transparency (`bands`, counted from 1).
 */
export type PictureChange =
  | { readonly how: 'colour-table' }
  | { readonly how: 'eight-bits' }
  | { readonly how: 'pick-bands'; readonly bands: readonly number[] };

/** A picture of the ground. */
export interface PictureFile extends PlannerFile {
  readonly kind: 'picture';
  readonly crs: string;
  readonly cellMm: number;
  readonly box: Box;
  /** The corners in degrees: of the first pixel, and on from there against the clock. */
  readonly corners: readonly (readonly [number, number])[];
  /** Pixels across and down. */
  readonly size: readonly [number, number];
  /** Its rows and columns run along the axes of its own coordinate system. */
  readonly isStraight: boolean;
  /** What GDAL has to change, in this order, before tiles can be cut from it. */
  readonly changes: readonly PictureChange[];
}

/** Roads, water, buildings or names. */
export interface FeaturesFile extends PlannerFile {
  readonly kind: 'features';
  /** The format as GDAL names it. */
  readonly format: string;
  readonly isOpenStreetMap: boolean;
  readonly holds: readonly FeatureKind[];
  /** Its buildings by what it says of their height; null without buildings, or when they were not counted. */
  readonly buildings: BuildingCounts | null;
  /** The layers that nothing recognised. */
  readonly leftOut: readonly string[];
  readonly box: Box;
  /** The arguments that GDAL needs to read the file right. */
  readonly openWith: readonly string[];
  /** What the planner said that its shapes are. */
  readonly answer: ShapeAnswer | null;
  /** What else they may be, for the planner to say. */
  readonly mayBe: readonly ShapeAnswer[];
}

/** A file that a pack cannot use, and why. */
export interface UnusableFile extends PlannerFile {
  readonly kind: 'unusable';
  readonly reason: UnusableReason;
  /** What its shapes may be, for the planner to say; empty where that does not help. */
  readonly mayBe: readonly ShapeAnswer[];
}

/** What a file holds. */
export type InspectedFile = HeightsFile | PictureFile | FeaturesFile | UnusableFile;

const Point = z.tuple([z.number(), z.number()]);
const Crs = z.object({ wkt: z.string() });
const Raster = z.object({
  driverShortName: z.string(),
  files: z._default(z.array(z.string()), []),
  size: Point,
  coordinateSystem: z.optional(Crs),
  geoTransform: z.optional(
    z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
  ),
  wgs84Extent: z.optional(z.object({ coordinates: z.array(z.array(Point)) })),
  bands: z.array(
    z.object({
      type: z.string(),
      colorInterpretation: z.optional(z.string()),
      description: z.optional(z.string()),
      unit: z.optional(z.string()),
      scale: z.optional(z.number()),
      offset: z.optional(z.number()),
      min: z.optional(z.number()),
      max: z.optional(z.number()),
      minimum: z.optional(z.number()),
      maximum: z.optional(z.number()),
    }),
  ),
});
const Vector = z.object({
  driverShortName: z.string(),
  layers: z.array(
    z.object({
      name: z.string(),
      featureCount: z.optional(z.number()),
      fields: z._default(z.array(z.object({ name: z.string() })), []),
      geometryFields: z._default(
        z.array(
          z.object({
            name: z._default(z.string(), ''),
            type: z.string(),
            extent: z.optional(z.nullable(z.array(z.number()))),
            coordinateSystem: z.optional(z.nullable(Crs)),
          }),
        ),
        [],
      ),
    }),
  ),
});
type VectorLayer = z.infer<typeof Vector>['layers'][number];

const METRES_PER_DEGREE = 111_195;
const METRES_PER_FOOT = 0.3048;
/** The United States survey foot. */
const METRES_PER_SURVEY_FOOT = 1200 / 3937;

/** The name of a coordinate system: the first quoted text of its WKT. */
const crsName = (wkt: string): string =>
  // The register renamed the Greek Grid; people know it by its older name.
  (/\["([^"]*)"/.exec(wkt)?.[1] ?? '').replace('GGRS87 / TM87', 'GGRS87 / Greek Grid');

/** The part of a compound system that says from where heights are measured. */
const verticalPart = (wkt: string): string => /VERTCRS\[[^]*/.exec(wkt)?.[0] ?? '';

/** The vertical reference that the system `wkt` names, or null. */
function statedDatum(wkt: string): string | null {
  const vertical = verticalPart(wkt);
  // Three axes on the ellipsoid: heights as a satellite receiver gives them.
  if (wkt.includes('ellipsoidal,3]') || /ellipsoid/i.test(crsName(vertical))) return ELLIPSOID;
  const code = [...vertical.matchAll(/ID\["EPSG",(\d+)\]/g)].at(-1)?.[1];
  return code === undefined ? null : `EPSG:${code}`;
}

/** The JSON that GDAL says about a file, or null when it cannot read it. */
async function described<T extends z.ZodMiniType>(
  runner: GdalRunner,
  program: 'gdalinfo' | 'ogrinfo',
  args: readonly string[],
  schema: T,
): Promise<z.infer<T> | null> {
  const run = await runner.run(program, ['-json', ...args]);
  if (!run.ok) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(run.value.stdout));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function boxOf(points: readonly (readonly [number, number])[]): Box | null {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const box: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return box.every(Number.isFinite) ? box : null;
}

const joined = (boxes: readonly Box[]): Box | null =>
  boxOf(
    boxes.flatMap(([west, south, east, north]) => [[west, south] as const, [east, north] as const]),
  );

/** What the publisher says of an elevation model that is known by the name of its files. */
function knownSource(file: string, driver: string): (KnownSource & { datum: string }) | null {
  if (/^Copernicus_DSM/i.test(file)) {
    return {
      title: `Copernicus DEM, ${stemOf(file)}`,
      licence: 'Licence for Copernicus DEM (free and open, with notice)',
      attribution:
        'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
      // 4 m at 90 % (LE90) for the whole earth, over 1.6449.
      verticalErrorMm: 2432,
      datum: 'EPSG:3855',
    };
  }
  if (driver === 'SRTMHGT') {
    return {
      title: `SRTM, ${stemOf(file)}`,
      licence: 'Public domain (NASA)',
      attribution: 'NASA Shuttle Radar Topography Mission',
      // 16 m at 90 % (LE90), over 1.6449.
      verticalErrorMm: 9727,
      datum: 'EPSG:5773',
    };
  }
  return null;
}

/** The vertical reference of heights above the ellipsoid of WGS 84, tens of metres from sea level. */
export const ELLIPSOID = 'WGS84-ellipsoid';

/** The drivers whose format fixes from where heights are measured. */
const DATUM_OF_FORMAT: Readonly<Record<string, string>> = {
  DTED: 'EPSG:5773',
  SRTMHGT: 'EPSG:5773',
};

const NO_ANSWER: FileAnswer = { crs: null, shapes: null };

/** The formats of files that hold nothing themselves and name others. */
const LISTS = new Set(['VRT', 'GTI', 'GDALG', 'OGR_VRT']);

/** What belongs to `file`, for which GDAL read `files` with the driver `driver`. */
function setOf(
  file: PlannerFile,
  driver: string,
  files: readonly string[],
): Pick<PlannerFile, 'parts' | 'isList'> {
  // Of the copy that says where a file lies GDAL names the copy; the file itself was read before.
  if (file.ownPath !== undefined) return {};
  if (LISTS.has(driver)) return { isList: true };
  const known = new Set(filesOfSet(file));
  const parts = files.map((path) => resolve(path)).filter((path) => !known.has(path));
  if (parts.length === 0) return {};
  // Files that lie somewhere else would not be found again beside a copy.
  const isBeside = parts.every((path) => dirname(path) === dirname(resolve(file.path)));
  return isBeside ? { parts } : { isList: true };
}

const unusableFor = (
  { path, shownName, ownPath }: PlannerFile,
  reason: UnusableReason,
  mayBe: readonly ShapeAnswer[] = [],
): UnusableFile => ({
  kind: 'unusable',
  path: ownPath ?? path,
  shownName,
  reason,
  mayBe,
});

async function inspectRaster(
  file: PlannerFile,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<HeightsFile | PictureFile | UnusableFile | null> {
  // The range of the values is for heights; values that are still packed have none.
  const wanted = file.packed !== undefined ? [file.path] : ['-approx_stats', file.path];
  const raster = await described(runner, 'gdalinfo', wanted, Raster);
  const [band] = raster?.bands ?? [];
  if (raster === null || band === undefined) return null;
  const wkt = raster.coordinateSystem?.wkt ?? '';
  const ring = raster.wgs84Extent?.coordinates[0];
  const box = ring === undefined ? null : boxOf(ring);
  if (raster.geoTransform === undefined) return unusableFor(file, 'no-position');
  const set = setOf(file, raster.driverShortName, raster.files);
  const [x0, xc, xr, y0, yc, yr] = raster.geoTransform;
  if (wkt === '') {
    const system = answer.crs ?? prjBeside(file.path);
    if (system === null || file.ownPath !== undefined) return unusableFor(file, 'no-system');
    const placed = await placedRaster(file.path, system, runner, workDir);
    if (!placed.ok) return unusableFor(file, 'no-system');
    return inspectRaster(
      { ...file, ...set, path: placed.value, ownPath: file.path },
      answer,
      runner,
      workDir,
    );
  }
  // A system that was only said may be the wrong one: then the question stays open.
  if (file.ownPath !== undefined) {
    const [across, down] = raster.size;
    const xs = [0, xc * across, xr * down, xc * across + xr * down].map((x) => x0 + x);
    const ys = [0, yc * across, yr * down, yc * across + yr * down].map((y) => y0 + y);
    const extent = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (box === null || !isPlaceIn(wkt, extent)) return unusableFor(file, 'no-system');
  }
  if (box === null) return unusableFor(file, 'no-position');
  const middle = (((box[1] + box[3]) / 2) * Math.PI) / 180;
  const across = ((box[2] - box[0]) * METRES_PER_DEGREE * Math.cos(middle)) / raster.size[0];
  const up = ((box[3] - box[1]) * METRES_PER_DEGREE) / raster.size[1];
  const isInMetres =
    /^(?:COMPOUNDCRS\["[^"]*",\s*)?PROJCRS\[[^]*?\bCS\[Cartesian[^]*?LENGTHUNIT\["metre",1\b/.test(
      wkt,
    );
  const cellM = isInMetres
    ? Math.min(Math.hypot(xc, yc), Math.hypot(xr, yr))
    : Math.min(across, up);
  const cellMm = Math.max(1, Math.round(cellM * 1000));
  const common = { ...file, ...set, crs: crsName(wkt), cellMm, box };
  const corners = ring?.slice(0, 4) ?? [];
  const picture = { ...common, corners, size: raster.size, isStraight: xr === 0 && yc === 0 };

  const isEightBits = band.type === 'Byte' || band.type === 'UInt8';
  const count = raster.bands.length;
  if (band.colorInterpretation === 'Palette') {
    return { ...picture, kind: 'picture', changes: [{ how: 'colour-table' }] };
  }
  if (count > 1 || isEightBits || file.packed === 'pixels') {
    const changes: PictureChange[] = [];
    const { colours, transparency } = pictureBands(raster.bands);
    const wanted = [...colours, ...(transparency === null ? [] : [transparency])];
    if (wanted.length !== count || wanted.some((number, i) => number !== i + 1)) {
      changes.push({ how: 'pick-bands', bands: wanted });
    }
    if (!isEightBits) changes.push({ how: 'eight-bits' });
    return { ...picture, kind: 'picture', changes };
  }

  const vertical = verticalPart(wkt);
  const unit =
    `${band.unit ?? ''} ${/LENGTHUNIT\["([^"]*)"/.exec(vertical)?.[1] ?? ''}`.toLowerCase();
  const perUnit = /survey|us-ft|ftus/.test(unit)
    ? METRES_PER_SURVEY_FOOT
    : /\b(?:ft|foot|feet)\b/.test(unit)
      ? METRES_PER_FOOT
      : 1;
  const scale = band.scale ?? 1;
  const shown = (value: number | undefined): number =>
    Math.round(((value ?? 0) * scale + (band.offset ?? 0)) * perUnit);
  const known = knownSource(basename(file.path), raster.driverShortName);
  return {
    ...common,
    corners,
    kind: 'heights',
    minM: shown(band.minimum ?? band.min),
    maxM: shown(band.maximum ?? band.max),
    verticalDatum:
      statedDatum(wkt) ?? known?.datum ?? DATUM_OF_FORMAT[raster.driverShortName] ?? null,
    toMetres: perUnit,
    isScaled: scale !== 1 || (band.offset ?? 0) !== 0,
    known:
      known === null
        ? null
        : {
            title: known.title,
            licence: known.licence,
            attribution: known.attribution,
            verticalErrorMm: known.verticalErrorMm,
          },
  };
}

/** The bytes at the start of a table of a shapefile that hold its records. */
const TABLE_SAMPLE_BYTES = 256 * 1024;

/**
 * The encoding argument for a shapefile that names none: GDAL then takes Latin 1, which turns Greek names
 * into other letters. Text that is no UTF-8 is read as Windows Greek, the encoding of the Greek agencies.
 */
function encodingArguments(path: string): string[] {
  if (extname(path).toLowerCase() !== '.shp') return [];
  const table = join(dirname(path), `${basename(path, extname(path))}.dbf`);
  const bytes = Buffer.alloc(TABLE_SAMPLE_BYTES);
  let count: number;
  try {
    const file = openSync(table, 'r');
    try {
      count = readSync(file, bytes, 0, bytes.length, 0);
    } finally {
      closeSync(file);
    }
  } catch {
    return [];
  }
  try {
    readFileSync(table.replace(/\.dbf$/, '.cpg'));
    return [];
  } catch {
    // No `.cpg`: the table may still name its encoding, in byte 29.
  }
  if (bytes[29] !== 0) return [];
  // The end of the sample may cut a character in two.
  const records = bytes.subarray(bytes.readUInt16LE(8), count);
  if (records.every((byte) => byte < 0x80)) return [];
  const isUtf8 = !new TextDecoder().decode(records.subarray(0, -4)).includes('�');
  return ['-oo', `ENCODING=${isUtf8 ? 'UTF-8' : 'CP1253'}`];
}

/** The box of a layer in degrees, by GDAL when its system is another one. */
async function boxOfLayer(
  layer: VectorLayer,
  runner: GdalRunner,
  workDir: string,
): Promise<Box | null> {
  const [geometry] = layer.geometryFields;
  const [west, south, east, north] = geometry?.extent ?? [];
  const wkt = geometry?.coordinateSystem?.wkt;
  if (wkt === undefined || north === undefined) return null;
  const box: Box = [west ?? 0, south ?? 0, east ?? 0, north];
  if (wkt.startsWith('GEOGCRS["WGS 84"')) return box;
  // GDAL does not write over a GeoJSON file, so every layer has files of its own.
  const own = join(workDir, `outline-${randomUUID().slice(0, 8)}`);
  const [outline, system, turned] = [`${own}.geojson`, `${own}.wkt`, `${own}-wgs84.geojson`];
  // Points along the edges: an edge is a curve in the other system.
  const steps = Array.from({ length: 9 }, (_, i) => i / 8);
  const points = steps.flatMap((t) => {
    const x = box[0] + (box[2] - box[0]) * t;
    const y = box[1] + (box[3] - box[1]) * t;
    return [
      [x, box[1]],
      [x, box[3]],
      [box[0], y],
      [box[2], y],
    ];
  });
  const shape = { type: 'MultiPoint', coordinates: points };
  writeFileSync(outline, JSON.stringify({ type: 'Feature', properties: {}, geometry: shape }));
  writeFileSync(system, wkt);
  const run = await runner.run('ogr2ogr', [
    ...['-f', 'GeoJSON', '-s_srs', system, '-t_srs', 'EPSG:4326'],
    turned,
    outline,
  ]);
  if (!run.ok) return null;
  const Turned = z.object({
    features: z.array(z.object({ geometry: z.object({ coordinates: z.array(Point) }) })),
  });
  const read = Turned.safeParse(JSON.parse(readFileSync(turned, 'utf8')));
  return read.success ? boxOf(read.data.features[0]?.geometry.coordinates ?? []) : null;
}

async function inspectFeatures(
  file: PlannerFile,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<FeaturesFile | HeightsFile | UnusableFile> {
  const unusable = (reason: UnusableReason, mayBe?: readonly ShapeAnswer[]): UnusableFile =>
    unusableFor(file, reason, mayBe);
  const isOsm = /\.(?:osm|pbf|osm\.bz2)$/i.test(file.path);
  const openWith = isOsm
    ? osmArguments(workDir)
    : [...encodingArguments(file.path), ...tableArguments(file.path)];
  const vector = await described(runner, 'ogrinfo', [...openWith, file.path], Vector);
  if (vector === null) return unusable('unreadable');
  const isOpenStreetMap = vector.driverShortName === 'OSM';
  const layers = vector.layers.filter(
    ({ name, featureCount, geometryFields }) =>
      geometryFields.length > 0 &&
      featureCount !== 0 &&
      (!isOpenStreetMap || OSM_LAYERS.some((own) => own === name)),
  );
  if (layers.length === 0) return unusable('empty');
  const set = setOf(file, vector.driverShortName, []);
  if (layers.every((layer) => !layer.geometryFields[0]?.coordinateSystem?.wkt)) {
    const [{ fields, geometryFields } = { fields: [], geometryFields: [] }] = layers;
    const columns = fields.map(({ name }) => name);
    const isTable = isInDegrees(columns, geometryFields[0]?.extent ?? []);
    const system = answer.crs ?? prjBeside(file.path) ?? (isTable ? 'EPSG:4326' : null);
    if (system === null || file.ownPath !== undefined) return unusable('no-system');
    const placed = await placedShapes(file.path, system, openWith, runner, workDir);
    if (!placed.ok) return unusable('no-system');
    const copy = { ...file, ...set, path: placed.value, ownPath: file.path };
    return inspectFeatures(copy, answer, runner, workDir);
  }
  if (file.ownPath !== undefined) {
    const places = layers.flatMap(({ geometryFields: [field] }) => {
      const wkt = field?.coordinateSystem?.wkt;
      return wkt === undefined ? [] : [{ wkt, extent: field?.extent ?? [] }];
    });
    if (!places.every(({ wkt, extent }) => isPlaceIn(wkt, extent))) return unusable('no-system');
  }
  const holds = new Set<FeatureKind>();
  const leftOut: string[] = [];
  const boxes: Box[] = [];
  const heights: { readonly layer: HeightLayer; readonly box: Box }[] = [];
  const counts: (BuildingCounts | null)[] = [];
  // A table of points is a list of places unless something says otherwise.
  const isTable = /\.csv$/i.test(file.ownPath ?? '');
  const stem = stemOf(file.ownPath ?? file.path);
  let shapes = answer.shapes;
  for (const layer of layers) {
    const box = await boxOfLayer(layer, runner, workDir);
    const facts = {
      name: layer.name,
      file: stem,
      geometry: layer.geometryFields[0]?.type ?? '',
      fields: layer.fields.map(({ name }) => name),
    };
    const isKnown = shapes !== null || selectionsOf(facts).length > 0;
    const isHeights = shapes === 'height';
    const height = isKnown && !isHeights ? null : heightLayerOf(facts, isHeights);
    if (height !== null && box !== null) heights.push({ layer: height, box });
    if (isTable && !isKnown && height === null) shapes = 'place';
    const selections = selectionsOf(facts, shapes);
    const kinds = selections.map(({ kind }) => kind);
    if (kinds.length === 0 || box === null) {
      leftOut.push(layer.name);
      continue;
    }
    boxes.push(box);
    for (const kind of kinds) holds.add(kind);
    const outlines = selections.find(({ kind }) => kind === 'building');
    if (outlines !== undefined) {
      const geometry = layer.geometryFields[0]?.name ?? '';
      const from = { name: layer.name, geometry: geometry === '' ? 'GEOMETRY' : geometry };
      counts.push(await countHeights({ path: file.path, openWith }, from, outlines, runner));
    }
  }
  const heightBox = joined(heights.map((one) => one.box));
  const may = new Set(layers.flatMap((layer) => answersFor(layer.geometryFields[0]?.type ?? '')));
  const mayBe = SHAPE_ANSWERS.filter((one) => may.has(one));
  // Beside roads or water the heights are left out: a file is one thing in the window.
  if (holds.size === 0 && heightBox !== null) {
    const wkt = layers[0]?.geometryFields[0]?.coordinateSystem?.wkt ?? '';
    const own = heights.map((one) => one.layer);
    const source = { path: file.path, openWith };
    const found = await inspectShapes(source, own, heightBox, runner, workDir);
    if (!found.ok) return unusable('unreadable');
    if (found.value === null) return unusable('empty');
    return {
      ...{ ...file, ...set, ...found.value, kind: 'heights', crs: crsName(wkt), box: heightBox },
      ...{ verticalDatum: statedDatum(wkt), toMetres: 1, isScaled: false, known: null, mayBe },
    };
  }
  const box = joined(boxes);
  if (box === null) return unusable('unknown-features', mayBe);
  return {
    ...file,
    ...set,
    kind: 'features',
    format: vector.driverShortName,
    isOpenStreetMap,
    holds: FEATURE_KINDS.filter((kind) => holds.has(kind)),
    buildings: addedUp(counts),
    leftOut,
    box,
    openWith,
    answer: shapes,
    mayBe,
  };
}

/** A file with laser points: heights of the ground, and of what stands on it. */
async function inspectPoints(
  file: PlannerFile,
  answer: FileAnswer,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile'>,
): Promise<HeightsFile | UnusableFile> {
  const found = await lookAtPoints(file, answer, context);
  if (typeof found === 'string') return unusableFor(file, found);
  const { points, minZ, maxZ } = found;
  const frame = await inspectRaster(found.file, answer, context.runner, context.workDir);
  if (frame?.kind !== 'heights') {
    return frame?.kind === 'unusable' ? frame : unusableFor(file, 'unreadable');
  }
  // Heights have the unit of the coordinates unless the file says otherwise.
  const isSilent = frame.toMetres === 1 && frame.verticalDatum === null;
  const toMetres = isSilent ? points.units.up : frame.toMetres;
  const [minM, maxM] = [Math.round(minZ * toMetres), Math.round(maxZ * toMetres)];
  return { ...frame, points, toMetres, minM, maxM };
}

/**
 * Says what `file` holds. Nothing beside it is written; `workDir` takes temporary files, and copies that say
 * where a file lies, which a build reads later.
 *
 * @param file - The file, with the name that is shown for it.
 * @param context - What a build has too; its `workDir` lasts until the pack is built.
 * @param answer - What the planner said of the file, which counts only where the file is silent about its
 *   system, and always for its shapes.
 */
export async function inspectFile(
  file: PlannerFile,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile'>,
  answer: FileAnswer = NO_ANSWER,
): Promise<InspectedFile> {
  const { runner, workDir } = context;
  if (file.isPack === true) return unusableFor(file, 'finished-pack');
  const asked = answer.crs !== null && !isSystem(answer.crs) ? { ...answer, crs: null } : answer;
  const isSaid = asked.crs !== null || asked.shapes !== null;
  const own = isSaid ? { ...file, said: asked } : file;
  if (isLas(file.path)) return inspectPoints(own, asked, context);
  if (isPackedPicture(file.path)) {
    const framed = await framePacked(own, asked, runner, workDir);
    if (typeof framed === 'string') return unusableFor(own, framed);
    return (await inspectRaster(framed, asked, runner, workDir)) ?? unusableFor(own, 'unreadable');
  }
  return (
    (await inspectRaster(own, asked, runner, workDir)) ??
    inspectFeatures(own, asked, runner, workDir)
  );
}
