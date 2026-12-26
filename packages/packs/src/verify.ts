/**
 * `pack verify`: a pack folder read back as a stranger would, every tile read and every hash computed
 * again (M1 plan 4.9, 7.x).
 *
 * @remarks
 * Owns: what must hold between a manifest and the files beside it, and the warning about large tiles.
 * Does not own: the rules of the manifest itself (`parsePackManifest`) or reading an archive
 * (`read-archive.ts`). The inputs hash cannot be computed again without the inputs.
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: a pack comes from another person's machine. The manifest is size-limited and strictly
 * parsed, so every file it names lies in the pack folder by name; a damaged archive is a finding, not a
 * crash.
 */
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  PACK_MANIFEST_MAX_BYTES,
  parseOverviewManifest,
  parsePackManifest,
  type GridLayer,
  type OverviewManifest,
  type PackLayer,
  type PackManifest,
} from '@miltiadis/domain';
import { overviewContentHash, packContentHash } from './content-hash.ts';
import { gridLayerFacts } from './grid/read-layer.ts';
import { readArchive, type ArchiveFacts } from './read-archive.ts';
import { GRID_FOLDER } from './steps/grid.ts';
import { hashFile } from './steps/originals.ts';

/** A tile above this size is slow to draw (M1 plan 13.1, risk 3). */
export const LARGE_TILE_BYTES = 500_000;

/** What a verification found. */
export interface Verification {
  /** Each thing that is wrong, naming the layer and the field. */
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
  /** The manifest, when it could be read. */
  readonly manifest: PackManifest | OverviewManifest | null;
}

/** The manifest of a pack folder, or why there is none. */
export function readManifestOf(folder: string): PackManifest | string {
  const file = join(folder, 'manifest.json');
  if (!existsSync(file)) return 'manifest.json: not there';
  if (statSync(file).size > PACK_MANIFEST_MAX_BYTES) return 'manifest.json: too large';
  const parsed = parsePackManifest(readFileSync(file));
  if (parsed.ok) return parsed.value;
  const { code, field, data } = parsed.error;
  const reason = typeof data['reason'] === 'string' ? data['reason'] : '';
  return `manifest.json: ${code} ${reason} ${field ?? ''}`.trim();
}

/** The manifest of an overview pack; null for any other folder, which `readManifestOf` then speaks of. */
function overviewOf(folder: string): OverviewManifest | null {
  const file = join(folder, 'manifest.json');
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? Infinity;
  if (size > PACK_MANIFEST_MAX_BYTES) return null;
  const parsed = parseOverviewManifest(readFileSync(file));
  return parsed?.ok === true ? parsed.value : null;
}

/** The tile type of each encoding in the PMTiles header (specification section 3.1). */
const TILE_TYPES: Readonly<Record<PackLayer['encoding'], number>> = {
  mvt: 1,
  'terrarium-png': 2,
  png: 2,
  jpeg: 3,
  webp: 4,
};

/** The fields of a layer that its archive contradicts. */
function differences(layer: PackLayer, facts: ArchiveFacts): string[] {
  const { header } = facts;
  const pairs: [string, unknown, unknown][] = [
    ['bytes', layer.bytes, facts.bytes],
    ['fileSha256', layer.fileSha256, facts.fileSha256],
    ['contentHash', layer.contentHash, facts.contentHash],
    ['minZoom', layer.minZoom, header.minZoom],
    ['maxZoom', layer.maxZoom, header.maxZoom],
    ['tileCount', layer.tileCount, facts.tileCount],
    ['encoding', TILE_TYPES[layer.encoding], header.tileType],
    ['vectorLayers', layer.vectorLayers.join(), facts.vectorLayers.join()],
    ['header tile count', header.numAddressedTiles, facts.tileCount],
  ];
  return pairs.filter(([, listed, found]) => listed !== found).map(([field]) => field);
}

/** Reads the archives of `layers`: what is wrong with them, and the layers with the hashes that were found. */
async function verifyArchives<L extends PackLayer>(
  folder: string,
  layers: readonly L[],
): Promise<{ hashed: L[]; problems: string[]; warnings: string[] }> {
  const problems: string[] = [];
  const warnings: string[] = [];
  const hashed: L[] = [];
  for (const layer of layers) {
    const path = join(folder, layer.path);
    if (!existsSync(path)) {
      problems.push(`${layer.key}: ${layer.path} is not there`);
      continue;
    }
    let facts: ArchiveFacts;
    try {
      facts = await readArchive(path, layer.key);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      problems.push(`${layer.key}: ${layer.path} cannot be read: ${why}`);
      continue;
    }
    for (const field of differences(layer, facts)) {
      problems.push(`${layer.key}: ${field} is not what the manifest says`);
    }
    hashed.push({ ...layer, contentHash: facts.contentHash });
    if (facts.largestTileBytes > LARGE_TILE_BYTES) {
      warnings.push(`${layer.key}: a tile of ${String(facts.largestTileBytes)} bytes`);
    }
  }
  return { hashed, problems, warnings };
}

/** Reads one file of the analysis grid; returns its content hash, or null when it cannot be read. */
async function verifyGridLayer(
  folder: string,
  frameHash: string,
  layer: GridLayer,
  problems: string[],
  kernelsFile: string | undefined,
): Promise<string | null> {
  const name = `${GRID_FOLDER}/${layer.file}`;
  const at = `grid ${layer.key}`;
  const path = join(folder, GRID_FOLDER, layer.file);
  if (!existsSync(path)) {
    problems.push(`${at}: ${name} is not there`);
    return null;
  }
  try {
    const facts = await gridLayerFacts(path, kernelsFile);
    const pairs: [string, unknown, unknown][] = [
      ['key', layer.key, facts.key],
      ['bytes', layer.bytes, facts.bytes],
      ['frameHash', frameHash, facts.frameHash],
      ['nativeLevel', layer.nativeLevel, facts.nativeLevel],
      ['planes', [...layer.planes].sort().join(), facts.planes.join()],
      ['contentHash', layer.contentHash, facts.contentHash],
    ];
    for (const [field, listed, found] of pairs) {
      if (listed !== found) problems.push(`${at}: ${field} is not what the manifest says`);
    }
    for (const fault of facts.faults) problems.push(`${at}: ${fault}`);
    return facts.contentHash;
  } catch (error) {
    if (!(error instanceof DataError)) throw error;
    problems.push(`${at}: ${name} cannot be read: ${error.code} ${error.field ?? ''}`.trim());
    return null;
  }
}

/** The kept files that are not there or are not the ones that the manifest lists. */
async function verifyOriginals(
  folder: string,
  originals: PackManifest['originals'],
): Promise<string[]> {
  const problems: string[] = [];
  for (const { path, bytes, sha256 } of originals) {
    const file = join(folder, path);
    // SECURITY: a link could lead out of the pack.
    const found = lstatSync(file, { throwIfNoEntry: false });
    if (found?.isFile() !== true) problems.push(`originals: ${path} is not there`);
    else if (found.size !== bytes || (await hashFile(file)) !== sha256) {
      problems.push(`originals: ${path} is not the file that the manifest lists`);
    }
  }
  return problems;
}

/**
 * Reads the pack in `folder`, every tile of it.
 *
 * @param folder - The `.tpack` folder.
 * @param kernelsFile - The kernel module; that of the repository when left out.
 */
export async function verifyPack(folder: string, kernelsFile?: string): Promise<Verification> {
  const overview = overviewOf(folder);
  if (overview !== null) {
    const { hashed, problems, warnings } = await verifyArchives(folder, overview.layers);
    const { extentE7, contentHash } = overview;
    if (overviewContentHash({ extentE7, layers: hashed }) !== contentHash) {
      problems.push('pack: contentHash is not that of its layers');
    }
    return { problems, warnings, manifest: overview };
  }
  const manifest = readManifestOf(folder);
  if (typeof manifest === 'string') {
    return { problems: [manifest], warnings: [], manifest: null };
  }
  const { hashed, problems, warnings } = await verifyArchives(folder, manifest.layers);
  const grid = manifest.analysisGrid;
  const gridLayers: GridLayer[] = [];
  for (const layer of grid?.layers ?? []) {
    const found = await verifyGridLayer(
      folder,
      grid?.frame.frameHash ?? '',
      layer,
      problems,
      kernelsFile,
    );
    if (found !== null) gridLayers.push({ ...layer, contentHash: found });
  }
  problems.push(...(await verifyOriginals(folder, manifest.originals)));
  const readGrid = grid && { ...grid, layers: gridLayers };
  if (packContentHash(manifest.frame, hashed, readGrid) !== manifest.contentHash) {
    problems.push('pack: contentHash is not that of its layers');
  }
  return { problems, warnings, manifest };
}
