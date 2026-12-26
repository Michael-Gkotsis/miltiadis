/**
 * What one of a planner's files holds: heights, a picture of the ground, map features, or nothing that a
 * pack can use.
 *
 * @remarks
 * Owns: `inspectFile`, the box of a file on the earth, the vertical reference it states, and what is known
 * of published elevation models by the names of their files.
 * Does not own: which files are looked at (`planner-files.ts`), how a layer of features is recognised
 * (`inspect-features.ts`, `drawing.ts`), or the pack that is made of them (`make-pack.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import * as z from 'zod/mini';
import { stemOf } from '../file-names.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import type { BuildContext } from '../pipeline.ts';
import type { BuildingCounts } from './building-heights.ts';
import { pictureBands, type BandNames } from './colours.ts';
import { inspectDrawing, isDrawing, type DrawingFile } from './drawing.ts';
import type { FeatureKind, ShapeAnswer } from './feature-rules.ts';
import {
  boxOf,
  Crs,
  crsName,
  described,
  metresPer,
  Point,
  setOf,
  statedDatum,
  unusableFor,
  unitsOf,
} from './file-facts.ts';
import type { HeightShapes } from './height-shapes.ts';
import { inspectFeatures } from './inspect-features.ts';
import { coverMapOf, nameInZip, type CoverMap } from './land-cover.ts';
import { framePacked, isPackedPicture } from './packed-pictures.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { isLas, lookAtPoints, type PointFacts } from './point-files.ts';
import {
  isCloud,
  isHeightTable,
  isTextPoints,
  pointFormatOf,
  type PointFormat,
} from '../point-cloud/other-points.ts';
import { isPlaceIn, isSystem, placedRaster, prjBeside } from './position.ts';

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
  | 'one-piece'
  /** A 3D model, a film or a working file of a program: no map is made of it. */
  | 'no-map'
  /** Its numbers are how green, warm or bright the ground is, and no heights. */
  | 'no-heights';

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
  /** The lowest and highest height are those of a sample: the file is too large to read whole for them. */
  readonly isSampled?: true;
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

/** Land cover: each cell says what grows or stands there. */
export interface CoverFile extends PlannerFile {
  readonly kind: 'cover';
  readonly crs: string;
  readonly cellMm: number;
  readonly box: Box;
  /** The published map that it is part of, which says what its numbers mean. */
  readonly map: CoverMap;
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
export type InspectedFile =
  HeightsFile | PictureFile | CoverFile | FeaturesFile | DrawingFile | UnusableFile;

/** A file that is one thing: heights, a picture, land cover or features. */
export type SingleFile = Exclude<InspectedFile, DrawingFile>;

/** What a pack takes from `file`: a drawing gives a file for each sort of thing that it shows. */
export const partsOf = (file: InspectedFile): readonly SingleFile[] =>
  file.kind === 'drawing' ? file.gives : [file];

const Raster = z.object({
  driverShortName: z.string(),
  files: z._default(z.array(z.string()), []),
  size: Point,
  metadata: z.optional(z.object({ '': z.optional(z.object({ title: z.optional(z.string()) })) })),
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

const METRES_PER_DEGREE = 111_195;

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

/** The drivers whose format fixes from where heights are measured. */
const DATUM_OF_FORMAT: Readonly<Record<string, string>> = {
  DTED: 'EPSG:5773',
  SRTMHGT: 'EPSG:5773',
};

/** How drone programs name maps of plants, of warmth and of brightness, which are grids of numbers as heights are. */
const MEASUREMENT =
  /(?<![a-z])(?:g?ndvi|ndre|ndwi|osavi|reflectance|thermal|temperature)(?![a-z])/i;
/** Names that may mean something else too: they count only for numbers as small as those of an index. */
const INDEX = /(?<![a-z])(?:lci|savi|evi|vari|index|indices)(?![a-z])/i;
const MOST_INDEX = 1.5;
const HEIGHTS_NAME = /(?<![a-z])(?:d[ts]m|dem|dgm|dom|chm|elevation|heights?)(?![a-z])/i;

/** Whether the numbers of a grid with this name, `least` to `most`, are no heights. */
const isMeasurement = (name: string, least: number, most: number): boolean =>
  !HEIGHTS_NAME.test(name) &&
  (MEASUREMENT.test(name) ||
    (INDEX.test(name) && Math.max(Math.abs(least), Math.abs(most)) <= MOST_INDEX));

const isEightBits = ({ type }: { readonly type: string }): boolean =>
  type === 'Byte' || type === 'UInt8';

/** What has to change before the bands of a file are red, green, blue and transparency of 8 bits. */
export function pictureChanges(
  bands: readonly (BandNames & { readonly type: string })[],
): readonly PictureChange[] {
  const [band] = bands;
  if (band?.colorInterpretation === 'Palette') return [{ how: 'colour-table' }];
  const changes: PictureChange[] = [];
  const { colours, transparency } = pictureBands(bands);
  const wanted = [...colours, ...(transparency === null ? [] : [transparency])];
  if (wanted.length !== bands.length || wanted.some((number, i) => number !== i + 1)) {
    changes.push({ how: 'pick-bands', bands: wanted });
  }
  if (band !== undefined && !isEightBits(band)) changes.push({ how: 'eight-bits' });
  return changes;
}

const NO_ANSWER: FileAnswer = { crs: null, shapes: null };

/** Up to this many cells a file is read whole for its lowest and highest height, in about a second. */
const MOST_READ_CELLS = 64_000_000;
/** A file of up to this many bytes is read whole at once, without a look at its size in cells first. */
const SMALL_BYTES = 1_000_000;

const isSmall = ({ path }: PlannerFile): boolean =>
  (statSync(path, { throwIfNoEntry: false })?.size ?? Infinity) <= SMALL_BYTES;

/** Whether the range of `file` comes from a sample of its cells. */
const isSampled = (file: PlannerFile, { size: [across, down] }: z.infer<typeof Raster>): boolean =>
  !isSmall(file) && across * down > MOST_READ_CELLS;

/** What GDAL says of the raster `file`, with the range of its values where they can be heights. */
async function describedRaster(
  file: PlannerFile,
  runner: GdalRunner,
): Promise<z.infer<typeof Raster> | null> {
  const say = (...how: readonly string[]) =>
    described(runner, 'gdalinfo', [...how, file.path], Raster);
  if (file.packed === undefined && isSmall(file)) return say('-stats');
  const raster = await say();
  const [band] = raster?.bands ?? [];
  const isPicture = band === undefined || raster?.bands.length !== 1 || isEightBits(band);
  if (raster === null || file.packed !== undefined || isPicture) return raster;
  // A sample reads a few blocks and can miss every hill of a file.
  return say(isSampled(file, raster) ? '-approx_stats' : '-stats');
}

async function inspectRaster(
  file: PlannerFile,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<HeightsFile | PictureFile | CoverFile | UnusableFile | null> {
  const raster = await describedRaster(file, runner);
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
  const cellM = /\bPROJCRS\[/.test(wkt)
    ? Math.min(Math.hypot(xc, yc), Math.hypot(xr, yr)) * unitsOf(wkt).across
    : Math.min(across, up);
  const cellMm = Math.max(1, Math.round(cellM * 1000));
  const common = { ...file, ...set, crs: crsName(wkt), cellMm, box };
  const corners = ring?.slice(0, 4) ?? [];
  const picture = { ...common, corners, size: raster.size, isStraight: xr === 0 && yc === 0 };

  // The numbers of a drawing of such a map are those of its colours, and packed pixels come out as a picture.
  const isDrawn =
    /^(?:PNG|GIF|JPEG|WEBP|BMP)$/.test(raster.driverShortName) || file.packed !== undefined;
  const isWhole = !isDrawn && /^U?Int|^Byte$/.test(band.type) && raster.bands.length === 1;
  const own = basename(file.ownPath ?? file.path);
  // A grid in a folder has the name of that folder.
  const names = [own, nameInZip(file.shownName)];
  const map =
    isWhole && !names.some((name) => HEIGHTS_NAME.test(name))
      ? coverMapOf([...names, raster.metadata?.['']?.title ?? ''], isEightBits(band) ? 8 : 'more')
      : null;
  if (map !== null) return { ...common, kind: 'cover', map };

  const isPicture = raster.bands.length > 1 || isEightBits(band) || file.packed === 'pixels';
  if (isPicture || band.colorInterpretation === 'Palette') {
    return { ...picture, kind: 'picture', changes: pictureChanges(raster.bands) };
  }

  const [least, most] = [band.minimum ?? band.min ?? 0, band.maximum ?? band.max ?? 0];
  if (isMeasurement(own, least, most)) return unusableFor(file, 'no-heights');

  // A grid whose system names no unit for heights has metres, also where its coordinates are in feet.
  const units = unitsOf(wkt);
  const perUnit = metresPer(band.unit ?? '') ?? (units.isUpStated ? units.up : 1);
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
    ...(isSampled(file, raster) && { isSampled: true as const }),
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

/** A file with laser points: heights of the ground, and of what stands on it. */
async function inspectPoints(
  file: PlannerFile,
  answer: FileAnswer,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile'>,
  format?: PointFormat,
): Promise<HeightsFile | UnusableFile> {
  const found = await lookAtPoints(file, answer, context, format);
  if (typeof found === 'string') return unusableFor(file, found);
  const { points, minZ, maxZ } = found;
  const frame = await inspectRaster(found.file, answer, context.runner, context.workDir);
  if (frame?.kind !== 'heights') {
    return frame?.kind === 'unusable' ? frame : unusableFor(file, 'unreadable');
  }
  const toMetres = points.units.up;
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
  if (file.spare !== undefined) return { ...unusableFor(file, file.spare.sort), spare: file.spare };
  const asked = answer.crs !== null && !isSystem(answer.crs) ? { ...answer, crs: null } : answer;
  const isSaid = asked.crs !== null || asked.shapes !== null || asked.layers !== undefined;
  const own = isSaid ? { ...file, said: asked } : file;
  if (isDrawing(file.path)) return inspectDrawing(own, asked, runner, workDir);
  if (isLas(file.path)) return inspectPoints(own, asked, context);
  const format = pointFormatOf(file.path);
  if (format !== null) return inspectPoints(own, asked, context, format);
  if (isPackedPicture(file.path)) {
    const framed = await framePacked(own, asked, runner, workDir);
    if (typeof framed === 'string') return unusableFor(own, framed);
    return (await inspectRaster(framed, asked, runner, workDir)) ?? unusableFor(own, 'unreadable');
  }
  if (!/\.csv$/i.test(file.path)) {
    const isText = isTextPoints(file.path);
    if (isText && !(await isHeightTable(file.path))) {
      return inspectPoints(own, asked, context, 'text');
    }
    const raster = await inspectRaster(own, asked, runner, workDir);
    if (raster !== null) return raster;
    // Points that do not stand in even rows, which would make a raster.
    if (isText) return inspectPoints(own, asked, context, 'text');
    return inspectFeatures(own, asked, runner, workDir);
  }
  if (asked.shapes === null && (await isCloud(file.path))) {
    const points = await inspectPoints(own, asked, context, 'text');
    if (points.kind === 'heights' || points.reason === 'no-system') return points;
  }
  // GDAL takes a table in even rows for a raster, however its numbers are written and whatever unit its column
  // names. So its columns are looked at first.
  const table = await inspectFeatures(own, asked, runner, workDir);
  // Columns without a name that GDAL knows, as `//X`, make a table without places.
  if (table.kind === 'unusable' && table.reason === 'empty') {
    const points = await inspectPoints(own, asked, context, 'text');
    return points.kind === 'unusable' && points.reason === 'unreadable' ? table : points;
  }
  if (table.kind === 'heights' || (asked.shapes !== null && asked.shapes !== 'height'))
    return table;
  if (!(await isHeightTable(file.path))) return table;
  const raster = await inspectRaster(own, asked, runner, workDir);
  // Places in even rows are a raster too, though none that a pack can use.
  return raster?.kind === 'heights' || table.kind === 'unusable' ? (raster ?? table) : table;
}
