/**
 * Drawings of CAD programs (DXF): what each of their layers shows, and the parts that a pack takes from them
 * (M18 plan, T08).
 *
 * @remarks
 * Owns: the layers of a drawing with a first guess by their names, and a copy of each sort of thing in the
 * coordinate system that the planner names, which the rest of a build reads like any other file.
 * Does not own: the words in names (`feature-rules.ts`), or how lines and points become heights
 * (`height-shapes.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * A drawing never says in which system it was drawn, so without a `.prj` beside it the planner is asked. Only
 * its model space counts: a printed sheet has coordinates of its own. An entity that GDAL cannot read is left
 * out and the rest is read.
 */
import {
  closeSync,
  createReadStream,
  fstatSync,
  openSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { DRAWING_LAYERS_MAX, ok, type Result, type UserError } from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { HeightLayer } from '../from-shapes/vertices.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import {
  answersFor,
  guessOf,
  isOfAreas,
  SHAPE_ANSWERS,
  type ShapeAnswer,
} from './feature-rules.ts';
import { crsName, described, joined, statedDatum, unusableFor } from './file-facts.ts';
import { inspectShapes, isNamedHeights } from './height-shapes.ts';
import { boxOfLayer, inspectFeatures, Vector } from './inspect-features.ts';
import type { Box, FeaturesFile, HeightsFile, UnusableFile } from './inspect.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { isPlaceIn, prjBeside } from './position.ts';

/** A layer of a drawing. */
export interface DrawingLayer {
  readonly name: string;
  /** How many of each it holds; a closed line counts as an area. */
  readonly points: number;
  readonly lines: number;
  readonly areas: number;
  readonly hasHeights: boolean;
  /** What it shows, as the planner said or as its name says; null when it is not used. */
  readonly shapes: ShapeAnswer | null;
  /** What it may show, for the planner to say. */
  readonly mayBe: readonly ShapeAnswer[];
}

/** A drawing, of whose layers a pack takes those that show something. */
export interface DrawingFile extends PlannerFile {
  readonly kind: 'drawing';
  /** The name of the system that it was drawn in. */
  readonly crs: string;
  readonly box: Box;
  readonly layers: readonly DrawingLayer[];
  /** What the pack takes from it. */
  readonly gives: readonly (FeaturesFile | HeightsFile)[];
}

/** Whether the file at `path` is a drawing. */
export const isDrawing = (path: string): boolean => /\.dxf$/i.test(path);

/** From this version of the format on all text is UTF-8, whatever code page the drawing names. */
const FIRST_UTF8_VERSION = 1021;
/** The version stands in the first lines. */
const HEADER_BYTES = 4096;

/** The arguments with which GDAL reads the letters of the drawing at `path` right. */
function lettersOf(path: string): string[] {
  const bytes = Buffer.alloc(HEADER_BYTES);
  const file = openSync(path, 'r');
  try {
    const head = bytes.toString('latin1', 0, readSync(file, bytes, 0, bytes.length, 0));
    const version = /\$ACADVER\s+1\s+AC(\d{4})/.exec(head)?.[1];
    return Number(version ?? 0) >= FIRST_UTF8_VERSION ? ['-oo', 'ENCODING=UTF-8'] : [];
  } finally {
    closeSync(file);
  }
}

/** The last lines of a drawing lie in so many bytes of its end. */
const TAIL_BYTES = 64 * 1024;

/** Whether the drawing at `path` has its last line. One that was cut off would only lack some of its shapes. */
function isWhole(path: string): boolean {
  const file = openSync(path, 'r');
  try {
    const { size } = fstatSync(file);
    const tail = Buffer.alloc(Math.min(TAIL_BYTES, size));
    readSync(file, tail, 0, tail.length, size - tail.length);
    // Some programs fill the end with blanks, zeros or the end mark of DOS.
    return /^[ \t]*EOF[\s\0\x1a]*$/im.test(tail.toString('latin1'));
  } finally {
    closeSync(file);
  }
}

/** The longest name of a layer that a manifest takes; programs allow no longer ones. */
const NAME_MAX = 255;

const Entity = z.object({
  properties: z.object({
    Layer: z.optional(z.nullable(z.string())),
    PaperSpace: z.optional(z.nullable(z.union([z.boolean(), z.number()]))),
    Text: z.optional(z.nullable(z.string())),
  }),
  geometry: z.nullable(z.object({ type: z.string(), coordinates: z._default(z.unknown(), null) })),
});

/** What is counted of a layer. */
interface Counted {
  points: number;
  lines: number;
  areas: number;
  /** Texts that are a number, such as the label of a spot height. */
  numbers: number;
  hasLineHeights: boolean;
  hasPointHeights: boolean;
  /** The height nearest to 0 that is not 0. */
  leastHeight: number;
}

/** Calls `each` with the third coordinate of every vertex in `coordinates`, however deep they are nested. */
function heightsIn(coordinates: unknown, each: (height: number) => void): void {
  if (!Array.isArray(coordinates)) return;
  if (typeof coordinates[0] === 'number') {
    if (typeof coordinates[2] === 'number') each(coordinates[2]);
    return;
  }
  for (const part of coordinates) heightsIn(part, each);
}

const isNumber = (text: string): boolean => /^\s*[+-]?\d+(?:[.,]\d+)?\s*$/.test(text);

/** Every closed line is an area. */
const CLOSED_AS_AREAS = ['-oo', 'CLOSED_LINE_AS_POLYGON=YES'];
/** An entity that cannot be read is left out; what a block draws together is taken apart. */
const TOLERANT = ['-skipfailures', '-explodecollections', '-unsetFid'];

/** Features of the map have no heights. */
const FLAT = ['-nlt', 'GEOMETRY', '-dim', 'XY'];

/** The layers in the model space of the drawing at `path`, in the order in which they come. */
async function countLayers(
  path: string,
  openWith: readonly string[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<ReadonlyMap<string, Counted>, UserError>> {
  const list = join(workDir, `entities-${randomUUID().slice(0, 8)}.geojsonl`);
  try {
    const run = await runner.run('ogr2ogr', [
      ...['-q', '-f', 'GeoJSONSeq', '-lco', 'RS=NO', ...TOLERANT],
      ...[...openWith, ...CLOSED_AS_AREAS, list, path],
    ]);
    if (!run.ok) return run;
    const layers = new Map<string, Counted>();
    for await (const row of createInterface({ input: createReadStream(list) })) {
      if (row === '') continue;
      const { properties, geometry } = Entity.parse(JSON.parse(row));
      const { Layer: name, PaperSpace: isOnSheet, Text: text } = properties;
      if (geometry === null || !name || isOnSheet) continue;
      const counted = layers.get(name) ?? {
        ...{ points: 0, lines: 0, areas: 0, numbers: 0, leastHeight: Infinity },
        ...{ hasLineHeights: false, hasPointHeights: false },
      };
      layers.set(name, counted);
      const isPoint = geometry.type.includes('Point');
      if (isPoint) counted.points += 1;
      else if (geometry.type.includes('Line')) counted.lines += 1;
      else counted.areas += 1;
      if (isPoint && text && isNumber(text)) counted.numbers += 1;
      heightsIn(geometry.coordinates, (height) => {
        if (height === 0) return;
        counted[isPoint ? 'hasPointHeights' : 'hasLineHeights'] = true;
        counted.leastHeight = Math.min(counted.leastHeight, Math.abs(height));
      });
    }
    return ok(layers);
  } finally {
    rmSync(list, { force: true });
  }
}

/** So many of 10 texts of a layer have to be numbers for them to count as heights. */
const MOST_ARE_NUMBERS = 8;
/** Beside heights that all lie above this, in metres, a height of 0 was never entered. */
const NEAR_THE_SEA_M = 20;

type DrawnHeights = Omit<HeightLayer, 'toMetres'>;

/** Where the heights of a layer are; null when it has none. */
function heightsOf(name: string, counted: Counted): DrawnHeights | null {
  const { hasLineHeights, hasPointHeights, leastHeight, numbers, points } = counted;
  if (hasLineHeights || hasPointHeights) {
    const isZeroUnset = leastHeight > NEAR_THE_SEA_M;
    return { name, field: null, isLinesOnly: hasLineHeights, isZeroUnset };
  }
  const isNumbered = numbers >= 3 && numbers * 10 >= points * MOST_ARE_NUMBERS;
  return isNumbered ? { name, field: 'height' } : null;
}

/** The geometry types that a layer holds, as GDAL names them. */
const typesOf = ({ points, lines, areas }: Counted): string[] => [
  ...(points > 0 ? ['Point'] : []),
  // A closed line is a line too.
  ...(lines + areas > 0 ? ['LineString'] : []),
  ...(areas > 0 ? ['Polygon'] : []),
];

/** What the layer `name` shows: what the planner said of it, or what its name says. */
function describeLayer(
  name: string,
  counted: Counted,
  said: Readonly<Record<string, ShapeAnswer | null>>,
): DrawingLayer {
  const { points, lines, areas } = counted;
  const hasHeights = heightsOf(name, counted) !== null;
  const types = typesOf(counted);
  const may = new Set(types.flatMap(answersFor));
  const mayBe = SHAPE_ANSWERS.filter((one) => may.has(one) && (one !== 'height' || hasHeights));
  const isHeights = hasHeights && isNamedHeights(name, counted.hasLineHeights);
  const guess = isHeights ? 'height' : guessOf(name, lines >= areas ? types : types.reverse());
  const own = Object.hasOwn(said, name) ? (said[name] ?? null) : guess;
  const shapes = own !== null && mayBe.includes(own) ? own : null;
  return { name, points, lines, areas, hasHeights, shapes, mayBe };
}

const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/** The model of a drawing in the system `crs`, read once: GDAL stops a selection at an entity it cannot read. */
interface Extraction {
  readonly path: string;
  readonly crs: string;
  readonly openWith: readonly string[];
  readonly runner: GdalRunner;
  readonly workDir: string;
  /** The copies with closed lines as lines, and as areas. */
  readonly copies: { lines?: string; areas?: string };
}

/** The copy of the whole drawing that `as` names, made when it is first asked for. */
async function wholeCopy(
  from: Extraction,
  as: 'lines' | 'areas',
): Promise<Result<string, UserError>> {
  const { path, crs, openWith, runner, copies } = from;
  const known = copies[as];
  if (known !== undefined) return ok(known);
  const to = newCopy(from);
  const run = await runner.run('ogr2ogr', [
    ...['-q', '-f', 'GPKG', '-a_srs', crs, ...TOLERANT, '-nlt', 'GEOMETRYZ'],
    ...['-lco', 'FID=gpkg_fid', '-lco', 'GEOMETRY_NAME=geom', '-nln', 'entities'],
    ...[...openWith, ...(as === 'areas' ? CLOSED_AS_AREAS : []), to, path],
  ]);
  if (!run.ok) return run;
  copies[as] = to;
  return ok(to);
}

/** Writes the entities of the layers `names` into the layer `as` of `to`; their text goes into `field`. */
async function extract(
  from: Extraction,
  names: readonly string[],
  target: { to: string; as: string; field: string; more: readonly string[]; hasAreas?: boolean },
): Promise<Result<unknown, UserError>> {
  const { to, as, field, more, hasAreas = false } = target;
  const whole = await wholeCopy(from, hasAreas ? 'areas' : 'lines');
  if (!whole.ok) return whole;
  const where = `Layer IN (${names.map(quoted).join(', ')}) AND coalesce(PaperSpace, 0) = 0`;
  // In a file: the names of all layers are longer than a command may be.
  const selection = `${to}-${as}.sql`;
  writeFileSync(selection, `SELECT geom, Text AS ${field} FROM entities WHERE ${where}`);
  return from.runner.run('ogr2ogr', [
    ...['-q', '-f', 'GPKG', '-lco', 'FID=gpkg_fid', '-nln', as, ...more],
    ...['-sql', `@${selection}`, to, whole.value],
  ]);
}

const newCopy = ({ workDir }: Extraction): string =>
  join(workDir, `drawing-${randomUUID().slice(0, 8)}.gpkg`);

/** The layers of the copy at `path` and their boxes; null when they cannot lie in their system. */
async function placedIn(
  path: string,
  { runner, workDir }: Extraction,
): Promise<{ readonly wkt: string; readonly box: Box } | null> {
  const copy = await described(runner, 'ogrinfo', [path], Vector);
  const boxes: Box[] = [];
  let wkt = '';
  for (const layer of copy?.layers ?? []) {
    const [geometry] = layer.geometryFields;
    if (layer.featureCount === 0) continue;
    wkt = geometry?.coordinateSystem?.wkt ?? '';
    if (!isPlaceIn(wkt, geometry?.extent ?? [])) return null;
    const box = await boxOfLayer(layer, runner, workDir);
    if (box === null) return null;
    boxes.push(box);
  }
  const box = joined(boxes);
  return box === null ? null : { wkt, box };
}

/** The heights that `layers` of the drawing `file` give, or why there are none. */
async function heightsPart(
  file: PlannerFile,
  layers: readonly DrawnHeights[],
  from: Extraction,
): Promise<HeightsFile | UnusableFile> {
  const to = newCopy(from);
  const own: DrawnHeights[] = [];
  for (const [i, layer] of layers.entries()) {
    const as = `heights_${String(i)}`;
    const more = ['-nlt', 'GEOMETRYZ', ...(i === 0 ? [] : ['-update'])];
    const made = await extract(from, [layer.name], { to, as, field: 'height', more });
    if (!made.ok) return unusableFor(file, 'no-system');
    own.push({ ...layer, name: as });
  }
  const placed = await placedIn(to, from);
  if (placed === null) return unusableFor(file, 'no-system');
  // As every value of a drawing, a height has the unit of the system, also where it is a text.
  const { wkt, box } = placed;
  const source = { path: to, openWith: [] };
  const found = await inspectShapes(
    source,
    own.map((layer) => ({ ...layer, wkt })),
    box,
    from.runner,
    from.workDir,
  );
  if (!found.ok) return unusableFor(file, 'unreadable');
  if (found.value === null) return unusableFor(file, 'empty');
  return {
    ...{ ...file, ...found.value, path: to, ownPath: file.path },
    ...{ kind: 'heights', crs: crsName(wkt), box, verticalDatum: statedDatum(wkt) },
    ...{ toMetres: 1, isScaled: false, known: null },
  };
}

/**
 * Says what the layers of the drawing `file` show.
 *
 * @param file - It, as the planner chose it.
 * @param answer - Its coordinate system, and what the planner said of single layers.
 * @param runner - Starts the GDAL programs.
 * @param workDir - Takes the copies, which a build reads later.
 */
export async function inspectDrawing(
  file: PlannerFile,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<DrawingFile | UnusableFile> {
  const { path } = file;
  if (!isWhole(path)) return unusableFor(file, 'unreadable');
  const openWith = lettersOf(path);
  const counted = await countLayers(path, openWith, runner, workDir);
  if (!counted.ok) return unusableFor(file, 'unreadable');
  if (counted.value.size === 0) return unusableFor(file, 'empty');
  const crs = answer.crs ?? prjBeside(path);
  if (crs === null) return unusableFor(file, 'no-system');
  const named = [...counted.value].filter(([name]) => name.length <= NAME_MAX);
  const all = named.map(([name, one]) => describeLayer(name, one, answer.layers ?? {}));
  // Of more layers than a manifest takes, those that show something stay.
  const isOver = all.length > DRAWING_LAYERS_MAX;
  const layers = (
    isOver ? all.toSorted((a, b) => Number(b.shapes !== null) - Number(a.shapes !== null)) : all
  ).slice(0, DRAWING_LAYERS_MAX);
  const from: Extraction = { path, crs, openWith, runner, workDir, copies: {} };
  const parts: (FeaturesFile | HeightsFile)[] = [];
  for (const shapes of SHAPE_ANSWERS) {
    const names = layers.filter((layer) => layer.shapes === shapes).map(({ name }) => name);
    if (names.length === 0) continue;
    let part;
    if (shapes === 'height') {
      const heights = names.flatMap((name) => {
        const one = counted.value.get(name);
        return (one === undefined ? null : heightsOf(name, one)) ?? [];
      });
      part = await heightsPart(file, heights, from);
    } else {
      const to = newCopy(from);
      const hasAreas = isOfAreas(shapes);
      const target = { to, as: 'drawing', field: 'name', more: FLAT, hasAreas };
      const made = await extract(from, names, target);
      if (!made.ok) return unusableFor(file, 'no-system');
      const copy = { ...file, path: to, ownPath: path };
      part = await inspectFeatures(copy, { crs: null, shapes }, runner, workDir);
    }
    if (part.kind === 'unusable') {
      // The system is asked for again; a layer that turns out to hold nothing leaves the others alone.
      if (part.reason === 'no-system') return part;
    } else parts.push(part);
  }
  const box = joined(parts.map((part) => part.box));
  const [first] = parts;
  if (box !== null && first !== undefined) {
    const name = first.kind === 'heights' ? first.crs : await systemOf(first.path, from);
    return { ...file, kind: 'drawing', crs: name, box, layers, gives: parts };
  }
  // No layer is used yet; where the drawing lies is still checked.
  const to = newCopy(from);
  const names = layers.map(({ name }) => name);
  const made = await extract(from, names, { to, as: 'drawing', field: 'name', more: FLAT });
  const placed = made.ok ? await placedIn(to, from) : null;
  if (placed === null) return unusableFor(file, 'no-system');
  return {
    ...file,
    kind: 'drawing',
    crs: crsName(placed.wkt),
    box: placed.box,
    layers,
    gives: parts,
  };
}

/** The name of the system of the copy at `path`. */
async function systemOf(path: string, { runner }: Extraction): Promise<string> {
  const copy = await described(runner, 'ogrinfo', [path], Vector);
  return crsName(copy?.layers[0]?.geometryFields[0]?.coordinateSystem?.wkt ?? '');
}
