/**
 * Steps `hash`, `manifest` and `datacard`: every archive read back and hashed, then the data card, the
 * licence notices, the build report and, last, `manifest.json` (M1 plan 3.1, 3.3, 4.9).
 *
 * @remarks
 * Owns: the manifest of a build and the other text files of the pack folder.
 * Does not own: the archives (the steps before), reading them back (`../read-archive.ts`) or the data
 * card's text (`../datacard.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The manifest is written last: a folder without one is an unfinished build.
 *
 * DETERMINISM: canonical text with sorted keys, no time and no path; `build-report.json` holds the
 * timings and is under no hash. Test: `../fixture-pack.golden.test.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  err,
  frameHashOf,
  ok,
  parsePackManifest,
  storedPackManifest,
  type DataError,
  type PackLayer,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import { gridRasters, outlinesOf, sourceIds, type PackBuildConfig } from '../config.ts';
import { datacard } from '../datacard.ts';
import { packContentHash } from '../content-hash.ts';
import { ELEVATION_TILE_PX, readArchive } from '../read-archive.ts';
import { stableJson } from '../stable-json.ts';
import type { ElevationArchive, HeightArchives } from './elevation.ts';
import type { PackFraming } from './frame.ts';
import { BUILDINGS_ID, type BuiltGrid } from './grid.ts';
import type { ImageryArchive } from './imagery.ts';
import { TILE_PX, type ImageryFormat } from '../raster/tile-archive.ts';
import type { Originals } from './originals.ts';
import type { VectorArchive } from './pmtiles-archive.ts';
import { BUILDER_VERSION, type Validated } from './validate.ts';

/** What is said of a source that comes from joined packs and not from the configuration. */
export type JoinedSource = Pick<
  PackManifest['sources'][number],
  'title' | 'licence' | 'attribution' | 'fileSha256' | 'fileCount'
>;

/** An archive of photos that was put together from those of other packs, with their source. */
export interface JoinedImagery {
  readonly path: string;
  readonly format: ImageryFormat;
  readonly sourceCellMm: number | null;
  readonly source: JoinedSource;
}

/** Other packs that a pack goes back to, or the large area that it is a part of. */
export type PackOrigin = Partial<Pick<PackManifest, 'joinedFrom' | 'area'>>;

/** The archives of a build. */
export interface Archives {
  readonly basemap: VectorArchive;
  readonly contours: VectorArchive | null;
  readonly elevation: HeightArchives;
  readonly imagery: ImageryArchive | null;
  /** The photos of joined packs, which the configuration knows nothing of. */
  readonly joinedPictures: JoinedImagery | null;
  /** The outlines behind the estimated buildings of joined packs. */
  readonly joinedBuildings: JoinedSource | null;
  readonly objects: VectorArchive | null;
  readonly grid: BuiltGrid | null;
  readonly originals: Originals | null;
}

/** `gridFrameOf` takes its cell from the ladder, which the type of a frame does not say. */
type GridFrameOfManifest = NonNullable<PackManifest['analysisGrid']>['frame'];

/** What one step took, for `build-report.json`. */
export interface StepTime {
  readonly name: string;
  readonly ms: number;
}

/** What the archive itself does not say about a layer. */
type Known = Pick<
  PackLayer,
  | 'key'
  | 'encoding'
  | 'tileSizePx'
  | 'sourceCellMm'
  | 'demStepInv'
  | 'noDataFilled'
  | 'verticalErrorMm'
  | 'acquiredOn'
>;

/** What the manifest says of the archive at `path`, which is read whole. */
export async function layerOf(path: string, known: Known): Promise<PackLayer> {
  const facts = await readArchive(path, known.key);
  return {
    ...known,
    format: 'pmtiles',
    path: basename(path),
    bytes: facts.bytes,
    fileSha256: facts.fileSha256,
    contentHash: facts.contentHash,
    minZoom: facts.header.minZoom,
    maxZoom: facts.header.maxZoom,
    tileCount: facts.tileCount,
    vectorLayers: [...facts.vectorLayers],
  };
}

/** The oldest of `dates`, or null when one is not known. */
const oldest = (dates: readonly (string | null)[]): string | null =>
  dates.includes(null) ? null : ([...dates].sort()[0] ?? null);

/** The layers of the manifest, in the order basemap, contours, elevation, surface, imagery, objects. */
async function layersOf(
  config: PackBuildConfig,
  validated: Validated,
  archives: Archives,
): Promise<PackLayer[]> {
  // Contours and display elevation are made of the same heights as the grid.
  const heights = {
    verticalErrorMm: config.grid?.verticalErrorMm ?? null,
    acquiredOn: oldest(config.elevation.map((input) => input.acquiredOn)),
  };
  const unknown = { verticalErrorMm: null, acquiredOn: null };
  const vector = (
    key: 'basemap' | 'contours' | 'objects',
    archive: VectorArchive,
  ): Promise<PackLayer> =>
    layerOf(archive.path, {
      key,
      encoding: 'mvt',
      tileSizePx: null,
      sourceCellMm: null,
      demStepInv: null,
      noDataFilled: false,
      ...(key === 'contours' ? heights : unknown),
    });
  const layers = [await vector('basemap', archives.basemap)];
  if (archives.contours !== null) layers.push(await vector('contours', archives.contours));
  const ofHeights = (
    key: 'elevation' | 'surface',
    archive: ElevationArchive,
    known: typeof heights,
  ): Promise<PackLayer> =>
    layerOf(archive.path, {
      key,
      encoding: 'terrarium-png',
      tileSizePx: ELEVATION_TILE_PX,
      sourceCellMm: validated.finestCellMm,
      demStepInv: config.demStepInv,
      noDataFilled: archive.noDataFilled,
      ...known,
    });
  const { ground, surface } = archives.elevation;
  layers.push(await ofHeights('elevation', ground, heights));
  if (surface !== null) {
    layers.push(await ofHeights('surface', surface, { ...heights, acquiredOn: null }));
  }
  if (archives.imagery !== null && config.imagery !== null) {
    layers.push(
      await layerOf(archives.imagery.path, {
        key: 'imagery',
        encoding: config.imagery.format,
        tileSizePx: TILE_PX,
        sourceCellMm: Math.min(...validated.pictures.map(({ cellMm }) => cellMm)),
        demStepInv: null,
        noDataFilled: false,
        ...unknown,
      }),
    );
  }
  if (archives.joinedPictures !== null) {
    const { path, format, sourceCellMm } = archives.joinedPictures;
    layers.push(
      await layerOf(path, {
        key: 'imagery',
        encoding: format,
        tileSizePx: TILE_PX,
        sourceCellMm,
        demStepInv: null,
        noDataFilled: false,
        ...unknown,
      }),
    );
  }
  if (archives.objects !== null) layers.push(await vector('objects', archives.objects));
  return layers;
}

/** The planner's own files behind the source `id`, when the build was told of them. */
function filesOf(
  originals: Originals | null,
  id: string | undefined,
): Pick<PackManifest['sources'][number], 'fileSha256' | 'fileCount'> | undefined {
  const own = originals?.sources.find(({ of }) => of === id);
  return own && { fileSha256: own.fileSha256, fileCount: own.fileCount };
}

/** The sources of the manifest, in the order of the hashes of `validate`. */
function sourcesOf(
  config: PackBuildConfig,
  validated: Validated,
  { grid, originals, joinedPictures, joinedBuildings }: Archives,
): PackManifest['sources'] {
  // Beside a survey without gaps no outline gave a height.
  const outlines = grid?.objects == null ? null : outlinesOf(config);
  const inputs = [
    ...config.elevation.map((input) => ({ ...input, role: 'elevation' as const })),
    { ...config.vector, role: 'vector' as const, acquiredOn: null },
    ...(config.imagery === null
      ? []
      : [{ ...config.imagery, role: 'imagery' as const, acquiredOn: null }]),
    ...gridRasters(config).map(({ key, input }) => ({
      ...input,
      // Classes of land cover are read from pictures, the other two are heights.
      role: key === 'landcover' ? ('imagery' as const) : ('elevation' as const),
      acquiredOn: null,
    })),
    ...(outlines === null ? [] : [{ ...outlines, role: 'vector' as const, acquiredOn: null }]),
  ];
  const { verticalErrorMm = null, verticalErrorBasis = null } = config.grid ?? {};
  const ids = sourceIds(config);
  // The error is stated for all heights of the build: without one of the surface, no sight line has a margin.
  const isHeight = (i: number): boolean => i < config.elevation.length || ids[i] === 'dsm';
  const made: PackManifest['sources'] = inputs.map(
    ({ title, role, licence, attribution, acquiredOn }, i) => ({
      id: ids[i] ?? '',
      title,
      role,
      licence,
      attribution,
      acquiredOn,
      fileSha256: validated.fileSha256[i] ?? '',
      fileCount: 1,
      ...filesOf(originals, ids[i]),
      verticalErrorMm: isHeight(i) ? verticalErrorMm : null,
      verticalErrorBasis: isHeight(i) ? verticalErrorBasis : null,
      nativeCellMm: validated.cellsMm[i] ?? null,
      difference: grid?.differences[i] ?? null,
      // Trees and buildings that nobody surveyed: their heights come from pictures, or from a rule.
      isEstimate: grid?.objects != null && (ids[i] === 'canopy' || ids[i] === BUILDINGS_ID),
    }),
  );
  const unmeasured = {
    acquiredOn: null,
    verticalErrorMm: null,
    verticalErrorBasis: null,
    difference: null,
  };
  // After the others, whose positions the layers of the grid name; the buildings first, as `grid.ts` says.
  if (joinedBuildings !== null) {
    made.push({
      id: BUILDINGS_ID,
      ...joinedBuildings,
      role: 'vector',
      ...unmeasured,
      nativeCellMm: null,
      isEstimate: true,
    });
  }
  if (joinedPictures !== null) {
    const { source, sourceCellMm } = joinedPictures;
    made.push({
      id: 'imagery',
      ...source,
      role: 'imagery',
      ...unmeasured,
      nativeCellMm: sourceCellMm,
      isEstimate: false,
    });
  }
  return made;
}

/** The analysis grid as the manifest holds it. */
function analysisGridOf(
  config: PackBuildConfig,
  sources: PackManifest['sources'],
  built: BuiltGrid | null,
): PackManifest['analysisGrid'] {
  if (built === null) return null;
  return {
    frame: { ...built.frame, frameHash: frameHashOf(built.frame) } as GridFrameOfManifest,
    layers: built.layers.map(({ path, sourceIxs, ...layer }) => ({
      ...layer,
      format: 'gridstore',
      file: basename(path) as `${typeof layer.key}.tgs`,
      sourceIxs: [...sourceIxs],
      verticalErrorMm:
        layer.key === 'elevation' || (layer.key === 'surface' && config.grid?.dsm != null)
          ? (config.grid?.verticalErrorMm ?? null)
          : null,
      acquiredOn: oldest(sourceIxs.map((ix) => sources[ix]?.acquiredOn ?? null)),
    })),
    surfaceClasses: config.grid?.classes ?? [],
    quantisation: 'floor(m*100+0.5)',
    objects: built.objects,
  };
}

/**
 * Writes the text files of the pack into `outDir`, the manifest last.
 *
 * @returns The manifest as written; `pack.invalid` for one that the application would refuse.
 */
export async function writeManifest(
  config: PackBuildConfig,
  validated: Validated,
  framing: PackFraming,
  magnetic: PackManifest['magnetic'],
  archives: Archives,
  times: readonly StepTime[],
  origin: PackOrigin,
  outDir: string,
): Promise<Result<PackManifest, DataError>> {
  const layers = await layersOf(config, validated, archives);
  const sources = sourcesOf(config, validated, archives);
  const analysisGrid = analysisGridOf(config, sources, archives.grid);
  const manifest: PackManifest = {
    kind: 'terrain-pack',
    schemaVersion: 4,
    id: config.id,
    name: config.name,
    description: config.description,
    fictional: config.fictional,
    quality: config.quality ?? 'smaller',
    contentHash: packContentHash(framing.frame, layers, analysisGrid),
    inputsHash: validated.inputsHash,
    builtOn: config.builtOn,
    builder: { version: BUILDER_VERSION, ...validated.versions },
    frame: framing.frame,
    extentE7: framing.extentE7,
    grid: framing.grid,
    magnetic,
    resolution: { finestCellMm: validated.finestCellMm },
    verticalDatum: config.elevation[0]?.verticalDatum ?? '',
    sources,
    licence: config.licence,
    // Sources of joined packs name several parties each, and most of them again and again.
    attribution: [...new Set(sources.flatMap((source) => source.attribution.split('; ')))]
      .filter((text) => text !== '')
      .join('; '),
    layers,
    analysisGrid,
    originals: (archives.originals?.kept ?? []).map(({ of, ...file }) => ({
      ...file,
      sourceIx: sources.findIndex(({ id }) => id === of),
    })),
    joinedFrom: origin.joinedFrom ?? [],
    area: origin.area ?? null,
  };
  const text = stableJson(storedPackManifest(manifest));
  // The same door as the application's, so a pack that is built can be opened.
  const checked = parsePackManifest(new TextEncoder().encode(text));
  if (!checked.ok) return err(checked.error);

  writeFileSync(join(outDir, 'datacard.md'), datacard(manifest));
  mkdirSync(join(outDir, 'licences'), { recursive: true });
  for (const { id, title, licence, attribution } of sources) {
    const notice = `Source: ${title}\nLicence: ${licence}\nAttribution: ${attribution}\n`;
    writeFileSync(join(outDir, 'licences', `${id}.txt`), notice);
  }
  const report = {
    kind: 'pack-build-report',
    schemaVersion: 1,
    builder: manifest.builder,
    inputsHash: manifest.inputsHash,
    contentHash: manifest.contentHash,
    inputs: sources.map(({ id, fileSha256 }) => ({ id, fileSha256 })),
    steps: times,
  };
  writeFileSync(join(outDir, 'build-report.json'), stableJson(report));
  writeFileSync(join(outDir, 'manifest.json'), text);
  return ok(checked.value);
}
