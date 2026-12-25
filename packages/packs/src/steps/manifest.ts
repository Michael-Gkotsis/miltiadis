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
  type DataError,
  type PackLayer,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import { gridRasters, type PackBuildConfig } from '../config.ts';
import { datacard } from '../datacard.ts';
import { packContentHash } from '../content-hash.ts';
import { ELEVATION_TILE_PX, readArchive } from '../read-archive.ts';
import { stableJson } from '../stable-json.ts';
import type { ElevationArchive } from './elevation.ts';
import type { PackFraming } from './frame.ts';
import type { BuiltGrid } from './grid.ts';
import type { ImageryArchive } from './imagery.ts';
import { IMAGERY_TILE_PX } from './imagery.ts';
import type { VectorArchive } from './pmtiles-archive.ts';
import { BUILDER_VERSION, type Validated } from './validate.ts';

/** The archives of a build. */
export interface Archives {
  readonly basemap: VectorArchive;
  readonly contours: VectorArchive | null;
  readonly elevation: ElevationArchive;
  readonly imagery: ImageryArchive | null;
  readonly grid: BuiltGrid | null;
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

async function layerOf(path: string, known: Known): Promise<PackLayer> {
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

/** The layers of the manifest, in the order basemap, contours, elevation, imagery. */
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
  const vector = (key: 'basemap' | 'contours', archive: VectorArchive): Promise<PackLayer> =>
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
  layers.push(
    await layerOf(archives.elevation.path, {
      key: 'elevation',
      encoding: 'terrarium-png',
      tileSizePx: ELEVATION_TILE_PX,
      sourceCellMm: validated.finestCellMm,
      demStepInv: config.demStepInv,
      noDataFilled: archives.elevation.noDataFilled,
      ...heights,
    }),
  );
  if (archives.imagery !== null && config.imagery !== null) {
    layers.push(
      await layerOf(archives.imagery.path, {
        key: 'imagery',
        encoding: config.imagery.format,
        tileSizePx: IMAGERY_TILE_PX,
        sourceCellMm: Math.min(...validated.pictures.map(({ cellMm }) => cellMm)),
        demStepInv: null,
        noDataFilled: false,
        ...unknown,
      }),
    );
  }
  return layers;
}

/** The sources of the manifest, in the order of the hashes of `validate`. */
function sourcesOf(config: PackBuildConfig, validated: Validated): PackManifest['sources'] {
  const inputs = [
    ...config.elevation.map((input, i) => ({
      ...input,
      id: `elevation-${String(i + 1)}`,
      role: 'elevation' as const,
    })),
    { ...config.vector, id: 'vector', role: 'vector' as const, acquiredOn: null },
    ...(config.imagery === null
      ? []
      : [{ ...config.imagery, id: 'imagery', role: 'imagery' as const, acquiredOn: null }]),
    ...gridRasters(config).map(({ key, input }) => ({
      ...input,
      id: key,
      // Classes of land cover are read from pictures, the other two are heights.
      role: key === 'landcover' ? ('imagery' as const) : ('elevation' as const),
      acquiredOn: null,
    })),
  ];
  const { verticalErrorMm = null, verticalErrorBasis = null } = config.grid ?? {};
  const isHeight = (i: number): boolean => i < config.elevation.length;
  return inputs.map(({ id, title, role, licence, attribution, acquiredOn }, i) => ({
    id,
    title,
    role,
    licence,
    attribution,
    acquiredOn,
    fileSha256: validated.fileSha256[i] ?? '',
    verticalErrorMm: isHeight(i) ? verticalErrorMm : null,
    verticalErrorBasis: isHeight(i) ? verticalErrorBasis : null,
    nativeCellMm: validated.cellsMm[i] ?? null,
  }));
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
      verticalErrorMm: layer.key === 'elevation' ? (config.grid?.verticalErrorMm ?? null) : null,
      acquiredOn: oldest(sourceIxs.map((ix) => sources[ix]?.acquiredOn ?? null)),
    })),
    surfaceClasses: config.grid?.classes ?? [],
    quantisation: 'floor(m*100+0.5)',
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
  outDir: string,
): Promise<Result<PackManifest, DataError>> {
  const layers = await layersOf(config, validated, archives);
  const sources = sourcesOf(config, validated);
  const analysisGrid = analysisGridOf(config, sources, archives.grid);
  const manifest: PackManifest = {
    kind: 'terrain-pack',
    schemaVersion: 2,
    id: config.id,
    name: config.name,
    description: config.description,
    fictional: config.fictional,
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
    attribution: [...new Set(sources.map((source) => source.attribution))]
      .filter((text) => text !== '')
      .join('; '),
    layers,
    analysisGrid,
  };
  const text = stableJson(manifest);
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
