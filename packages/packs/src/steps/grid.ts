/**
 * Step `grid`: the heights that analysis reads, as grid files in the folder `grid/` of the pack
 * (M2 plan 3.1, 13.3).
 *
 * @remarks
 * Owns: the cell of the grid and of its native level, the warp of each raster onto the grid, and what a
 * cell of each layer is made of.
 * Does not own: cutting, reducing and writing tiles (`../grid/`), the rounding (`quantise.ts` in
 * `terrain`) or the manifest (`manifest.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: GDAL's floats become whole centimetres here by one rule; everything after is integers.
 * Test: `../gdal-build.test.ts`.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  GRID_CELL_LADDER_MM,
  GRID_TILE_CELLS,
  gridFrameOf,
  ok,
  packFrameOf,
  tileCountOf,
  type GridFrame,
  type Result,
} from '@miltiadis/domain';
import {
  ABOVE_GROUND_MAX,
  aboveGroundOf,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  heightCmOf,
  heightTile,
  NO_ABOVE_GROUND,
  NO_HEIGHT_CM,
  TILE_FLAG,
} from '@miltiadis/terrain';
import type { TileCells } from '@miltiadis/terrain/kernels';
import { gridRasters, type PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import {
  heightDifferences,
  roundSurface,
  roundToCentimetres,
  worstOf,
  type HeightDifference,
} from '../grid/height-difference.ts';
import { RawRaster, warpRaw } from '../grid/raw-raster.ts';
import { builtGridKernels } from '../grid/read-layer.ts';
import { nativeSides, writeGridLayer, type GridLayerFile } from '../grid/write-layer.ts';
import { DEM_NO_DATA, type UtmDem } from './dem-utm.ts';
import { exactCellMm } from '../quality.ts';
import { utmEpsg, type Frame } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** The folder of the grid files in a pack. */
export const GRID_FOLDER = 'grid';

/** Tiles of one plane that the page table of the terrain memory has room for (M2 plan 3.5). */
const MAX_TILES = 16_384;

/** The cell of level 0 where the data is coarser and the pack is small enough: that of a lidar patch. */
const FRAME_CELL_MM = 1000;

/**
 * How much coarser than its source the native cell may be: a source of 30 m is kept in cells of 32 m,
 * one of 25 m in cells of 16 m.
 */
export const CELL_TOLERANCE = 1.1;

type Cell = (typeof GRID_CELL_LADDER_MM)[number];

/** A layer as the step made it. */
export interface BuiltGridLayer extends GridLayerFile {
  readonly key: 'elevation' | 'surface' | 'canopy' | 'landcover';
  readonly nativeLevel: number;
  /** Positions in the sources of the manifest. */
  readonly sourceIxs: readonly number[];
  readonly saturatedCells: number;
}

/** What the step makes. */
export interface BuiltGrid {
  readonly frame: GridFrame;
  readonly layers: readonly BuiltGridLayer[];
  /** How far the heights are from those of each elevation input, in order. */
  readonly differences: readonly HeightDifference[];
}

const metres = (cellMm: number): string => `${String(cellMm / 1000)} m`;

function refuse(field: string, message: string): Result<never, DataError> {
  return err(new DataError('pack.grid-cell', { field }, { message: `${field}: ${message}` }));
}

/** Whether the page table has room for a grid with cells of `cell` on `at`. */
const hasRoom = (at: ReturnType<typeof packFrameOf>, cell: Cell): boolean =>
  tileCountOf(gridFrameOf(at, cell)) <= MAX_TILES;

/** The smallest cell that the grid of a pack of this size can have, in millimetres. */
export function leastGridCellMm(frame: Frame): Cell {
  const at = packFrameOf({ frame });
  return GRID_CELL_LADDER_MM.find((cell) => hasRoom(at, cell)) ?? 64_000;
}

/**
 * The grid of a frame for data with cells of `finestCellMm`, and the level that holds the data.
 *
 * @param frame - The rectangle of the pack.
 * @param finestCellMm - The smallest cell among the elevation inputs.
 * @param wanted - The cell of level 0 that the configuration names, or auto.
 */
export function gridPlan(
  frame: Frame,
  finestCellMm: number,
  wanted: Cell | 'auto',
): Result<{ readonly frame: GridFrame; readonly nativeLevel: number }, DataError> {
  const at = packFrameOf({ frame });
  const fits = (cell: Cell): boolean => hasRoom(at, cell);
  const data =
    GRID_CELL_LADDER_MM.findLast((cell) => cell <= finestCellMm * CELL_TOLERANCE) ??
    GRID_CELL_LADDER_MM[0];
  const least = leastGridCellMm(frame);
  if (wanted === 'auto' && data < least) {
    return refuse(
      'elevation',
      `a pack of this size holds cells of ${metres(least)} or more, and the data has ${metres(data)}: ` +
        `take a smaller area, or set grid.frameCellMm to ${String(least)}`,
    );
  }
  if (wanted !== 'auto' && wanted < least) {
    return refuse(
      'grid.frameCellMm',
      `a pack of this size holds cells of ${metres(least)} or more`,
    );
  }
  // A cell that the configuration names may be coarser than the data, which is then averaged.
  const native = wanted === 'auto' || wanted < data ? data : wanted;
  const levelOf = (cell: Cell): number => Math.log2(native / cell);
  const holds = (cell: Cell): boolean =>
    cell <= native && fits(cell) && levelOf(cell) < gridFrameOf(at, cell).levelCount;
  const cell =
    wanted === 'auto'
      ? GRID_CELL_LADDER_MM.find((step) => step >= Math.min(FRAME_CELL_MM, native) && holds(step))
      : wanted;
  if (cell === undefined || !holds(cell)) {
    return refuse('grid.frameCellMm', `too fine for data of ${metres(native)} in so small a pack`);
  }
  return ok({ frame: gridFrameOf(at, cell), nativeLevel: levelOf(cell) });
}

/**
 * How GDAL brings heights of `sourcesMm` onto cells of `cellMm`. In a smaller pack finer heights are averaged.
 * An average leaves heights coarser than the cell as steps, so a fine survey inside such heights gets straight
 * lines or a curve: both widen to the cell by themselves where the source is finer.
 */
export function heightResampling(
  isExact: boolean,
  cellMm: number,
  sourcesMm: readonly number[],
): string {
  if (isExact) return 'cubic';
  const isAnyFiner = sourcesMm.some((sourceMm) => cellMm > sourceMm * CELL_TOLERANCE);
  const isAnyCoarser = sourcesMm.some((sourceMm) => sourceMm > cellMm);
  return isAnyFiner && !isAnyCoarser ? 'average' : 'bilinear';
}

/**
 * Builds the grid files of `config` into `outDir`; null when it has no `grid` block. With `isCut` the pack has
 * others of one area beside it, and every cell is placed by itself (`dem-utm.ts`).
 */
export async function grid(
  config: PackBuildConfig,
  validated: Validated,
  frame: Frame,
  dem: UtmDem,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
  kernelsFile?: string,
  isCut = false,
): Promise<Result<BuiltGrid | null, PackError>> {
  if (config.grid === null) return ok(null);
  const isExact = config.quality === 'exact';
  // The finest cell that the data is worth, as far as a pack of this size has room for it.
  const wantedMm = isExact
    ? Math.max(
        exactCellMm([...validated.heights, ...validated.surfaces], utmEpsg(frame)),
        leastGridCellMm(frame),
      )
    : validated.finestCellMm;
  const plan = gridPlan(frame, wantedMm, config.grid.frameCellMm);
  if (!plan.ok) return plan;
  const { frame: cells, nativeLevel } = plan.value;
  const cellMm = cells.cellMm << nativeLevel;
  const [cols, rows] = nativeSides(cells, nativeLevel);
  const kernels = await builtGridKernels(kernelsFile);
  const [work, out] = [join(workDir, 'grid'), join(outDir, GRID_FOLDER)];
  for (const folder of [work, out]) mkdirSync(folder, { recursive: true });

  const open: RawRaster[] = [];
  /** `inputs` on the cells of the native level. */
  const warped = async (
    name: string,
    inputs: readonly string[],
    resampling: string,
  ): Promise<Result<RawRaster, PackError>> => {
    const raw = join(work, `${name}.bin`);
    const { originEastingM: west, originNorthingM: south, widthM, heightM } = frame;
    const box = [west, south, west + widthM, south + heightM] as const;
    const run = await warpRaw(runner, inputs, raw, {
      crs: utmEpsg(frame),
      box,
      cols,
      rows,
      resampling,
      isExact: isExact || isCut,
    });
    if (!run.ok) return run;
    const raster = new RawRaster(raw, cols, rows);
    open.push(raster);
    return ok(raster);
  };

  const layers: BuiltGridLayer[] = [];
  const write = async (
    key: BuiltGridLayer['key'],
    sourceIxs: readonly number[],
    native: (col0: number, row0: number) => { cells: TileCells; base: number; shift: number },
    saturated: () => number = () => 0,
  ): Promise<void> => {
    const spec = {
      key,
      frame: cells,
      nativeLevel,
      sourceIx: sourceIxs[0] ?? 0,
      flags: sourceIxs.length > 1 ? TILE_FLAG.mixedSources : 0,
    };
    const file = await writeGridLayer(join(out, `${key}.tgs`), spec, native, kernels);
    layers.push({ ...file, key, nativeLevel, sourceIxs, saturatedCells: saturated() });
  };

  try {
    // The working raster already has these cells: warping the inputs again would give the same heights.
    const isDem = dem.cellM * 1000 === cellMm;
    const ground = await warped(
      'elevation',
      isDem ? [dem.path] : config.elevation.map(({ path }) => path),
      heightResampling(
        isExact,
        cellMm,
        validated.heights.map((file) => file.cellMm),
      ),
    );
    if (!ground.ok) return ground;
    const elevationIxs = config.elevation.map((_, i) => i);
    await write('elevation', elevationIxs, (col0, row0) =>
      heightTile(heightsOf(ground.value.tile(col0, row0))),
    );

    const firstIx = config.elevation.length + 1 + (config.imagery === null ? 0 : 1);
    for (const [i, { key, input }] of gridRasters(config).entries()) {
      const isCodes = key === 'landcover';
      const raster = await warped(
        key,
        [...(input.under ?? []), input.path],
        isCodes ? 'mode' : heightResampling(isExact, cellMm, []),
      );
      if (!raster.ok) return raster;
      if (isCodes) {
        const codes = new Set(config.grid.classes.map(({ code }) => code));
        await write(key, [firstIx + i], (col0, row0) =>
          flat(codesOf(raster.value.tile(col0, row0), codes)),
        );
        continue;
      }
      let saturated = 0;
      const native = (col0: number, row0: number) => {
        const values = raster.value.tile(col0, row0);
        if (key === 'dsm') {
          const bare = ground.value.tile(col0, row0);
          values.forEach((value, at) => {
            values[at] =
              isNoData(value) || isNoData(bare[at] ?? NaN) ? NaN : value - (bare[at] ?? 0);
          });
        }
        const made = aboveGround(values);
        saturated += made.saturated;
        return flat(made.cells);
      };
      await write(key === 'dsm' ? 'surface' : key, [firstIx + i], native, () => saturated);
    }
    const { originEastingM: west, originNorthingM: south, widthM, heightM } = frame;
    const compared = (pack: string, sources: readonly string[]) => {
      const box = [west, south, west + widthM, south + heightM] as const;
      return heightDifferences({ pack, crs: utmEpsg(frame), box, sources }, runner, work);
    };
    const [bare, surface] = [join(work, 'elevation.bin'), join(work, 'dsm.bin')];
    const { dsm } = config.grid;
    if (dsm !== null) roundSurface(surface, bare);
    roundToCentimetres(bare);
    const ofGround = await compared(
      bare,
      config.elevation.map(({ path }) => path),
    );
    if (!ofGround.ok) return ofGround;
    const differences: HeightDifference[] = [...ofGround.value];
    if (dsm !== null) {
      const ofSurface = await compared(surface, [...(dsm.under ?? []), dsm.path]);
      if (!ofSurface.ok) return ofSurface;
      // The surface is the first raster beside the ground (`gridRasters`).
      differences[firstIx] = worstOf(ofSurface.value);
    }
    return ok({ frame: cells, layers, differences });
  } catch (error) {
    if (error instanceof DataError) return err(error);
    throw error;
  } finally {
    for (const raster of open) raster.close();
    rmSync(work, { recursive: true, force: true });
  }
}

const isNoData = (value: number): boolean => value === DEM_NO_DATA || Number.isNaN(value);

/** A tile whose values are what its cells hold. */
const flat = (cells: Uint8Array) => ({ cells, base: 0, shift: 0 });

/** Metres as whole centimetres. */
export function heightsOf(values: Float32Array): Int32Array {
  const heights = new Int32Array(GRID_TILE_CELLS * GRID_TILE_CELLS);
  values.forEach((value, at) => {
    const cm = isNoData(value) ? NO_HEIGHT_CM : heightCmOf(value);
    if (cm !== NO_HEIGHT_CM && !(cm >= HEIGHT_MIN_CM && cm <= HEIGHT_MAX_CM)) {
      const message = `the elevation holds ${String(value)}: a height is from -1,000 to 9,000 m`;
      throw new DataError('pack.input-invalid', { field: 'elevation' }, { message });
    }
    heights[at] = cm;
  });
  return heights;
}

/** Metres above ground as quarter metres, and how many cells were cut to 63.5 m. */
function aboveGround(values: Float32Array): { cells: Uint8Array; saturated: number } {
  const cells = new Uint8Array(values.length);
  let saturated = 0;
  values.forEach((value, at) => {
    const q = isNoData(value) ? NO_ABOVE_GROUND : aboveGroundOf(value);
    if (!isNoData(value) && q > ABOVE_GROUND_MAX) saturated += 1;
    cells[at] = isNoData(value) ? q : Math.min(q, ABOVE_GROUND_MAX);
  });
  return { cells, saturated };
}

/** The codes of the land cover; one that the configuration does not name is refused. */
function codesOf(values: Float32Array, named: ReadonlySet<number>): Uint8Array {
  return Uint8Array.from(values, (value) => {
    if (isNoData(value)) return 0xff;
    if (named.has(value)) return value;
    const message = `the land cover holds ${String(value)}, which grid.classes does not name`;
    throw new DataError('pack.input-invalid', { field: 'grid.landcover' }, { message });
  });
}
