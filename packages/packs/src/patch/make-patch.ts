/**
 * Better heights for a part of a finished pack, from a planner's own files (M2 plan 4.16, T22).
 *
 * @remarks
 * Owns: `makePatch`: which cells of the pack the files cover, their heights on those cells, the file of the
 * patch and its manifest.
 * Does not own: what a file holds (`../from-files/inspect.ts`), the measure of the seam (`survey.ts`), the
 * number and the place of a patch (the application) or how patches lie over the pack
 * (`@miltiadis/terrain`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * GDAL brings every file into the zone and onto the cells of the pack, so a file in another coordinate
 * system or with other cells needs nothing from the planner (Q8). `madeFrom` says what it was before.
 *
 * Cells that the files leave empty stay empty: the engine shows the heights under them.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  GeoStatus,
  GRID_TILE_CELLS,
  parseTerrainPatch,
  tmForward,
  UserError,
  type GridFrame,
  type Result,
  type TerrainPatch,
} from '@miltiadis/domain';
import { heightTile, TERRAIN_MODEL_VERSION } from '@miltiadis/terrain';
import { coarsestFirst, heightsInMetres } from '../from-files/gather-rasters.ts';
import { convertedErrorMm } from '../from-files/above-sea.ts';
import { readableHeights } from '../from-files/height-shapes.ts';
import { ELLIPSOID } from '../from-files/file-facts.ts';
import { type Box, type HeightsFile } from '../from-files/inspect.ts';
import type { SourceText } from '../from-files/make-pack.ts';
import { GridFile } from '../grid/grid-file.ts';
import { GroundHeight } from '../grid/ground-height.ts';
import { RawRaster, warpRaw } from '../grid/raw-raster.ts';
import { builtGridKernels } from '../grid/read-layer.ts';
import { nativeSides, writeGridLayer, type GridLayerSpec } from '../grid/write-layer.ts';
import { fileSha256 } from '../read-archive.ts';
import { stableJson } from '../stable-json.ts';
import { utmEpsg } from '../steps/frame.ts';
import { CELL_TOLERANCE, GRID_FOLDER, heightsOf } from '../steps/grid.ts';
import type { PackError } from '../steps/validate.ts';
import { readManifestOf } from '../verify.ts';
import type { BuildContext } from '../pipeline.ts';
import { surveyPatch } from './survey.ts';

/** What the planner says about a patch. */
export interface PatchWishes {
  /** Its number in the pack, `p0001` and so on. */
  readonly patchId: string;
  readonly name: string;
  readonly source: SourceText;
  /** `YYYY-MM-DD`, or null when it is not known. */
  readonly acquiredOn: string | null;
  /** From where the heights are measured of the files that do not say so. */
  readonly verticalDatum: string;
  readonly verticalErrorMm: number;
  readonly verticalErrorBasis: 'le90-converted' | 'declared-by-user';
  readonly files: readonly HeightsFile[];
}

/** Cells of the native level of a patch. */
interface Cells {
  readonly col0: number;
  readonly row0: number;
  readonly cols: number;
  readonly rows: number;
}

const EDGE_STEPS = 32;

/** The longest title that a manifest takes. */
const TITLE_MAX = 200;
const ESTIMATE = ' (estimated ground)';
/** `title`, and that the ground of one of `files` was estimated: a patch has no other place for it (ADR-0096). */
export const titleOf = (title: string, files: readonly HeightsFile[]): string =>
  files.some(({ points }) => points?.isEstimate === true)
    ? `${title.slice(0, TITLE_MAX - ESTIMATE.length).toWellFormed()}${ESTIMATE}`
    : title;

function refuse(code: string, message: string): Result<never, DataError> {
  return err(new DataError(code, { field: 'elevation' }, { message }));
}

/** The level whose cells are not coarser than the data, or the one that the whole pack has. */
export function patchLevel(frame: GridFrame, packLevel: number, cellMm: number): number {
  let level = 0;
  while (level < packLevel && frame.cellMm * 2 ** (level + 1) <= cellMm * CELL_TOLERANCE)
    level += 1;
  return level;
}

/** The whole tiles of `level` around `boxes`, inside the frame; null when they lie beside the pack. */
function tilesAround(frame: GridFrame, level: number, boxes: readonly Box[]): Cells | null {
  const cellM = (frame.cellMm * 2 ** level) / 1000;
  const [cols, rows] = nativeSides(frame, level);
  const out = new Float64Array(2);
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [minLon, minLat, maxLon, maxLat] of boxes) {
    for (let step = 0; step <= EDGE_STEPS; step += 1) {
      const lon = minLon + ((maxLon - minLon) * step) / EDGE_STEPS;
      const lat = minLat + ((maxLat - minLat) * step) / EDGE_STEPS;
      const points = [
        [minLat, lon],
        [maxLat, lon],
        [lat, minLon],
        [lat, maxLon],
      ] as const;
      for (const point of points) {
        const zone = frame.utmZone * 6 - 183;
        // A box that reaches far beyond the zone still covers the pack on this side.
        if (tmForward(zone, frame.hemisphere === 'S', ...point, out) !== GeoStatus.Ok) return null;
        const x = ((out[0] ?? 0) - frame.originEastingMm / 1000) / cellM;
        const y = ((out[1] ?? 0) - frame.originNorthingMm / 1000) / cellM;
        [west, east] = [Math.min(west, x), Math.max(east, x)];
        [south, north] = [Math.min(south, y), Math.max(north, y)];
      }
    }
  }
  if (!(west < cols && south < rows && east > 0 && north > 0)) return null;
  const down = (cell: number): number =>
    Math.floor(Math.max(0, cell - 1) / GRID_TILE_CELLS) * GRID_TILE_CELLS;
  const up = (cell: number, most: number): number =>
    Math.min(most, Math.ceil((cell + 1) / GRID_TILE_CELLS) * GRID_TILE_CELLS);
  const [col0, row0] = [down(west), down(south)];
  return { col0, row0, cols: up(east, cols) - col0, rows: up(north, rows) - row0 };
}

/** The hash of the one file, or of the hashes of several in the order in which they lie. */
async function sourceHash(files: readonly HeightsFile[]): Promise<string> {
  const hashes: string[] = [];
  for (const { path } of files) hashes.push(await fileSha256(path));
  const [only] = hashes;
  if (hashes.length === 1 && only !== undefined) return only;
  return createHash('sha256').update(hashes.join('\n')).digest('hex');
}

/** Builds the patch of `wishes` for the pack in `packDir` into `context.outDir`. */
async function build(
  packDir: string,
  wishes: PatchWishes,
  context: BuildContext,
): Promise<Result<TerrainPatch, PackError>> {
  const { runner, workDir, outDir, kernelsFile, onStep } = context;
  const manifest = readManifestOf(packDir);
  if (typeof manifest === 'string') return refuse('patch.no-pack', manifest);
  const grid = manifest.analysisGrid;
  const own = grid?.layers.find(({ key }) => key === 'elevation');
  if (grid === null || own === undefined) return refuse('patch.no-grid', 'the pack has no heights');
  const files = coarsestFirst(wishes.files);
  const finest = files.at(-1);
  if (finest === undefined) return refuse('pack.input-invalid', 'no heights');
  // The heights of the pack stand beside those of the files, so they have to agree on what zero is.
  // Heights above the ellipsoid are converted to the sea; no pack made from files needs the other way.
  const isOnEllipsoid = (file: HeightsFile): boolean =>
    (file.verticalDatum ?? wishes.verticalDatum) === ELLIPSOID;
  const isPackOnEllipsoid = manifest.verticalDatum === ELLIPSOID;
  if (isPackOnEllipsoid && !files.every(isOnEllipsoid)) {
    const message = 'the pack counts heights from the ellipsoid and the files from the sea';
    return refuse('pack.datums-apart', message);
  }

  const { frameHash, ...frame } = grid.frame;
  const level = patchLevel(frame, own.nativeLevel, finest.cellMm);
  const area = tilesAround(
    frame,
    level,
    files.map(({ box }) => box),
  );
  if (area === null) return refuse('patch.outside', 'the files lie beside the pack');
  const cellMm = frame.cellMm * 2 ** level;
  const { col0, row0, cols, rows } = area;

  onStep?.('gather');
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = manifest.extentE7;
  const extent: Box = [minLonE7 / 1e7, minLatE7 / 1e7, maxLonE7 / 1e7, maxLatE7 / 1e7];
  const readable = await readableHeights(files, extent, { leastCellMm: cellMm }, context);
  if (!readable.ok) return readable;
  if (readable.value.length === 0) return refuse('patch.outside', 'the files lie beside the pack');
  const paths: string[] = [];
  for (const [i, { raster: file }] of readable.value.entries()) {
    const isToSea = !isPackOnEllipsoid && isOnEllipsoid(file);
    const path = await heightsInMetres(file, `heights-${String(i)}`, isToSea, context);
    if (!path.ok) return path;
    paths.push(path.value);
  }
  onStep?.('dem-utm');
  const raw = join(workDir, 'patch.bin');
  const west = (frame.originEastingMm + col0 * cellMm) / 1000;
  const south = (frame.originNorthingMm + row0 * cellMm) / 1000;
  const box = [west, south, west + (cols * cellMm) / 1000, south + (rows * cellMm) / 1000] as const;
  const resampling = cellMm > finest.cellMm * CELL_TOLERANCE ? 'average' : 'bilinear';
  const warped = await warpRaw(runner, paths, raw, {
    crs: utmEpsg(frame),
    box,
    cols,
    rows,
    resampling,
  });
  if (!warped.ok) return warped;

  onStep?.('grid');
  const kernels = await builtGridKernels(kernelsFile);
  const packFile = GridFile.open(join(packDir, GRID_FOLDER, own.file));
  let survey: ReturnType<typeof surveyPatch>;
  try {
    const ground = new GroundHeight(packFile, own.nativeLevel, kernels);
    survey = surveyPatch(raw, cols, rows, (col, row) =>
      ground.at((col0 + col + 0.5) * cellMm, (row0 + row + 0.5) * cellMm),
    );
  } finally {
    packFile.close();
  }
  const { covered, emptyCells, seam } = survey;
  if (covered === null) return refuse('patch.outside', 'the files have no height inside the pack');

  const raster = new RawRaster(raw, cols, rows);
  const native = { ...covered, col0: col0 + covered.col0, row0: row0 + covered.row0 };
  const spec: GridLayerSpec = {
    key: 'elevation',
    frame,
    nativeLevel: level,
    sourceIx: 0,
    flags: 0,
    area: native,
  };
  const written = await writeGridLayer(
    join(outDir, 'elevation.tgs'),
    spec,
    (col, row) => heightTile(heightsOf(raster.tile(col - col0, row - row0))),
    kernels,
  ).finally(() => {
    raster.close();
  });

  const verticalErrorMm =
    !isPackOnEllipsoid && isOnEllipsoid(finest)
      ? convertedErrorMm(wishes.verticalErrorMm)
      : wishes.verticalErrorMm;
  const steps = 2 ** level;
  const cut = (from: number, count: number, all: number): [number, number] => {
    const start = from * steps;
    return [start, Math.min(all, (from + count) * steps) - start];
  };
  const [firstCol, footprintCols] = cut(native.col0, native.cols, frame.cols);
  const [firstRow, footprintRows] = cut(native.row0, native.rows, frame.rows);
  const patch: TerrainPatch = {
    kind: 'terrain-patch',
    schemaVersion: 1,
    patchId: wishes.patchId,
    packId: manifest.id,
    frameHash,
    name: wishes.name,
    source: {
      ...wishes.source,
      title: titleOf(wishes.source.title, files),
      id: wishes.patchId,
      role: 'elevation',
      acquiredOn: wishes.acquiredOn,
      fileSha256: await sourceHash(files),
      verticalErrorMm,
      verticalErrorBasis: wishes.verticalErrorBasis,
      nativeCellMm: finest.cellMm,
    },
    madeFrom: {
      crs: finest.crs.slice(0, 200).toWellFormed(),
      verticalDatum: finest.verticalDatum,
      files: files.length,
    },
    verticalDatum: manifest.verticalDatum,
    footprint: { col0: firstCol, row0: firstRow, cols: footprintCols, rows: footprintRows },
    layers: [
      {
        key: 'elevation',
        format: 'gridstore',
        file: 'elevation.tgs',
        bytes: written.bytes,
        contentHash: written.contentHash,
        nativeLevel: level,
        planes: written.planes,
        sourceIxs: [0],
        verticalErrorMm,
        acquiredOn: wishes.acquiredOn,
        saturatedCells: 0,
      },
    ],
    contentHash: written.contentHash,
    seam,
    noDataCells: emptyCells,
    terrainModelVersion: TERRAIN_MODEL_VERSION,
  };
  const bytes = new TextEncoder().encode(stableJson(patch));
  const checked = parseTerrainPatch(bytes);
  if (!checked.ok) return checked;
  // Written last: a folder without it holds no patch.
  writeFileSync(join(outDir, 'patch.json'), bytes);
  return checked;
}

/**
 * Builds the patch of `wishes` for the pack in `packDir` into `context.outDir`, a new folder.
 *
 * @returns The manifest of the patch. After a failure or a cancel the folder is gone; the caller removes
 *   `context.workDir`.
 */
export async function makePatch(
  packDir: string,
  wishes: PatchWishes,
  context: BuildContext,
): Promise<Result<TerrainPatch, PackError>> {
  for (const folder of [context.workDir, context.outDir]) mkdirSync(folder, { recursive: true });
  let isWhole = false;
  try {
    const built = await build(packDir, wishes, context);
    isWhole = built.ok;
    return built;
  } catch (error) {
    if (error instanceof DataError) return err(error);
    if (error instanceof Error && 'code' in error && error.code === 'ENOSPC') {
      return err(new UserError('pack.no-space', { message: 'the disk is full', cause: error }));
    }
    throw error;
  } finally {
    if (!isWhole) rmSync(context.outDir, { recursive: true, force: true });
  }
}
