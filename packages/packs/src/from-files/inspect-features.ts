/**
 * What a file with points, lines and areas holds: roads, water, buildings and names, or heights.
 *
 * @remarks
 * Owns: `inspectFeatures`, the encoding of a shapefile that names none, and the box of a layer.
 * Does not own: how a layer is recognised (`feature-rules.ts`, `height-shapes.ts`) or a drawing, whose
 * layers the planner goes through one by one (`drawing.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, join } from 'node:path';
import * as z from 'zod/mini';
import { stemOf } from '../file-names.ts';
import type { HeightLayer } from '../from-shapes/vertices.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { addedUp, countHeights, type BuildingCounts } from './building-heights.ts';
import {
  answersFor,
  FEATURE_KINDS,
  selectionsOf,
  SHAPE_ANSWERS,
  type FeatureKind,
  type ShapeAnswer,
} from './feature-rules.ts';
import {
  boxOf,
  Crs,
  crsName,
  described,
  joined,
  Point,
  setOf,
  statedDatum,
  unusableFor,
} from './file-facts.ts';
import { heightLayerOf, inspectShapes } from './height-shapes.ts';
import type { Box, FeaturesFile, HeightsFile, UnusableFile, UnusableReason } from './inspect.ts';
import { osmArguments, OSM_LAYERS } from './osm-tags.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { isInDegrees, isPlaceIn, placedShapes, prjBeside, tableArguments } from './position.ts';

/** What GDAL says of a file with shapes. */
export const Vector = z.object({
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

/** A layer of it. */
export type VectorLayer = z.infer<typeof Vector>['layers'][number];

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
export async function boxOfLayer(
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

/** What the shapes of `file` are; `answer` counts before what the file says. */
export async function inspectFeatures(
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
  const heights: (Pick<HeightLayer, 'name' | 'field'> & {
    readonly wkt: string;
    readonly box: Box;
  })[] = [];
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
    const wkt = layer.geometryFields[0]?.coordinateSystem?.wkt ?? '';
    if (height !== null && box !== null) heights.push({ ...height, wkt, box });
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
    const source = { path: file.path, openWith };
    const found = await inspectShapes(source, heights, heightBox, runner, workDir);
    if (!found.ok) return unusable('unreadable');
    if (found.value === null) return unusable('empty');
    const names = [...new Set(heights.map(({ wkt }) => crsName(wkt)))].join(', ');
    // Layers that count from different places leave the question to the planner.
    const [datum = null, ...others] = new Set(heights.map(({ wkt }) => statedDatum(wkt)));
    return {
      ...{ ...file, ...set, ...found.value, kind: 'heights', crs: names, box: heightBox },
      ...{
        verticalDatum: others.length === 0 ? datum : null,
        toMetres: 1,
        isScaled: false,
        known: null,
        mayBe,
      },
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
