/**
 * What a pack that is joined from others would be, before it is built, and a shaded picture of their ground
 * (M16 plan T11).
 *
 * @remarks
 * Owns: `estimateJoin`, how the heights come into the new pack, their stated error and the rough size and time;
 * `pictureOfPacks`.
 * Does not own: joining (`join-packs.ts`), the shading (`../from-files/preview.ts`) or the free space.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { join } from 'node:path';
import { ok, type GridFrame, type PackManifest, type Result } from '@miltiadis/domain';
import { shareIn, type PackCost } from '../from-files/estimate.ts';
import { inspectFile, type Box, type HeightsFile } from '../from-files/inspect.ts';
import { previewHeights, type Preview } from '../from-files/preview.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { builtGridKernels } from '../grid/read-layer.ts';
import { frame } from '../steps/frame.ts';
import { GRID_FOLDER, leastGridCellMm } from '../steps/grid.ts';
import type { PackError } from '../steps/validate.ts';
import { areAllKept, gridLayer, heightCellMm, type JoinedPack } from './join-packs.ts';
import { gridRaster } from './pack-heights.ts';

/** What is known of a joined pack before it is built. */
export interface JoinEstimate extends PackCost {
  readonly utmZone: number;
  readonly widthM: number;
  readonly heightM: number;
  /**
   * How the heights come into it: each cell copied, brought onto new cells once, or made again from the files
   * that every pack kept.
   */
  readonly heights: 'copied' | 'converted' | 'from-files';
  /** The largest that a pack states. What converting changes is added when the pack is built. */
  readonly verticalErrorMm: number;
  /** The packs that have ground in the area, by their place in the list. */
  readonly used: readonly number[];
}

/**
 * Measured on two and on four packs of some 45 km (M16 T09, T10): bytes and seconds for each cell of the new
 * pack, half as long again for a slower computer. Copying map tiles takes time by their bytes.
 */
const CELL = { workBytes: 12, seconds: 2.7e-6 } as const;
const TILE_BYTE_SECONDS = 2e-7;
const START_SECONDS = 6;

const boxOf = ({ extentE7 }: PackManifest): Box => [
  extentE7.minLonE7 / 1e7,
  extentE7.minLatE7 / 1e7,
  extentE7.maxLonE7 / 1e7,
  extentE7.maxLatE7 / 1e7,
];

/** Whether the cells of `own` are cells of a pack in `zone` too. */
const isOnLattice = (own: GridFrame, zone: Pick<GridFrame, 'utmZone' | 'hemisphere'>): boolean =>
  own.utmZone === zone.utmZone && own.hemisphere === zone.hemisphere;

/** The estimate for `packs` joined over `area`; null when no pack can have it or none has heights there. */
export function estimateJoin(packs: readonly JoinedPack[], area: Box): JoinEstimate | null {
  const [minLon, minLat, maxLon, maxLat] = area;
  const framing = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: 'auto' });
  if (!framing.ok) return null;
  const { widthM, heightM, utmZone, hemisphere } = framing.value.frame;
  const shares = packs.flatMap((pack, index) => {
    const share = shareIn(boxOf(pack.manifest), area);
    return share === 0 || gridLayer(pack, 'elevation') === undefined
      ? []
      : [{ pack, index, share }];
  });
  if (shares.length === 0) return null;
  const used = shares.map(({ pack }) => pack);
  const finestMm = Math.min(...used.map(heightCellMm));
  const leastMm = leastGridCellMm(framing.value.frame);
  const cells = (widthM * heightM * 1e6) / Math.max(finestMm, leastMm) ** 2;
  const isKept = areAllKept(used);
  // A new pack that is too large for cells of this size averages them.
  const hasRoom = finestMm >= leastMm;
  const isCopied = used.every((pack) => {
    const grid = pack.manifest.analysisGrid;
    return (
      hasRoom &&
      grid !== null &&
      heightCellMm(pack) === finestMm &&
      isOnLattice(grid.frame, { utmZone, hemisphere })
    );
  });
  const amount = (of: (manifest: PackManifest) => readonly { readonly bytes: number }[]): number =>
    shares.reduce(
      (sum, { pack, share }) =>
        sum + share * of(pack.manifest).reduce((total, { bytes }) => total + bytes, 0),
      0,
    );
  const tileBytes = amount(({ layers }) => layers);
  const gridBytes = amount(({ analysisGrid }) => analysisGrid?.layers ?? []);
  // Files go into the new pack whole.
  const originalBytes = isKept
    ? used.reduce(
        (sum, { manifest }) => sum + manifest.originals.reduce((all, { bytes }) => all + bytes, 0),
        0,
      )
    : 0;
  const packBytes = Math.round(1_000_000 + tileBytes + gridBytes + originalBytes);
  return {
    utmZone,
    widthM,
    heightM,
    packBytes,
    workBytes: packBytes + Math.round(cells * CELL.workBytes + tileBytes),
    seconds: Math.round(START_SECONDS + cells * CELL.seconds + tileBytes * TILE_BYTE_SECONDS),
    heights: isKept ? 'from-files' : isCopied ? 'copied' : 'converted',
    verticalErrorMm: Math.max(
      ...used.map((pack) => gridLayer(pack, 'elevation')?.verticalErrorMm ?? 0),
    ),
    used: shares.map(({ index }) => index),
  };
}

/** The ground of `packs` in `box` as a shaded picture of `width` pixels. It reads coarse levels of their grids. */
export async function pictureOfPacks(
  packs: readonly JoinedPack[],
  box: Box,
  width: number,
  {
    runner,
    workDir,
    kernelsFile,
  }: { readonly runner: GdalRunner; readonly workDir: string; readonly kernelsFile?: string },
): Promise<Result<Preview, PackError>> {
  const [minLon, minLat, maxLon, maxLat] = box;
  const kernels = await builtGridKernels(kernelsFile);
  const pixelMm =
    ((maxLon - minLon) * 111_320_000 * Math.cos(((minLat + maxLat) * Math.PI) / 360)) / width;
  const files: HeightsFile[] = [];
  for (const [i, pack] of packs.entries()) {
    const grid = pack.manifest.analysisGrid;
    const layer = gridLayer(pack, 'elevation');
    if (grid === null || layer === undefined || shareIn(boxOf(pack.manifest), box) === 0) continue;
    let level = layer.nativeLevel;
    while (level + 1 < grid.frame.levelCount && grid.frame.cellMm * 2 ** (level + 1) <= pixelMm) {
      level += 1;
    }
    const path = join(workDir, `pack-${String(i)}.tif`);
    const to = { runner, workDir, kernels };
    const source = { file: join(pack.folder, GRID_FOLDER, layer.file), level };
    const whole = [-Infinity, -Infinity, Infinity, Infinity] as const;
    const made = await gridRaster(source, whole, path, to);
    if (!made.ok) return made;
    if (made.value === null) continue;
    const file = await inspectFile({ path, shownName: pack.manifest.name }, { runner, workDir });
    if (file.kind === 'heights') files.push(file);
  }
  if (files.length > 0) return previewHeights(files, box, width, { runner, workDir });
  return ok({ width: 0, height: 0, rgba: new Uint8Array(0) });
}
