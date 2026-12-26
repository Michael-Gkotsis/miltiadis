/**
 * Several finished packs joined into one over the ground that a planner needs (M16 plan T09, T10).
 *
 * @remarks
 * Owns: `joinPacks`: the order of the packs, what the build reads of each, the codes of the ground that several
 * name differently, and better heights that were added to them.
 * Does not own: the raster of one pack (`pack-heights.ts`), the map tiles (`join-archives.ts`), the steps of
 * the build (`../pipeline.ts`) or how the result reaches the library (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Packs that all kept their planner's files are built again from those, so that nothing is taken over twice.
 * Else the build reads the heights for calculation of each pack. On cells of the same size in the same zone they
 * are copied without a change. Others are brought onto the new cells once, and the stated error grows by what
 * that changed.
 *
 * INVARIANT: where packs overlap, the one with the finer heights counts, then the one that is given first. The
 * application gives them in the order of its map (`features/region-packs`), so that the same one counts in both,
 * but for the pack that is worked in, which lies on top there.
 *
 * SECURITY: a pack may come from another person's machine. Its manifest was parsed, its files are read through the
 * readers that check them, and kept files as `from-files/from-pack.ts` says.
 */
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  DataError,
  err,
  GeoStatus,
  gridMmFromGeodetic,
  geodeticFromGridMm,
  ok,
  PACK_ATTRIBUTION_MAX,
  packFrameOf,
  UserError,
  type PackManifest,
  type Result,
  type TerrainPatch,
} from '@miltiadis/domain';
import { BASEMAP_ZOOMS, parsePackBuildConfig, type PackBuildConfig } from '../config.ts';
import { inspectKept } from '../from-files/from-pack.ts';
import { ELLIPSOID } from '../from-files/file-facts.ts';
import { inspectFile, type Box } from '../from-files/inspect.ts';
import {
  contoursFor,
  idOf,
  makePack,
  together,
  type PackFile,
  type PackWishes,
  type SourceText,
} from '../from-files/make-pack.ts';
import type { GridKernels } from '../grid/kernels.ts';
import { builtGridKernels } from '../grid/read-layer.ts';
import { makePatch } from '../patch/make-patch.ts';
import { buildPack, type BuildContext, type JoinedParts, type PackBuild } from '../pipeline.ts';
import { BLOCK_ZOOMS } from '../steps/blocks.ts';
import { CONTOUR_ZOOMS } from '../steps/contours.ts';
import { frame, type Frame, type PackFraming } from '../steps/frame.ts';
import { BUILDINGS_ID, GRID_FOLDER, leastGridCellMm } from '../steps/grid.ts';
import { hashOfAll } from '../steps/originals.ts';
import type { PackError } from '../steps/validate.ts';
import { joinFeatures, joinPictures, type TilePack } from './join-archives.ts';
import { gridRaster, type MetreBox } from './pack-heights.ts';

/** Better heights that were added to a pack: their folder, and what it says. */
export interface JoinedPatch {
  readonly folder: string;
  readonly patch: TerrainPatch;
}

/** A pack that is joined. */
export interface JoinedPack {
  readonly folder: string;
  readonly manifest: PackManifest;
  /** In the order in which they were added. */
  readonly patches: readonly JoinedPatch[];
}

/** What the planner decides about a joined pack. */
export interface JoinWishes {
  readonly name: string;
  readonly box: Box;
  /** The date of the build, `YYYY-MM-DD`. */
  readonly builtOn: string;
  readonly packs: readonly JoinedPack[];
}

/** UNITS: metres of ground that is read beyond the new frame, so that heights at its edge have neighbours. */
const MARGIN_M = 1000;
/** Points along each edge of the new frame that are looked for in the zone of a pack. */
const EDGE_POINTS = 32;

type GridLayerKey = 'elevation' | 'surface' | 'canopy' | 'landcover';

/** A layer of the grid of a pack. */
export const gridLayer = ({ manifest }: JoinedPack, key: GridLayerKey) =>
  manifest.analysisGrid?.layers.find((layer) => layer.key === key);

/** The cell of the heights of a pack. */
export const heightCellMm = (pack: JoinedPack): number =>
  (pack.manifest.analysisGrid?.frame.cellMm ?? 0) *
  2 ** (gridLayer(pack, 'elevation')?.nativeLevel ?? 0);

/**
 * The cell that the heights of a pack are worth. With estimated buildings a grid has smaller cells than the heights
 * it was made of, and one that had no room for all cells of its files has larger ones.
 */
const worthMm = (pack: JoinedPack): number =>
  Math.max(heightCellMm(pack), pack.manifest.resolution.finestCellMm);

/** The packs in the order in which they count: finer heights first, those that are alike as they were given. */
export const inOrder = (packs: readonly JoinedPack[]): JoinedPack[] =>
  [...packs].sort((a, b) => worthMm(a) - worthMm(b));

/** Where the buildings and woods of a pack come from: a survey, one whose gaps estimates fill, or estimates alone. */
function surfaceOf({ manifest }: JoinedPack): 'surveys' | 'mixed' | 'estimated' {
  if (manifest.analysisGrid?.objects == null) return 'surveys';
  return manifest.sources.some(({ id }) => id === 'dsm') ? 'mixed' : 'estimated';
}

function refuse(code: string, message: string): Result<never, DataError> {
  return err(new DataError(code, { field: 'packs' }, { message }));
}

/** The box of `wanted` in the zone of `own`, with the margin; null when it does not lie near that zone. */
function boxIn(wanted: Frame, own: Frame): MetreBox | null {
  const [from, to] = [packFrameOf({ frame: wanted }), packFrameOf({ frame: own })];
  const [at, grid] = [new Float64Array(2), new Int32Array(2)];
  const { widthM, heightM } = wanted;
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i <= EDGE_POINTS; i += 1) {
    const [x, y] = [(widthM * i) / EDGE_POINTS, (heightM * i) / EDGE_POINTS];
    for (const [xM, yM] of [
      [x, 0],
      [x, heightM],
      [0, y],
      [widthM, y],
    ] as const) {
      const place = geodeticFromGridMm(from, Math.round(xM * 1000), Math.round(yM * 1000), at);
      if (place !== GeoStatus.Ok) return null;
      if (gridMmFromGeodetic(to, at[0] ?? 0, at[1] ?? 0, grid) !== GeoStatus.Ok) return null;
      const [eastM, northM] = [(grid[0] ?? 0) / 1000, (grid[1] ?? 0) / 1000];
      [west, east] = [Math.min(west, eastM), Math.max(east, eastM)];
      [south, north] = [Math.min(south, northM), Math.max(north, northM)];
    }
  }
  return [
    own.originEastingM + west - MARGIN_M,
    own.originNorthingM + south - MARGIN_M,
    own.originEastingM + east + MARGIN_M,
    own.originNorthingM + north + MARGIN_M,
  ];
}

type Classes = NonNullable<PackManifest['analysisGrid']>['surfaceClasses'];

/**
 * One list of the classes of the ground, and for each pack the codes that change. The first pack keeps its codes;
 * a class of the same name has one code, and a code that another class has already gets a free one.
 */
export function joinClasses(lists: readonly Classes[]): {
  readonly classes: Classes;
  readonly codes: readonly ReadonlyMap<number, number>[];
} {
  const classes: Classes[number][] = [];
  const codes = lists.map((list) => {
    const changed = new Map<number, number>();
    for (const each of list) {
      const same = classes.find(({ key }) => key === each.key);
      const isTaken = classes.some(({ code }) => code === each.code);
      let { code } = same ?? each;
      if (same === undefined) {
        if (isTaken) {
          // Codes that a later class of this list has are left to it.
          const used = new Set([...classes, ...list].map((one) => one.code));
          code = 0;
          while (used.has(code)) code += 1;
        }
        classes.push({ ...each, code });
      }
      if (code !== each.code) changed.set(each.code, code);
    }
    return changed;
  });
  return { classes: classes.sort((a, b) => a.code - b.code), codes };
}

/** What is said of the sources with the role `role`, or of those named `ids`, of `packs` together. */
function sourcesOf(
  packs: readonly JoinedPack[],
  is: (source: PackManifest['sources'][number]) => boolean,
  none: string,
): SourceText {
  const sources = packs.flatMap(({ manifest }) => manifest.sources.filter(is));
  const of = (key: keyof SourceText, most: number): string =>
    together(
      sources.map((source) => source[key]),
      most,
    );
  return {
    title: of('title', 200) || none,
    licence: of('licence', 120),
    attribution: of('attribution', PACK_ATTRIBUTION_MAX),
  };
}

const isGround = ({ id }: PackManifest['sources'][number]): boolean => id.startsWith('elevation');

/** Where the error of the heights comes from; what a planner stated, when that differs between the packs. */
function basisOf(packs: readonly JoinedPack[]): 'le90-converted' | 'declared-by-user' {
  const grounds = packs.flatMap(({ manifest }) => manifest.sources.filter(isGround));
  const isLe90 = grounds.every((source) => source.verticalErrorBasis === 'le90-converted');
  return isLe90 ? 'le90-converted' : 'declared-by-user';
}

/** Whether every pack kept its files and all count unnamed heights from the same zero. */
export function areAllKept(packs: readonly JoinedPack[]): boolean {
  const answers = packs.map(({ manifest }) =>
    manifest.originals.flatMap(({ said }) => said?.verticalDatum ?? []),
  );
  return (
    packs.every(({ manifest }) => manifest.originals.length > 0) &&
    new Set(answers.flat()).size <= 1
  );
}

/**
 * The pack from the files that all `packs` kept, or null when one of them cannot be read or the packs took different
 * heights for buildings of which only the outline is known.
 */
async function fromKeptFiles(
  wishes: JoinWishes,
  packs: readonly JoinedPack[],
  context: BuildContext,
): Promise<Result<PackBuild, PackError> | null> {
  const { workDir } = context;
  const files = new Map<string, PackFile>();
  let verticalDatum: string | null = null;
  let buildingHeights: PackWishes['buildingHeights'];
  let verticalErrorMm = 1;
  let isErrorSaid = false;
  for (const [i, { manifest, folder }] of packs.entries()) {
    const seen = join(workDir, `kept-${String(i)}`);
    mkdirSync(seen, { recursive: true });
    const { files: found, answers } = await inspectKept(manifest, folder, {
      ...context,
      workDir: seen,
    });
    if (answers.buildingHeights !== null) {
      const { typicalMm, floorMm } = answers.buildingHeights;
      buildingHeights ??= answers.buildingHeights;
      if (typicalMm !== buildingHeights.typicalMm || floorMm !== buildingHeights.floorMm) {
        return null;
      }
    }
    for (const { file, originals, source, role } of found) {
      if (file.kind === 'unusable') return null;
      // Packs cut from one area hold copies of the same files.
      const key = originals.map(({ sha256 }) => sha256).join();
      const known = files.get(key);
      // What was said of one and the same file may differ, and then neither answer counts for all.
      if (
        known !== undefined &&
        (known.role !== role || !isDeepStrictEqual(known.file.said, file.said))
      ) {
        return null;
      }
      if (known === undefined) files.set(key, { file, source, role });
    }
    verticalDatum ??= answers.verticalDatum;
    if (answers.verticalErrorMm !== null) {
      verticalErrorMm = Math.max(verticalErrorMm, answers.verticalErrorMm);
      isErrorSaid = true;
    }
  }
  if (!isErrorSaid) return null;
  return makePack(
    {
      name: wishes.name,
      box: wishes.box,
      builtOn: wishes.builtOn,
      verticalDatum: verticalDatum ?? packs[0]?.manifest.verticalDatum ?? '',
      verticalErrorMm,
      verticalErrorBasis: basisOf(packs),
      quality: packs.every(({ manifest }) => manifest.quality === 'exact') ? 'exact' : 'smaller',
      isKeepingFiles: true,
      ...(buildingHeights === undefined ? {} : { buildingHeights }),
      files: [...files.values()],
    },
    { ...context, workDir: join(workDir, 'from-files') },
  );
}

/** A raster of a pack that the build reads, and the boxes in the zone of the pack in which it has values. */
interface PackRaster {
  readonly path: string;
  readonly pack: JoinedPack;
  readonly boxes: readonly MetreBox[];
  /** For a survey whose gaps estimates fill: the same as heights above the ground of the pack. */
  readonly above?: string;
}

/** The rasters of the packs, the lowest first; those with trees and buildings by where these come from. */
type Rasters = Record<
  Exclude<GridLayerKey, 'surface'> | ReturnType<typeof surfaceOf>,
  PackRaster[]
>;

/** Writes what `packs` have in the frame of `framing`; `packs` come in the order in which they count. */
async function rastersOf(
  packs: readonly JoinedPack[],
  framing: PackFraming,
  codes: readonly ReadonlyMap<number, number>[],
  context: BuildContext,
  kernels: GridKernels,
): Promise<Result<Rasters, PackError>> {
  const { runner, workDir } = context;
  const made: Rasters = {
    elevation: [],
    surveys: [],
    mixed: [],
    estimated: [],
    canopy: [],
    landcover: [],
  };
  for (const [i, pack] of [...packs.entries()].reverse()) {
    const box = boxIn(framing.frame, pack.manifest.frame);
    const ground = gridLayer(pack, 'elevation');
    if (box === null || ground === undefined) continue;
    const grid = join(pack.folder, GRID_FOLDER);
    for (const key of ['elevation', 'surface', 'canopy', 'landcover'] as const) {
      const layer = gridLayer(pack, key);
      if (layer === undefined) continue;
      const path = join(workDir, `${key}-${String(i)}.tif`);
      // Estimates stay heights above the ground, whatever ground another pack has there.
      const kind = key === 'surface' ? surfaceOf(pack) : key;
      const isMeasured = kind === 'surveys' || kind === 'mixed';
      const source = {
        file: join(grid, isMeasured ? ground.file : layer.file),
        ...(isMeasured ? { above: join(grid, layer.file) } : {}),
        level: layer.nativeLevel,
      };
      const to = { runner, workDir, kernels };
      const isMade = await gridRaster(
        source,
        box,
        path,
        to,
        key === 'landcover' ? codes[i] : undefined,
      );
      if (!isMade.ok) return isMade;
      if (isMade.value === null) continue;
      const raster: PackRaster = { path, pack, boxes: isMade.value };
      if (kind !== 'mixed') {
        made[kind].push(raster);
        continue;
      }
      const above = join(workDir, `above-${String(i)}.tif`);
      const alone = { file: join(grid, layer.file), level: layer.nativeLevel };
      const isAlone = await gridRaster(alone, box, above, to);
      if (!isAlone.ok) return isAlone;
      made.mixed.push({ ...raster, above });
    }
  }
  return ok(made);
}

/** Brings the better heights that were added to the packs into the new one. */
async function addPatches(
  packs: readonly JoinedPack[],
  framing: PackFraming,
  context: BuildContext,
  kernels: GridKernels,
): Promise<Result<number, PackError>> {
  const { runner, workDir, outDir } = context;
  let count = 0;
  // Those of the pack that counts first are added last, and so lie on top.
  for (const { folder, patch, pack } of [...packs]
    .reverse()
    .flatMap((each) => each.patches.map((one) => ({ ...one, pack: each })))) {
    const [layer] = patch.layers;
    const box = boxIn(framing.frame, pack.manifest.frame);
    if (layer === undefined || box === null) continue;
    const path = join(workDir, 'patch.tif');
    const source = { file: join(folder, layer.file), level: layer.nativeLevel };
    const made = await gridRaster(source, box, path, { runner, workDir, kernels });
    if (!made.ok) return made;
    if (made.value === null) continue;
    const file = await inspectFile({ path, shownName: patch.name }, { runner, workDir });
    if (file.kind !== 'heights') continue;
    const patchId = `p${String(count + 1).padStart(4, '0')}`;
    const { title, licence, attribution, verticalErrorMm, verticalErrorBasis, acquiredOn } =
      patch.source;
    const added = await makePatch(
      outDir,
      {
        patchId,
        name: patch.name,
        source: { title, licence, attribution },
        acquiredOn,
        verticalDatum: patch.verticalDatum,
        verticalErrorMm: verticalErrorMm ?? layer.verticalErrorMm ?? 1,
        verticalErrorBasis:
          verticalErrorBasis === 'le90-converted' ? 'le90-converted' : 'declared-by-user',
        files: [file],
      },
      { ...context, workDir: join(workDir, 'patch'), outDir: join(outDir, 'patches', patchId) },
    );
    if (added.ok) count += 1;
    // One that only touches the margin has nothing in the new pack.
    else if (added.error.code !== 'patch.outside') return added;
  }
  return ok(count);
}

/** The rasters behind the source `id`. A survey without gaps lies over one with estimates in it. */
const layersOf = (
  { surveys, mixed, canopy, landcover }: Rasters,
  id: 'dsm' | 'canopy' | 'landcover',
): readonly PackRaster[] => ({ dsm: [...mixed, ...surveys], canopy, landcover })[id];

/** The configuration of the build from the rasters of the packs. */
function configOf(
  wishes: JoinWishes,
  packs: readonly JoinedPack[],
  framing: PackFraming,
  rasters: Rasters,
  classes: Classes,
  workDir: string,
): Result<PackBuildConfig, PackError> {
  const [minLon, minLat, maxLon, maxLat] = wishes.box;
  const nothing = join(workDir, 'nothing.geojson');
  writeFileSync(nothing, JSON.stringify({ type: 'FeatureCollection', features: [] }));
  const used = rasters.elevation.map(({ pack }) => pack);
  const finestMm = Math.min(...used.map(heightCellMm));
  const leastMm = leastGridCellMm(framing.frame);
  const isExact = used.every(({ manifest }) => manifest.quality === 'exact');
  const stacked = (id: 'dsm' | 'canopy' | 'landcover') => {
    const layers = layersOf(rasters, id);
    const top = layers.at(-1);
    if (top === undefined) return {};
    const texts = sourcesOf(
      layers.map(({ pack }) => pack),
      (source) => source.id === id,
      wishes.name,
    );
    const under = layers.slice(0, -1).map(({ path }) => path);
    return { [id]: { ...texts, path: top.path, ...(under.length > 0 ? { under } : {}) } };
  };
  const file = ({ folder }: JoinedPack, name: string): string => join(folder, name);
  const config = {
    kind: 'pack-build-config',
    schemaVersion: 1,
    id: idOf(wishes.name),
    name: wishes.name,
    description: `Joined from ${packs.map(({ manifest }) => manifest.name).join(', ')}.`.slice(
      0,
      2000,
    ),
    fictional: packs.some(({ manifest }) => manifest.fictional),
    quality: isExact ? 'exact' : 'smaller',
    builtOn: wishes.builtOn,
    extent: { minLon, minLat, maxLon, maxLat },
    utmZone: 'auto',
    elevation: rasters.elevation.map(({ path, pack }) => ({
      ...sourcesOf([pack], isGround, pack.manifest.name),
      path,
      verticalDatum: used.at(-1)?.manifest.verticalDatum ?? '',
      acquiredOn: gridLayer(pack, 'elevation')?.acquiredOn ?? null,
      // Ground that was estimated from laser points nobody sorted stays called so.
      ...(pack.manifest.sources.some((source) => isGround(source) && source.isEstimate)
        ? { isEstimate: true }
        : {}),
    })),
    vector: {
      ...sourcesOf(packs, ({ role }) => role === 'vector', 'No map features'),
      path: nothing,
      layers: {},
    },
    imagery: null,
    contours: contoursFor(finestMm),
    grid: {
      // The build puts the error of the joined heights in its place once it has measured them.
      verticalErrorMm: Math.max(
        1,
        ...used.map((pack) => gridLayer(pack, 'elevation')?.verticalErrorMm ?? 1),
      ),
      verticalErrorBasis: basisOf(used),
      ...(finestMm < leastMm ? { frameCellMm: leastMm } : {}),
      ...stacked('dsm'),
      ...stacked('canopy'),
      ...stacked('landcover'),
      classes: rasters.landcover.length > 0 ? classes : [],
    },
    licence: together(
      packs.map(({ manifest }) => manifest.licence),
      200,
    ),
    originals: {
      isKept: false,
      sets: [
        ...rasters.elevation.map(({ pack }, i) => ({
          of: `elevation-${String(i + 1)}`,
          files: [file(pack, join(GRID_FOLDER, 'elevation.tgs'))],
        })),
        {
          of: 'vector',
          files: packs.flatMap((pack) =>
            pack.manifest.layers
              .filter(({ key }) => key === 'basemap')
              .map(({ path }) => file(pack, path)),
          ),
        },
        ...(['dsm', 'canopy', 'landcover'] as const).flatMap((of) => {
          const name = `${of === 'dsm' ? 'surface' : of}.tgs`;
          const files = layersOf(rasters, of).map(({ pack }) =>
            file(pack, join(GRID_FOLDER, name)),
          );
          return files.length === 0 ? [] : [{ of, files }];
        }),
      ],
    },
  };
  return parsePackBuildConfig(JSON.stringify(config), workDir);
}

/** The one that all of `values` are, or null. */
const same = (values: readonly (number | null)[]): number | null =>
  values.every((value) => value === values[0]) ? (values[0] ?? null) : null;

/**
 * What the used `packs` say of the buildings and woods that nobody measured; null when none has any. The counts are
 * those of the whole packs: a building at a border may be in two of them, and one outside the new area counts too.
 */
function estimatesOf(
  packs: readonly JoinedPack[],
  { surveys, mixed, estimated }: Rasters,
): JoinedParts['estimates'] {
  const having = packs.filter(({ manifest }) => manifest.analysisGrid?.objects != null);
  const all = having.flatMap(({ manifest }) => manifest.analysisGrid?.objects ?? []);
  if (all.length === 0) return null;
  const sum = (key: 'withHeight' | 'withFloors' | 'withTypical'): number =>
    all.reduce((total, objects) => total + objects[key], 0);
  const isBuildings = ({ id }: PackManifest['sources'][number]): boolean => id === BUILDINGS_ID;
  const outlines = packs.flatMap(({ manifest }) => manifest.sources.filter(isBuildings));
  const pathOf = ({ path }: PackRaster): string => path;
  return {
    surveys: surveys.map(pathOf),
    mixed: mixed.map(({ above, path }) => above ?? path),
    above: estimated.map(pathOf),
    cellMm: Math.min(...having.map(heightCellMm)),
    objects: {
      withHeight: sum('withHeight'),
      withFloors: sum('withFloors'),
      withTypical: sum('withTypical'),
      floorMm: same(all.map(({ floorMm }) => floorMm)),
      typicalMm: same(all.map(({ typicalMm }) => typicalMm)),
    },
    outlines:
      outlines.length === 0
        ? null
        : {
            ...sourcesOf(packs, isBuildings, 'Buildings'),
            fileSha256: hashOfAll(outlines.map(({ fileSha256 }) => fileSha256)),
            fileCount: outlines.reduce((total, { fileCount }) => total + fileCount, 0),
          },
  };
}

/** The tiles of `pack` as if its frame were `box`. */
const framedBy = (
  { folder, manifest }: JoinedPack,
  [west, south, east, north]: MetreBox,
): TilePack => {
  const [originEastingM, originNorthingM] = [Math.floor(west), Math.floor(south)];
  return {
    folder,
    manifest: {
      layers: manifest.layers,
      frame: {
        utmZone: manifest.frame.utmZone,
        hemisphere: manifest.frame.hemisphere,
        originEastingM,
        originNorthingM,
        widthM: Math.ceil(east) - originEastingM,
        heightM: Math.ceil(north) - originNorthingM,
      },
    },
  };
};

/** Builds the joined pack from what the packs hold. */
async function fromPacks(
  wishes: JoinWishes,
  packs: readonly JoinedPack[],
  framing: PackFraming,
  context: BuildContext,
  kernels: GridKernels,
): Promise<Result<PackBuild, PackError>> {
  const { runner, workDir, outDir } = context;
  const { classes, codes } = joinClasses(
    packs.map(({ manifest }) => manifest.analysisGrid?.surfaceClasses ?? []),
  );
  const rasters = await rastersOf(packs, framing, codes, context, kernels);
  if (!rasters.ok) return rasters;
  if (rasters.value.elevation.length === 0) {
    return refuse('pack.input-invalid', 'no pack has heights in the area');
  }
  const config = configOf(wishes, packs, framing, rasters.value, classes, workDir);
  if (!config.ok) return config;
  const used = rasters.value.elevation.map(({ pack }) => pack);
  // A measured surface raises the ground of the map in 3D, and blocks on it would show each house twice. So blocks
  // are left out where a survey has heights, which may be a corner of its pack. A pack without either hides
  // nothing of what another one estimates there. The rasters come with the lowest first, the tiles with the highest.
  const { surveys, mixed, estimated } = rasters.value;
  const withObjects = [
    ...surveys.flatMap(({ pack, boxes }) => boxes.map((box) => framedBy(pack, box))),
    ...[...estimated, ...mixed].reverse().map(({ pack }) => pack),
  ];
  return buildPack(config.value, {
    ...context,
    workDir: join(workDir, 'steps'),
    joined: {
      errorsMm: used.map((pack) => gridLayer(pack, 'elevation')?.verticalErrorMm ?? 0),
      finestCellMm: Math.min(...used.map(worthMm)),
      estimates: estimatesOf(used, rasters.value),
      async map(made, outline, hasEstimates) {
        // The outline is read while the archive is written, so it makes room first.
        const outlineOnly = join(workDir, 'outline.pmtiles');
        copyFileSync(outline.path, outlineOnly);
        const roads = { key: 'basemap', zooms: BASEMAP_ZOOMS } as const;
        const basemap = await joinFeatures(packs, made, roads, outlineOnly, outline.path);
        const lines = { key: 'contours', zooms: CONTOUR_ZOOMS } as const;
        const to = join(outDir, 'contours.pmtiles');
        const contours = await joinFeatures(packs, made, lines, null, to);
        const standing = { key: 'objects', zooms: BLOCK_ZOOMS } as const;
        const file = join(outDir, 'objects.pmtiles');
        const objects = hasEstimates
          ? await joinFeatures(withObjects, made, standing, null, file)
          : null;
        const isExact = config.value.quality === 'exact';
        const photo = join(outDir, 'imagery.pmtiles');
        const pictures = await joinPictures(packs, made, isExact, photo, runner, workDir);
        if (!pictures.ok) return pictures;
        const withPhoto = packs.filter(({ manifest }) =>
          manifest.layers.some(({ key }) => key === 'imagery'),
        );
        const hashes = withPhoto.flatMap(({ manifest }) =>
          manifest.layers
            .filter(({ key }) => key === 'imagery')
            .map(({ fileSha256 }) => fileSha256),
        );
        return ok({
          // The outline of the new pack is in it, so it is never empty.
          basemap: basemap ?? outline,
          contours,
          objects,
          joinedPictures: pictures.value && {
            ...pictures.value,
            source: {
              ...sourcesOf(withPhoto, ({ id }) => id === 'imagery', 'Photo'),
              fileSha256: hashOfAll(hashes),
              fileCount: hashes.length,
            },
          },
        });
      },
    },
  });
}

/**
 * Joins `wishes.packs` into a new pack in `context.outDir`.
 *
 * @returns What was built. After a failure or a cancel nothing is left of the pack; the caller removes
 *   `context.workDir`.
 */
export async function joinPacks(
  wishes: JoinWishes,
  context: BuildContext,
): Promise<Result<PackBuild, PackError>> {
  const { workDir, outDir } = context;
  const packs = inOrder(wishes.packs);
  const datums = new Set(packs.map(({ manifest }) => manifest.verticalDatum));
  if (datums.has(ELLIPSOID) && datums.size > 1) {
    return refuse(
      'pack.datums-apart',
      'some packs count heights from the ellipsoid, others from the sea',
    );
  }
  const [minLon, minLat, maxLon, maxLat] = wishes.box;
  const framing = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: 'auto' });
  if (!framing.ok) return framing;
  mkdirSync(workDir, { recursive: true });
  context.onStep?.('gather');
  let isWhole = false;
  try {
    const kernels = await builtGridKernels(context.kernelsFile);
    const joinedFrom = packs.map(({ manifest: { id, name, contentHash } }) => ({
      id,
      name,
      contentHash,
    }));
    const from: BuildContext = { ...context, origin: { joinedFrom } };
    const kept = areAllKept(packs) ? await fromKeptFiles(wishes, packs, from) : null;
    const built = kept ?? (await fromPacks(wishes, packs, framing.value, from, kernels));
    if (!built.ok) return built;
    const patched = await addPatches(packs, framing.value, context, kernels);
    if (!patched.ok) return patched;
    isWhole = true;
    return built;
  } catch (error) {
    if (error instanceof DataError) return err(error);
    if (error instanceof Error && 'code' in error && error.code === 'ENOSPC') {
      return err(new UserError('pack.no-space', { message: 'the disk is full', cause: error }));
    }
    throw error;
  } finally {
    if (!isWhole) rmSync(outDir, { recursive: true, force: true });
  }
}
